import { supabase } from '../lib/supabase';

export type WeeklyPlan = {
  id: string;
  household_id: string;
  week_start: string;
  created_by: string;
  is_locked: boolean;
  created_at: string;
  updated_at: string;
};

export type WeeklyPlanDay = {
  id: string;
  weekly_plan_id: string;
  day_of_week: number;
  recipe_id: string | null;
  created_at: string;
};

export type WeeklyVoteRecipe = {
  id: string;
  name: string;
  description: string | null;
  cuisine: string | null;
  difficulty: 'easy' | 'medium' | 'hard' | null;
  prep_minutes: number;
  cook_minutes: number;
  servings: number;
  source: 'global' | 'family' | 'ai' | 'imported';
  household_id: string | null;
};

export type RecipeVote = {
  id: string;
  weekly_plan_day_id: string;
  recipe_id: string;
  user_id: string;
  created_at: string;
};

export type WeeklyVotingData = {
  userId: string;
  householdId: string;
  weekStart: string;
  plan: WeeklyPlan;
  days: WeeklyPlanDay[];
  recipes: WeeklyVoteRecipe[];
  votes: RecipeVote[];
};

const DAY_COUNT = 7;

function formatDateForDatabase(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(
    2,
    '0',
  );
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function getNextMonday() {
  const today = new Date();

  today.setHours(12, 0, 0, 0);

  const currentDay = today.getDay();

  const daysUntilMonday =
    currentDay === 0
      ? 1
      : currentDay === 1
        ? 7
        : 8 - currentDay;

  const nextMonday = new Date(today);

  nextMonday.setDate(
    today.getDate() + daysUntilMonday,
  );

  return formatDateForDatabase(nextMonday);
}

async function getAccountAndHousehold() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw new Error(userError.message);
  }

  if (!user) {
    throw new Error('Please sign in again.');
  }

  const {
    data: membership,
    error: membershipError,
  } = await supabase
    .from('household_members')
    .select('household_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if (!membership?.household_id) {
    throw new Error(
      'Create or join a household before voting.',
    );
  }

  return {
    userId: user.id,
    householdId: membership.household_id as string,
  };
}

async function getOrCreateWeeklyPlan(
  householdId: string,
  userId: string,
  weekStart: string,
) {
  const {
    data: existingPlan,
    error: existingPlanError,
  } = await supabase
    .from('weekly_plans')
    .select('*')
    .eq('household_id', householdId)
    .eq('week_start', weekStart)
    .maybeSingle();

  if (existingPlanError) {
    throw new Error(existingPlanError.message);
  }

  if (existingPlan) {
    return existingPlan as WeeklyPlan;
  }

  const {
    data: createdPlan,
    error: createPlanError,
  } = await supabase
    .from('weekly_plans')
    .insert({
      household_id: householdId,
      week_start: weekStart,
      created_by: userId,
      is_locked: false,
    })
    .select()
    .single();

  if (createPlanError) {
    /*
     * Another family member may have created the
     * same weekly plan at the same time. Try loading
     * it once more before reporting an error.
     */
    const {
      data: retryPlan,
      error: retryError,
    } = await supabase
      .from('weekly_plans')
      .select('*')
      .eq('household_id', householdId)
      .eq('week_start', weekStart)
      .maybeSingle();

    if (retryError) {
      throw new Error(retryError.message);
    }

    if (!retryPlan) {
      throw new Error(createPlanError.message);
    }

    return retryPlan as WeeklyPlan;
  }

  return createdPlan as WeeklyPlan;
}

async function getOrCreatePlanDays(
  weeklyPlanId: string,
) {
  const rows = Array.from(
    { length: DAY_COUNT },
    (_, index) => ({
      weekly_plan_id: weeklyPlanId,
      day_of_week: index + 1,
    }),
  );

  const { error: createDaysError } = await supabase
    .from('weekly_plan_days')
    .upsert(rows, {
      onConflict: 'weekly_plan_id,day_of_week',
      ignoreDuplicates: true,
    });

  if (createDaysError) {
    throw new Error(createDaysError.message);
  }

  const { data, error } = await supabase
    .from('weekly_plan_days')
    .select('*')
    .eq('weekly_plan_id', weeklyPlanId)
    .order('day_of_week', {
      ascending: true,
    });

  if (error) {
    throw new Error(error.message);
  }

  const days = (data ?? []) as WeeklyPlanDay[];

  if (days.length !== DAY_COUNT) {
    throw new Error(
      'MealSwipe could not create all seven voting days.',
    );
  }

  return days;
}

async function loadRecipes() {
  const { data, error } = await supabase
    .from('recipes')
    .select(
      'id, name, description, cuisine, difficulty, prep_minutes, cook_minutes, servings, source, household_id',
    )
    .eq('is_active', true)
    .order('name', {
      ascending: true,
    });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as WeeklyVoteRecipe[];
}

async function loadVotes(days: WeeklyPlanDay[]) {
  const dayIds = days.map((day) => day.id);

  if (dayIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('recipe_votes')
    .select(
      'id, weekly_plan_day_id, recipe_id, user_id, created_at',
    )
    .in('weekly_plan_day_id', dayIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as RecipeVote[];
}

export async function loadWeeklyVotingData(): Promise<WeeklyVotingData> {
  const { userId, householdId } =
    await getAccountAndHousehold();

  const weekStart = getNextMonday();

  const plan = await getOrCreateWeeklyPlan(
    householdId,
    userId,
    weekStart,
  );

  const days = await getOrCreatePlanDays(plan.id);

  const [recipes, votes] = await Promise.all([
    loadRecipes(),
    loadVotes(days),
  ]);

  return {
    userId,
    householdId,
    weekStart,
    plan,
    days,
    recipes,
    votes,
  };
}

type ToggleVoteInput = {
  dayId: string;
  recipeId: string;
  userId: string;
  alreadyVoted: boolean;
};

export async function toggleRecipeVote({
  dayId,
  recipeId,
  userId,
  alreadyVoted,
}: ToggleVoteInput) {
  if (alreadyVoted) {
    const { error } = await supabase
      .from('recipe_votes')
      .delete()
      .eq('weekly_plan_day_id', dayId)
      .eq('recipe_id', recipeId)
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message);
    }

    return;
  }

  const { error } = await supabase
    .from('recipe_votes')
    .insert({
      weekly_plan_day_id: dayId,
      recipe_id: recipeId,
      user_id: userId,
    });

  if (error) {
    throw new Error(error.message);
  }
}