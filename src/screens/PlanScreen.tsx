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

export function PlanScreen() {
  const [planData, setPlanData] =
    useState<WeeklyVotingData | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [refreshing, setRefreshing] =
    useState(false);

  const [loadError, setLoadError] =
    useState<string | null>(null);

  const loadPlan = useCallback(
    async (
      showRefreshIndicator = false,
    ) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        setLoadError(null);

        const data =
          await loadWeeklyVotingData();

        setPlanData(data);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'MealSwipe could not load the weekly meal plan.';

        setLoadError(message);

        Alert.alert(
          'Unable to load weekly plan',
          message,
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
    if (!planData?.plan.id) {
      return;
    }

    const dayChannel = supabase
      .channel(
        `plan-days-${planData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_plan_days',
          filter:
            `weekly_plan_id=eq.${planData.plan.id}`,
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    const planChannel = supabase
      .channel(
        `plan-record-${planData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'weekly_plans',
          filter:
            `id=eq.${planData.plan.id}`,
        },
        () => {
          void loadPlan();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(
        dayChannel,
      );

      void supabase.removeChannel(
        planChannel,
      );
    };
  }, [planData?.plan.id, loadPlan]);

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

  const plannedMealCount = useMemo(
    () =>
      sortedDays.filter(
        (day) => Boolean(day.recipe_id),
      ).length,
    [sortedDays],
  );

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

  if (!planData) {
    return (
      <ScrollView
        contentContainerStyle={
          styles.centeredContainer
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void loadPlan(true);
            }}
          />
        }
      >
        <Text style={styles.errorTitle}>
          Weekly plan unavailable
        </Text>

        <Text style={styles.errorText}>
          {loadError ??
            'MealSwipe could not find the weekly plan.'}
        </Text>

        <Text style={styles.errorHelp}>
          Pull down to try again.
        </Text>
      </ScrollView>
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
        {formatWeekStart(
          planData.weekStart,
        )}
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
            DAY_NAMES[
              day.day_of_week - 1
            ] ??
            `Day ${day.day_of_week}`;

          const recipe =
            planData.recipes.find(
              (item) =>
                item.id === day.recipe_id,
            );

          return (
            <Card key={day.id}>
              <View style={styles.dayCard}>
                <View
                  style={styles.dayNumber}
                >
                  <Text
                    style={
                      styles.dayNumberText
                    }
                  >
                    {day.day_of_week}
                  </Text>
                </View>

                <View
                  style={styles.dayContent}
                >
                  <Text style={styles.dayName}>
                    {dayName}
                  </Text>

                  {recipe ? (
                    <>
                      <Text
                        style={
                          styles.recipeName
                        }
                      >
                        {recipe.name}
                      </Text>

                      <Text
                        style={
                          styles.recipeDetails
                        }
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
                      <Text
                        style={
                          styles.emptyMeal
                        }
                      >
                        No meal assigned
                      </Text>

                      <Text
                        style={
                          styles.emptyDetails
                        }
                      >
                        Complete and finalize
                        voting for this day.
                      </Text>
                    </>
                  )}
                </View>
              </View>
            </Card>
          );
        })}
      </View>

      {planData.plan.is_locked ? (
        <Card>
          <Text style={styles.nextTitle}>
            Shopping list ready
          </Text>

          <Text style={styles.nextText}>
            Open the Shopping tab to see
            combined recipe ingredients,
            pantry quantities, and what your
            household still needs to buy.
          </Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.nextTitle}>
            Finish weekly voting
          </Text>

          <Text style={styles.nextText}>
            Open Weekly Vote, choose one clear
            winner for every day, and finalize
            the plan.
          </Text>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centeredContainer: {
    flexGrow: 1,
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
    color: '#B91C1C',
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 7,
  },
  errorHelp: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 8,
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
  sectionTitle: {
    color: '#111827',
    fontSize: 24,
    fontWeight: '900',
    marginTop: 22,
    marginBottom: 10,
  },
  daysContainer: {
    gap: 12,
    marginBottom: 18,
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
  nextTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  nextText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
});