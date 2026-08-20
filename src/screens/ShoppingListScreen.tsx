import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ShoppingListView,
} from '../components/ShoppingList/ShoppingListView';
import {
  Button,
  Card,
  colors,
} from '../components/UI';
import { supabase } from '../lib/supabase';
import {
  ShoppingIngredient,
} from '../services/shoppingEngine';
import {
  completeShoppingTrip,
} from '../services/shoppingPurchaseService';
import {
  WeeklyShoppingData,
  loadWeeklyShoppingData,
} from '../services/weeklyShoppingService';

function formatWeekStart(dateValue: string) {
  const [
    yearText,
    monthText,
    dayText,
  ] = dateValue.split('-');

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return dateValue;
  }

  return new Date(
    year,
    month - 1,
    day,
  ).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function createItemKey(
  item: ShoppingIngredient,
) {
  return `${item.ingredientId}_${item.unit}`;
}

export function ShoppingListScreen() {
  const [
    shoppingData,
    setShoppingData,
  ] = useState<WeeklyShoppingData | null>(
    null,
  );

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [completingTrip, setCompletingTrip] =
    useState(false);

  const [
    purchasedKeys,
    setPurchasedKeys,
  ] = useState<string[]>([]);

  const [
    showPantryCovered,
    setShowPantryCovered,
  ] = useState(true);

  const [
    loadError,
    setLoadError,
  ] = useState<string | null>(null);

  const loadShoppingList = useCallback(
    async (
      showRefreshIndicator = false,
    ) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        setLoadError(null);

        const data =
          await loadWeeklyShoppingData();

        setShoppingData(data);

        const validKeys = new Set(
          data.shoppingItems.map(
            createItemKey,
          ),
        );

        setPurchasedKeys((currentKeys) =>
          currentKeys.filter((key) =>
            validKeys.has(key),
          ),
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'MealSwipe could not generate the shopping list.';

        setLoadError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadShoppingList();
  }, [loadShoppingList]);

  useEffect(() => {
    if (
      !shoppingData?.weeklyPlanId ||
      !shoppingData.householdId
    ) {
      return;
    }

    const planDaysChannel = supabase
      .channel(
        `shopping-days-${shoppingData.weeklyPlanId}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_plan_days',
          filter:
            `weekly_plan_id=eq.${shoppingData.weeklyPlanId}`,
        },
        () => {
          void loadShoppingList();
        },
      )
      .subscribe();

    const pantryChannel = supabase
      .channel(
        `shopping-pantry-${shoppingData.householdId}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pantry_items',
          filter:
            `household_id=eq.${shoppingData.householdId}`,
        },
        () => {
          void loadShoppingList();
        },
      )
      .subscribe();

    const recipeIngredientsChannel =
      supabase
        .channel(
          `shopping-recipes-${shoppingData.weeklyPlanId}`,
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table:
              'recipe_ingredient_items',
          },
          () => {
            void loadShoppingList();
          },
        )
        .subscribe();

    return () => {
      void supabase.removeChannel(
        planDaysChannel,
      );

      void supabase.removeChannel(
        pantryChannel,
      );

      void supabase.removeChannel(
        recipeIngredientsChannel,
      );
    };
  }, [
    shoppingData?.weeklyPlanId,
    shoppingData?.householdId,
    loadShoppingList,
  ]);

  const itemsToBuyCount = useMemo(() => {
    if (!shoppingData) {
      return 0;
    }

    return shoppingData.shoppingItems.filter(
      (item) => item.toBuy > 0,
    ).length;
  }, [shoppingData]);

  const purchasedItems = useMemo(() => {
    if (!shoppingData) {
      return [];
    }

    const purchasedKeySet = new Set(
      purchasedKeys,
    );

    return shoppingData.shoppingItems.filter(
      (item) =>
        item.toBuy > 0 &&
        purchasedKeySet.has(
          createItemKey(item),
        ),
    );
  }, [
    shoppingData,
    purchasedKeys,
  ]);

  const purchasedCount =
    purchasedItems.length;

  const remainingCount = Math.max(
    itemsToBuyCount - purchasedCount,
    0,
  );

  function togglePurchased(
    item: ShoppingIngredient,
  ) {
    const itemKey = createItemKey(item);

    setPurchasedKeys((currentKeys) => {
      if (currentKeys.includes(itemKey)) {
        return currentKeys.filter(
          (key) => key !== itemKey,
        );
      }

      return [
        ...currentKeys,
        itemKey,
      ];
    });
  }

  function clearPurchasedItems() {
    if (purchasedKeys.length === 0) {
      return;
    }

    Alert.alert(
      'Clear purchased items?',
      'This will uncheck all purchased items on this device.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Clear',
          onPress: () => {
            setPurchasedKeys([]);
          },
        },
      ],
    );
  }

  function confirmCompleteShoppingTrip() {
    if (purchasedItems.length === 0) {
      Alert.alert(
        'Nothing selected',
        'Check the items you purchased first.',
      );
      return;
    }

    Alert.alert(
      'Complete shopping trip?',
      `${purchasedItems.length} purchased item${
        purchasedItems.length === 1
          ? ''
          : 's'
      } will be added to the shared pantry.`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Complete Trip',
          onPress: () => {
            void saveCompletedShoppingTrip();
          },
        },
      ],
    );
  }

  async function saveCompletedShoppingTrip() {
    if (purchasedItems.length === 0) {
      return;
    }

    try {
      setCompletingTrip(true);

      const result =
        await completeShoppingTrip(
          purchasedItems,
        );

      if (result.failedCount > 0) {
        const failedNames = result.items
          .filter(
            (item) =>
              item.status === 'failed',
          )
          .map(
            (item) =>
              `• ${item.ingredientName}: ${item.message}`,
          )
          .join('\n');

        Alert.alert(
          'Shopping trip partially completed',
          `${result.savedCount} item${
            result.savedCount === 1
              ? ''
              : 's'
          } added to the pantry.\n\n${result.failedCount} item${
            result.failedCount === 1
              ? ''
              : 's'
          } could not be saved.\n\n${failedNames}`,
        );
      } else {
        Alert.alert(
          'Shopping trip completed',
          `${result.savedCount} purchased item${
            result.savedCount === 1
              ? ''
              : 's'
          } added to the shared pantry.`,
        );
      }

      setPurchasedKeys([]);

      await loadShoppingList();
    } catch (error) {
      Alert.alert(
        'Unable to complete shopping trip',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not update the pantry.',
      );
    } finally {
      setCompletingTrip(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={styles.loadingText}>
          Building your shopping list…
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={
        styles.container
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void loadShoppingList(true);
          }}
        />
      }
    >
      <Text style={styles.title}>
        Shopping List
      </Text>

      <Text style={styles.subtitle}>
        Automatically generated from your
        finalized meals and pantry.
      </Text>

      {loadError ? (
        <Card>
          <Text style={styles.errorTitle}>
            Shopping list unavailable
          </Text>

          <Text style={styles.errorText}>
            {loadError}
          </Text>

          <Text style={styles.errorHelp}>
            Finalize the weekly vote and make
            sure the selected recipes contain
            ingredients.
          </Text>
        </Card>
      ) : shoppingData ? (
        <>
          <Card>
            <Text style={styles.weekLabel}>
              WEEK BEGINNING
            </Text>

            <Text style={styles.weekValue}>
              {formatWeekStart(
                shoppingData.weekStart,
              )}
            </Text>

            <View style={styles.weekStats}>
              <View style={styles.weekStat}>
                <Text
                  style={styles.weekStatNumber}
                >
                  {
                    shoppingData.plannedMealCount
                  }
                </Text>

                <Text
                  style={styles.weekStatLabel}
                >
                  Planned meals
                </Text>
              </View>

              <View
                style={styles.statDivider}
              />

              <View style={styles.weekStat}>
                <Text
                  style={styles.weekStatNumber}
                >
                  {remainingCount}
                </Text>

                <Text
                  style={styles.weekStatLabel}
                >
                  Still to buy
                </Text>
              </View>
            </View>
          </Card>

          <View style={styles.controlsRow}>
            <Text style={styles.sectionTitle}>
              Grocery items
            </Text>

            <Text
              style={styles.controlButton}
              onPress={() => {
                setShowPantryCovered(
                  (currentValue) =>
                    !currentValue,
                );
              }}
            >
              {showPantryCovered
                ? 'Hide pantry items'
                : 'Show pantry items'}
            </Text>
          </View>

          <ShoppingListView
            items={
              shoppingData.shoppingItems
            }
            purchasedKeys={purchasedKeys}
            onTogglePurchased={
              togglePurchased
            }
            showPantryCovered={
              showPantryCovered
            }
          />

          {purchasedItems.length > 0 ? (
            <Card style={styles.purchaseCard}>
              <Text
                style={styles.purchaseTitle}
              >
                Ready to update pantry
              </Text>

              <Text
                style={styles.purchaseText}
              >
                {purchasedItems.length}{' '}
                purchased item
                {purchasedItems.length === 1
                  ? ''
                  : 's'}{' '}
                selected. Completing the trip
                will add these quantities to the
                shared pantry.
              </Text>

              <Button
                title={
                  completingTrip
                    ? 'Updating pantry…'
                    : 'Complete shopping trip'
                }
                onPress={
                  confirmCompleteShoppingTrip
                }
                disabled={completingTrip}
              />
            </Card>
          ) : null}

          {purchasedKeys.length > 0 ? (
            <Text
              style={styles.clearButton}
              onPress={clearPurchasedItems}
            >
              Clear purchased checkmarks
            </Text>
          ) : null}

          <Card>
            <Text style={styles.noticeTitle}>
              Purchase tracking
            </Text>

            <Text style={styles.noticeText}>
              Check the groceries you actually
              purchased, then tap Complete
              shopping trip. MealSwipe will add
              those quantities to the shared
              pantry and recalculate what is
              still missing.
            </Text>
          </Card>
        </>
      ) : (
        <Card>
          <Text style={styles.errorTitle}>
            No shopping data
          </Text>

          <Text style={styles.errorText}>
            MealSwipe could not find a finalized
            weekly plan.
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centeredContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.bg,
  },
  loadingText: {
    color: colors.muted,
    fontSize: 15,
    marginTop: 12,
  },
  container: {
    padding: 18,
    paddingBottom: 60,
    backgroundColor: colors.bg,
  },
  title: {
    color: '#111827',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 5,
    marginBottom: 16,
  },
  errorTitle: {
    color: '#111827',
    fontSize: 19,
    fontWeight: '900',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 6,
  },
  errorHelp: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  weekLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  weekValue: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 4,
  },
  weekStats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
  },
  weekStat: {
    flex: 1,
    alignItems: 'center',
  },
  weekStatNumber: {
    color: colors.primary,
    fontSize: 26,
    fontWeight: '900',
  },
  weekStatLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  statDivider: {
    width: 1,
    height: 45,
    backgroundColor: '#E5E7EB',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitle: {
    flex: 1,
    color: '#111827',
    fontSize: 24,
    fontWeight: '900',
  },
  controlButton: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'right',
    paddingVertical: 4,
  },
  purchaseCard: {
    marginTop: 16,
  },
  purchaseTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  purchaseText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
    marginBottom: 12,
  },
  clearButton: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
    paddingVertical: 16,
  },
  noticeTitle: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
  },
  noticeText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 5,
  },
});