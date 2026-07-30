import { supabase } from '../lib/supabase';
import {
  RecipeVote,
  WeeklyPlan,
  WeeklyPlanDay,
  WeeklyVoteRecipe,
} from './weeklyPlanService';

export type FinalizeDayResult = {
  dayId: string;
  dayOfWeek: number;
  recipeId: string | null;
  recipeName: string | null;
  voteCount: number;
  tied: boolean;
};

export type FinalizeWeeklyPlanResult = {
  plan: WeeklyPlan;
  days: FinalizeDayResult[];
};

type FinalizeWeeklyPlanInput = {
  plan: WeeklyPlan;
  days: WeeklyPlanDay[];
  recipes: WeeklyVoteRecipe[];
  votes: RecipeVote[];
};

function getVotesForRecipe(
  votes: RecipeVote[],
  dayId: string,
  recipeId: string,
) {
  return votes.filter(
    (vote) =>
      vote.weekly_plan_day_id === dayId &&
      vote.recipe_id === recipeId,
  ).length;
}

function determineWinnerForDay(
  day: WeeklyPlanDay,
  recipes: WeeklyVoteRecipe[],
  votes: RecipeVote[],
): FinalizeDayResult {
  let winningRecipe: WeeklyVoteRecipe | null = null;
  let winningVoteCount = 0;
  let tied = false;

  for (const recipe of recipes) {
    const voteCount = getVotesForRecipe(
      votes,
      day.id,
      recipe.id,
    );

    if (voteCount > winningVoteCount) {
      winningRecipe = recipe;
      winningVoteCount = voteCount;
      tied = false;
      continue;
    }

    if (
      voteCount > 0 &&
      voteCount === winningVoteCount
    ) {
      tied = true;
    }
  }

  return {
    dayId: day.id,
    dayOfWeek: day.day_of_week,
    recipeId: winningRecipe?.id ?? null,
    recipeName: winningRecipe?.name ?? null,
    voteCount: winningVoteCount,
    tied,
  };
}

export function calculateWeeklyPlanWinners({
  plan,
  days,
  recipes,
  votes,
}: FinalizeWeeklyPlanInput): FinalizeWeeklyPlanResult {
  const results = days.map((day) =>
    determineWinnerForDay(
      day,
      recipes,
      votes,
    ),
  );

  return {
    plan,
    days: results,
  };
}

export function validateWeeklyPlanForFinalization(
  result: FinalizeWeeklyPlanResult,
) {
  const daysWithoutVotes = result.days.filter(
    (day) => day.voteCount === 0,
  );

  if (daysWithoutVotes.length > 0) {
    throw new Error(
      'Every day must have at least one vote before the weekly plan can be finalized.',
    );
  }

  const tiedDays = result.days.filter(
    (day) => day.tied,
  );

  if (tiedDays.length > 0) {
    throw new Error(
      'Resolve all tied days before finalizing the weekly plan.',
    );
  }

  const daysWithoutWinner = result.days.filter(
    (day) => !day.recipeId,
  );

  if (daysWithoutWinner.length > 0) {
    throw new Error(
      'MealSwipe could not determine a winner for every day.',
    );
  }
}

export async function finalizeWeeklyPlan(
  input: FinalizeWeeklyPlanInput,
) {
  const result =
    calculateWeeklyPlanWinners(input);

  validateWeeklyPlanForFinalization(result);

  for (const day of result.days) {
    if (!day.recipeId) {
      continue;
    }

    const { error } = await supabase
      .from('weekly_plan_days')
      .update({
        recipe_id: day.recipeId,
      })
      .eq('id', day.dayId);

    if (error) {
      throw new Error(error.message);
    }
  }

  const {
    data: updatedPlan,
    error: updatePlanError,
  } = await supabase
    .from('weekly_plans')
    .update({
      is_locked: true,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.plan.id)
    .select()
    .single();

  if (updatePlanError) {
    throw new Error(updatePlanError.message);
  }

  return {
    plan: updatedPlan as WeeklyPlan,
    days: result.days,
  };
}