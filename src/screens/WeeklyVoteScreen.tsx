import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Button,
  Card,
  colors,
} from '../components/UI';
import { supabase } from '../lib/supabase';
import {
  calculateWeeklyPlanWinners,
  finalizeWeeklyPlan,
} from '../services/weeklyPlanFinalizeService';
import {
  RecipeVote,
  WeeklyPlanDay,
  WeeklyVotingData,
  WeeklyVoteRecipe,
  loadWeeklyVotingData,
  toggleRecipeVote,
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

type LeaderResult = {
  leader: WeeklyVoteRecipe | null;
  leaderCount: number;
  tied: boolean;
};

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

function getVotesForRecipe(
  votes: RecipeVote[],
  dayId: string,
  recipeId: string,
) {
  return votes.filter(
    (vote) =>
      vote.weekly_plan_day_id === dayId &&
      vote.recipe_id === recipeId,
  );
}

function getLeader(
  day: WeeklyPlanDay,
  recipes: WeeklyVoteRecipe[],
  votes: RecipeVote[],
): LeaderResult {
  let leader: WeeklyVoteRecipe | null = null;
  let leaderCount = 0;
  let tied = false;

  for (const recipe of recipes) {
    const count = getVotesForRecipe(
      votes,
      day.id,
      recipe.id,
    ).length;

    if (count > leaderCount) {
      leader = recipe;
      leaderCount = count;
      tied = false;
      continue;
    }

    if (count > 0 && count === leaderCount) {
      tied = true;
    }
  }

  return {
    leader,
    leaderCount,
    tied,
  };
}

export function WeeklyVoteScreen() {
  const [votingData, setVotingData] =
    useState<WeeklyVotingData | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);

  const [savingVoteKey, setSavingVoteKey] =
    useState<string | null>(null);

  const [finalizing, setFinalizing] =
    useState(false);

  const loadVoting = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const data = await loadWeeklyVotingData();

        setVotingData(data);
      } catch (error) {
        Alert.alert(
          'Unable to load weekly voting',
          error instanceof Error
            ? error.message
            : 'MealSwipe could not load next week’s voting.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadVoting();
  }, [loadVoting]);

  useEffect(() => {
    if (!votingData?.plan.id) {
      return;
    }

    const voteChannel = supabase
      .channel(
        `weekly-votes-${votingData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipe_votes',
        },
        () => {
          void loadVoting();
        },
      )
      .subscribe();

    const dayChannel = supabase
      .channel(
        `weekly-days-${votingData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'weekly_plan_days',
          filter: `weekly_plan_id=eq.${votingData.plan.id}`,
        },
        () => {
          void loadVoting();
        },
      )
      .subscribe();

    const planChannel = supabase
      .channel(
        `weekly-plan-${votingData.plan.id}`,
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'weekly_plans',
          filter: `id=eq.${votingData.plan.id}`,
        },
        () => {
          void loadVoting();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(voteChannel);
      void supabase.removeChannel(dayChannel);
      void supabase.removeChannel(planChannel);
    };
  }, [votingData?.plan.id, loadVoting]);

  const visibleRecipes = useMemo(() => {
    if (!votingData) {
      return [];
    }

    return votingData.recipes.filter(
      (recipe) =>
        recipe.household_id === null ||
        recipe.household_id ===
          votingData.householdId,
    );
  }, [votingData]);

  const finalizationPreview = useMemo(() => {
    if (!votingData) {
      return null;
    }

    return calculateWeeklyPlanWinners({
      plan: votingData.plan,
      days: votingData.days,
      recipes: visibleRecipes,
      votes: votingData.votes,
    });
  }, [votingData, visibleRecipes]);

  const daysWithoutVotes = useMemo(() => {
    if (!finalizationPreview) {
      return [];
    }

    return finalizationPreview.days.filter(
      (day) => day.voteCount === 0,
    );
  }, [finalizationPreview]);

  const tiedDays = useMemo(() => {
    if (!finalizationPreview) {
      return [];
    }

    return finalizationPreview.days.filter(
      (day) => day.tied,
    );
  }, [finalizationPreview]);

  const canFinalize =
    Boolean(votingData) &&
    !votingData?.plan.is_locked &&
    daysWithoutVotes.length === 0 &&
    tiedDays.length === 0;

  async function toggleVote(
    day: WeeklyPlanDay,
    recipe: WeeklyVoteRecipe,
  ) {
    if (!votingData) {
      return;
    }

    if (votingData.plan.is_locked) {
      Alert.alert(
        'Voting closed',
        'This weekly plan has already been finalized.',
      );
      return;
    }

    const voteKey = `${day.id}-${recipe.id}`;

    const alreadyVoted = votingData.votes.some(
      (vote) =>
        vote.weekly_plan_day_id === day.id &&
        vote.recipe_id === recipe.id &&
        vote.user_id === votingData.userId,
    );

    try {
      setSavingVoteKey(voteKey);

      await toggleRecipeVote({
        dayId: day.id,
        recipeId: recipe.id,
        userId: votingData.userId,
        alreadyVoted,
      });

      await loadVoting();
    } catch (error) {
      Alert.alert(
        alreadyVoted
          ? 'Unable to remove vote'
          : 'Unable to save vote',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not update your vote.',
      );
    } finally {
      setSavingVoteKey(null);
    }
  }

  async function handleFinalize() {
    if (!votingData) {
      return;
    }

    try {
      setFinalizing(true);

      await finalizeWeeklyPlan({
        plan: votingData.plan,
        days: votingData.days,
        recipes: visibleRecipes,
        votes: votingData.votes,
      });

      await loadVoting();

      Alert.alert(
        'Weekly plan finalized',
        'The winning meal for every day has been saved. Voting is now closed.',
      );
    } catch (error) {
      Alert.alert(
        'Unable to finalize weekly plan',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not finalize the weekly plan.',
      );
    } finally {
      setFinalizing(false);
    }
  }

  function confirmFinalize() {
    if (!votingData) {
      return;
    }

    if (daysWithoutVotes.length > 0) {
      const dayNames = daysWithoutVotes
        .map(
          (day) =>
            DAY_NAMES[day.dayOfWeek - 1] ??
            `Day ${day.dayOfWeek}`,
        )
        .join(', ');

      Alert.alert(
        'More votes required',
        `At least one recipe must receive a vote for: ${dayNames}.`,
      );
      return;
    }

    if (tiedDays.length > 0) {
      const dayNames = tiedDays
        .map(
          (day) =>
            DAY_NAMES[day.dayOfWeek - 1] ??
            `Day ${day.dayOfWeek}`,
        )
        .join(', ');

      Alert.alert(
        'Ties must be resolved',
        `There is currently a tie for: ${dayNames}. Change the votes before finalizing.`,
      );
      return;
    }

    Alert.alert(
      'Finalize weekly plan?',
      'The current winners will be assigned to Monday through Sunday, and voting will be locked.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Finalize',
          onPress: () => {
            void handleFinalize();
          },
        },
      ],
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={styles.loadingText}>
          Preparing next week’s voting…
        </Text>
      </View>
    );
  }

  if (!votingData) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorTitle}>
          Voting unavailable
        </Text>

        <Text style={styles.errorText}>
          Return to this tab to try loading the
          weekly vote again.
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
            void loadVoting(true);
          }}
        />
      }
    >
      <Text style={styles.title}>
        Weekly Vote
      </Text>

      <Text style={styles.subtitle}>
        Choose meals for the week beginning{' '}
        {formatWeekStart(votingData.weekStart)}.
      </Text>

      {votingData.plan.is_locked ? (
        <Card>
          <Text style={styles.lockedTitle}>
            Weekly plan finalized
          </Text>

          <Text style={styles.lockedText}>
            Voting is closed. The winning meals are
            ready to appear in the Plan tab.
          </Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.instructionsTitle}>
            How voting works
          </Text>

          <Text style={styles.instructionsText}>
            Tap Vote for every recipe you would be
            happy to eat on that day. Tap Voted to
            remove your vote.
          </Text>
        </Card>
      )}

      {visibleRecipes.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            No recipes available
          </Text>

          <Text style={styles.emptyText}>
            Create a family recipe before starting
            the weekly vote.
          </Text>
        </Card>
      ) : (
        votingData.days.map((day) => {
          const dayName =
            DAY_NAMES[day.day_of_week - 1] ??
            `Day ${day.day_of_week}`;

          const {
            leader,
            leaderCount,
            tied,
          } = getLeader(
            day,
            visibleRecipes,
            votingData.votes,
          );

          return (
            <View key={day.id}>
              <View style={styles.dayHeadingRow}>
                <Text style={styles.dayHeading}>
                  {dayName}
                </Text>

                {leader && leaderCount > 0 ? (
                  <Text
                    style={[
                      styles.leaderText,
                      tied
                        ? styles.tieText
                        : undefined,
                    ]}
                  >
                    {tied
                      ? `Tie at ${leaderCount}`
                      : `Leader: ${leader.name}`}
                  </Text>
                ) : (
                  <Text style={styles.noVotesText}>
                    No votes yet
                  </Text>
                )}
              </View>

              <Card>
                {visibleRecipes.map(
                  (recipe, recipeIndex) => {
                    const recipeVotes =
                      getVotesForRecipe(
                        votingData.votes,
                        day.id,
                        recipe.id,
                      );

                    const hasUserVoted =
                      recipeVotes.some(
                        (vote) =>
                          vote.user_id ===
                          votingData.userId,
                      );

                    const voteKey = `${day.id}-${recipe.id}`;

                    const isSaving =
                      savingVoteKey === voteKey;

                    const isLast =
                      recipeIndex ===
                      visibleRecipes.length - 1;

                    return (
                      <View
                        key={recipe.id}
                        style={[
                          styles.recipeRow,
                          !isLast
                            ? styles.recipeRowBorder
                            : undefined,
                        ]}
                      >
                        <View
                          style={styles.recipeContent}
                        >
                          <Text
                            style={styles.recipeName}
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

                          <Text
                            style={styles.voteCount}
                          >
                            {recipeVotes.length}{' '}
                            {recipeVotes.length === 1
                              ? 'vote'
                              : 'votes'}
                          </Text>
                        </View>

                        <Pressable
                          style={[
                            styles.voteButton,
                            hasUserVoted
                              ? styles.voteButtonSelected
                              : undefined,
                            isSaving ||
                            votingData.plan.is_locked
                              ? styles.voteButtonDisabled
                              : undefined,
                          ]}
                          onPress={() => {
                            void toggleVote(
                              day,
                              recipe,
                            );
                          }}
                          disabled={
                            isSaving ||
                            votingData.plan.is_locked
                          }
                        >
                          <Text
                            style={[
                              styles.voteButtonText,
                              hasUserVoted
                                ? styles
                                    .voteButtonTextSelected
                                : undefined,
                            ]}
                          >
                            {votingData.plan.is_locked
                              ? hasUserVoted
                                ? 'Voted'
                                : 'Closed'
                              : isSaving
                                ? 'Saving…'
                                : hasUserVoted
                                  ? 'Voted'
                                  : 'Vote'}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  },
                )}
              </Card>
            </View>
          );
        })
      )}

      {!votingData.plan.is_locked &&
      visibleRecipes.length > 0 ? (
        <View style={styles.finalizeSection}>
          <Card>
            <Text style={styles.finalizeTitle}>
              Finalize next week
            </Text>

            {daysWithoutVotes.length > 0 ? (
              <Text style={styles.warningText}>
                Every day needs at least one vote.
              </Text>
            ) : null}

            {tiedDays.length > 0 ? (
              <Text style={styles.warningText}>
                Resolve all tied days before
                finalizing.
              </Text>
            ) : null}

            {canFinalize ? (
              <Text style={styles.readyText}>
                Every day has one clear winner.
              </Text>
            ) : null}

            <Button
              title={
                finalizing
                  ? 'Finalizing weekly plan…'
                  : 'Finalize weekly plan'
              }
              onPress={confirmFinalize}
              disabled={finalizing}
              kind={
                canFinalize
                  ? undefined
                  : 'secondary'
              }
            />
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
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
  },
  errorText: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 6,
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
  instructionsTitle: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
  },
  instructionsText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  lockedTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  lockedText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  dayHeadingRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 20,
    marginBottom: 8,
  },
  dayHeading: {
    color: '#111827',
    fontSize: 23,
    fontWeight: '900',
  },
  leaderText: {
    flexShrink: 1,
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'right',
  },
  tieText: {
    color: '#B45309',
  },
  noVotesText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  recipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  recipeRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  recipeContent: {
    flex: 1,
  },
  recipeName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
  },
  recipeDetails: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  voteCount: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 5,
  },
  voteButton: {
    minWidth: 76,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
  },
  voteButtonSelected: {
    backgroundColor: colors.primary,
  },
  voteButtonDisabled: {
    opacity: 0.55,
  },
  voteButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  voteButtonTextSelected: {
    color: '#FFFFFF',
  },
  emptyTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  finalizeSection: {
    marginTop: 24,
  },
  finalizeTitle: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 6,
  },
  warningText: {
    color: '#B45309',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    marginBottom: 5,
  },
  readyText: {
    color: '#166534',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '800',
    marginBottom: 8,
  },
})