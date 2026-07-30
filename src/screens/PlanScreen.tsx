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
  Card,
  colors,
} from '../components/UI';
import { supabase } from '../lib/supabase';
import {
  ShoppingListData,
  ShoppingListIngredient,
  loadShoppingList,
} from '../services/shoppingListService';
import {
  WeeklyVotingData,
  loadWeeklyVotingData,
} from '../services/weeklyPlanService';

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

function formatWeekStart(dateValue: string) {
  const [yearText, monthText, dayText] =
    dateValue.split('-');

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

function formatQuantity(quantity: number) {
  if (Number.isInteger(quantity)) {
    return quantity.toString();
  }

  return quantity
    .toFixed(2)
    .replace(/\.?0+$/, '');
}

function formatQuantityWithUnit(
  quantity: number,
  unitName: string | null,
) {
  const formattedQuantity =
    formatQuantity(quantity);

  if (!unitName) {
    return formattedQuantity;
  }

  return `${formattedQuantity} ${unitName}`;
}

function ShoppingItem({
  item,
  isLast,
}: {
  item: ShoppingListIngredient;
  isLast: boolean;
}) {
  return (
    <View
      style={[
        styles.shoppingItem,
        !isLast
          ? styles.shoppingItemBorder
          : undefined,
      ]}
    >
      <View style={styles.shoppingItemHeading}>
        <View style={styles.shoppingItemContent}>
          <Text style={styles.ingredientName}>
            {item.ingredientName}
          </Text>

          <Text style={styles.recipeNames}>
            Used for {item.recipeNames.join(', ')}
          </Text>
        </View>

        <View
          style={[
            styles.shoppingStatusBadge,
            item.isAvailableInPantry
              ? styles.availableBadge
              : styles.buyBadge,
          ]}
        >
          <Text
            style={[
              styles.shoppingStatusText,
              item.isAvailableInPantry
                ? styles.availableBadgeText
                : styles.buyBadgeText,
            ]}
          >
            {item.isAvailableInPantry
              ? 'HAVE'
              : 'BUY'}
          </Text>
        </View>
      </View>

      <View style={styles.quantityGrid}>
        <View style={styles.quantityColumn}>
          <Text style={styles.quantityLabel}>
            Required
          </Text>

          <Text style={styles.quantityValue}>
            {formatQuantityWithUnit(
              item.requiredQuantity,
              item.unitName,
            )}
          </Text>
        </View>

        <View style={styles.quantityColumn}>
          <Text style={styles.quantityLabel}>
            Pantry
          </Text>

          <Text style={styles.quantityValue}>
            {formatQuantityWithUnit(
              item.pantryQuantity,
              item.unitName,
            )}
          </Text>
        </View>

        <View style={styles.quantityColumn}>
          <Text style={styles.quantityLabel}>
            To buy
          </Text>

          <Text
            style={[
              styles.quantityValue,
              item.quantityToBuy > 0
                ? styles.quantityToBuy
                : styles.quantityCovered,
            ]}
          >
            {formatQuantityWithUnit(
              item.quantityToBuy,
              item.unitName,
            )}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function PlanScreen() {
  const [planData, setPlanData] =
    useState<WeeklyVotingData | null>(null);

  const [shoppingData, setShoppingData] =
    useState<ShoppingListData | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);

  const loadPlan = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const [weeklyPlan, shoppingList] =
          await Promise.all([
            loadWeeklyVotingData(),
            loadShoppingList(),
          ]);

        setPlanData(weeklyPlan);
        setShoppingData(shoppingList);
      } catch (error) {
        Alert.alert(
          'Unable to load weekly plan',
          error instanceof Error
            ? error.message
            : 'MealSwipe could not load the weekly meal plan.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  useEffect(() => {
    if (
      !planData?.plan.id ||
      !planData.householdId
    ) {
      return;
    }

    const dayChannel = supabase
      .channel(
        `plan-screen-days-${planData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_plan_days',
          filter: `weekly_plan_id=eq.${planData.plan.id}`,
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    const planChannel = supabase
      .channel(
        `plan-screen-plan-${planData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'weekly_plans',
          filter: `id=eq.${planData.plan.id}`,
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    const pantryChannel = supabase
      .channel(
        `plan-screen-pantry-${planData.householdId}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pantry_items',
          filter: `household_id=eq.${planData.householdId}`,
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    const ingredientChannel = supabase
      .channel(
        `plan-screen-recipe-ingredients-${planData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipe_ingredient_items',
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(dayChannel);
      void supabase.removeChannel(planChannel);
      void supabase.removeChannel(pantryChannel);
      void supabase.removeChannel(
        ingredientChannel,
      );
    };
  }, [
    planData?.plan.id,
    planData?.householdId,
    loadPlan,
  ]);

  const sortedDays = useMemo(() => {
    if (!planData) {
      return [];
    }

    return [...planData.days].sort(
      (firstDay, secondDay) =>
        firstDay.day_of_week -
        secondDay.day_of_week,
    );
  }, [planData]);

  const plannedMealCount = useMemo(() => {
    return sortedDays.filter(
      (day) => Boolean(day.recipe_id),
    ).length;
  }, [sortedDays]);

  const itemsToBuy = useMemo(() => {
    if (!shoppingData) {
      return [];
    }

    return shoppingData.items.filter(
      (item) => item.quantityToBuy > 0,
    );
  }, [shoppingData]);

  const pantryCoveredItems = useMemo(() => {
    if (!shoppingData) {
      return [];
    }

    return shoppingData.items.filter(
      (item) => item.isAvailableInPantry,
    );
  }, [shoppingData]);

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={styles.loadingText}>
          Loading your weekly meal plan…
        </Text>
      </View>
    );
  }

  if (!planData || !shoppingData) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.errorTitle}>
          Weekly plan unavailable
        </Text>

        <Text style={styles.errorText}>
          Return to this tab to try loading the plan
          again.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void loadPlan(true);
          }}
        />
      }
    >
      <Text style={styles.title}>
        Weekly Plan
      </Text>

      <Text style={styles.subtitle}>
        Week beginning{' '}
        {formatWeekStart(planData.weekStart)}
      </Text>

      <Card>
        <View style={styles.summaryRow}>
          <View style={styles.summaryContent}>
            <Text style={styles.summaryTitle}>
              {planData.plan.is_locked
                ? 'Plan finalized'
                : 'Voting still open'}
            </Text>

            <Text style={styles.summaryText}>
              {planData.plan.is_locked
                ? `${plannedMealCount} of 7 meals are ready.`
                : 'Finalize the weekly vote to assign meals to each day.'}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              planData.plan.is_locked
                ? styles.finalizedBadge
                : styles.openBadge,
            ]}
          >
            <Text
              style={[
                styles.statusBadgeText,
                planData.plan.is_locked
                  ? styles.finalizedBadgeText
                  : styles.openBadgeText,
              ]}
            >
              {planData.plan.is_locked
                ? 'FINAL'
                : 'OPEN'}
            </Text>
          </View>
        </View>
      </Card>

      <Text style={styles.sectionTitle}>
        Meals
      </Text>

      <View style={styles.daysContainer}>
        {sortedDays.map((day) => {
          const dayName =
            DAY_NAMES[day.day_of_week - 1] ??
            `Day ${day.day_of_week}`;

          const recipe = planData.recipes.find(
            (item) =>
              item.id === day.recipe_id,
          );

          return (
            <Card key={day.id}>
              <View style={styles.dayCard}>
                <View style={styles.dayNumber}>
                  <Text style={styles.dayNumberText}>
                    {day.day_of_week}
                  </Text>
                </View>

                <View style={styles.dayContent}>
                  <Text style={styles.dayName}>
                    {dayName}
                  </Text>

                  {recipe ? (
                    <>
                      <Text style={styles.recipeName}>
                        {recipe.name}
                      </Text>

                      <Text
                        style={styles.recipeDetails}
                      >
                        {recipe.cuisine ||
                          'Cuisine not specified'}
                        {' · '}
                        {recipe.prep_minutes +
                          recipe.cook_minutes}{' '}
                        min
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.emptyMeal}>
                        No meal assigned
                      </Text>

                      <Text style={styles.emptyDetails}>
                        Complete and finalize voting
                        for this day.
                      </Text>
                    </>
                  )}
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      <View style={styles.shoppingHeadingRow}>
        <View style={styles.shoppingHeadingContent}>
          <Text style={styles.sectionTitle}>
            Shopping List
          </Text>

          <Text style={styles.sectionSubtitle}>
            Calculated from your meal plan and
            pantry.
          </Text>
        </View>

        <View style={styles.itemCountBadge}>
          <Text style={styles.itemCountText}>
            {itemsToBuy.length}
          </Text>
        </View>
      </View>

      {!planData.plan.is_locked ? (
        <Card>
          <Text style={styles.emptyShoppingTitle}>
            Finalize the weekly plan first
          </Text>

          <Text style={styles.emptyShoppingText}>
            MealSwipe will generate the shopping
            list after the winning meals are saved.
          </Text>
        </Card>
      ) : shoppingData.items.length === 0 ? (
        <Card>
          <Text style={styles.emptyShoppingTitle}>
            No recipe ingredients found
          </Text>

          <Text style={styles.emptyShoppingText}>
            Add ingredients to the recipes in this
            weekly plan, then return here.
          </Text>
        </Card>
      ) : (
        <>
          {itemsToBuy.length > 0 ? (
            <Card>
              <Text style={styles.cardSectionTitle}>
                Need to buy
              </Text>

              <Text style={styles.cardSectionText}>
                These quantities remain after
                subtracting your pantry stock.
              </Text>

              <View style={styles.shoppingItems}>
                {itemsToBuy.map(
                  (item, index) => (
                    <ShoppingItem
                      key={item.key}
                      item={item}
                      isLast={
                        index ===
                        itemsToBuy.length - 1
                      }
                    />
                  ),
                )}
              </View>
            </Card>
          ) : (
            <Card>
              <Text style={styles.completeTitle}>
                Your pantry covers everything
              </Text>

              <Text style={styles.completeText}>
                You already have all ingredients
                required for this weekly plan.
              </Text>
            </Card>
          )}

          {pantryCoveredItems.length > 0 ? (
            <View style={styles.coveredSection}>
              <Card>
                <Text style={styles.cardSectionTitle}>
                  Already in pantry
                </Text>

                <Text style={styles.cardSectionText}>
                  You do not need to purchase these
                  ingredients.
                </Text>

                <View style={styles.shoppingItems}>
                  {pantryCoveredItems.map(
                    (item, index) => (
                      <ShoppingItem
                        key={item.key}
                        item={item}
                        isLast={
                          index ===
                          pantryCoveredItems.length -
                            1
                        }
                      />
                    ),
                  )}
                </View>
              </Card>
            </View>
          ) : null}
        </>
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
  errorTitle: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
  },
  errorText: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 7,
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
  sectionTitle: {
    color: '#111827',
    fontSize: 24,
    fontWeight: '900',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionSubtitle: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryContent: {
    flex: 1,
  },
  summaryTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  summaryText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  statusBadge: {
    minWidth: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  finalizedBadge: {
    backgroundColor: '#DCFCE7',
  },
  openBadge: {
    backgroundColor: '#FEF3C7',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  finalizedBadgeText: {
    color: '#166534',
  },
  openBadgeText: {
    color: '#92400E',
  },
  daysContainer: {
    gap: 12,
  },
  dayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  dayNumber: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#FFF1ED',
  },
  dayNumberText: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: '900',
  },
  dayContent: {
    flex: 1,
  },
  dayName: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  recipeName: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
    marginTop: 3,
  },
  recipeDetails: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  emptyMeal: {
    color: '#6B7280',
    fontSize: 18,
    fontWeight: '800',
    marginTop: 3,
  },
  emptyDetails: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  shoppingHeadingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  shoppingHeadingContent: {
    flex: 1,
  },
  itemCountBadge: {
    minWidth: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: '#FFF1ED',
    marginBottom: 3,
  },
  itemCountText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '900',
  },
  emptyShoppingTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  emptyShoppingText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  completeTitle: {
    color: '#166534',
    fontSize: 18,
    fontWeight: '900',
  },
  completeText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  cardSectionTitle: {
    color: '#111827',
    fontSize: 19,
    fontWeight: '900',
  },
  cardSectionText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  shoppingItems: {
    marginTop: 12,
  },
  shoppingItem: {
    paddingVertical: 14,
  },
  shoppingItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  shoppingItemHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  shoppingItemContent: {
    flex: 1,
  },
  ingredientName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
  },
  recipeNames: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  shoppingStatusBadge: {
    minWidth: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  buyBadge: {
    backgroundColor: '#FEE2E2',
  },
  availableBadge: {
    backgroundColor: '#DCFCE7',
  },
  shoppingStatusText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  buyBadgeText: {
    color: '#B91C1C',
  },
  availableBadgeText: {
    color: '#166534',
  },
  quantityGrid: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  quantityColumn: {
    flex: 1,
    borderRadius: 10,
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 9,
    paddingVertical: 9,
  },
  quantityLabel: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  quantityValue: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '900',
    marginTop: 3,
  },
  quantityToBuy: {
    color: '#B91C1C',
  },
  quantityCovered: {
    color: '#166534',
  },
  coveredSection: {
    marginTop: 14,
  },
});