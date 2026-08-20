import { supabase } from '../lib/supabase';
import {
  RecipeIngredient,
  ShoppingIngredient,
  generateShoppingList,
} from './shoppingEngine';
import {
  WeeklyVotingData,
  loadWeeklyVotingData,
} from './weeklyPlanService';

export type WeeklyShoppingData = {
  weeklyPlanId: string;
  householdId: string;
  weekStart: string;
  plannedMealCount: number;
  shoppingItems: ShoppingIngredient[];
};

type RecipeIngredientRow = {
  recipe_id: string;
  ingredient_id: string;
  unit_id: string;
  quantity: number | string;
};

type IngredientRow = {
  id: string;
  name: string;
  category_id: string;
};

type CategoryRow = {
  id: string;
  name: string;
};

type UnitRow = {
  id: string;
  code: string;
};

function toNumber(value: number | string) {
  const parsedValue = Number(value);

  return Number.isFinite(parsedValue)
    ? parsedValue
    : 0;
}

function getPlannedRecipeCounts(
  planData: WeeklyVotingData,
) {
  const recipeCounts = new Map<string, number>();

  for (const day of planData.days) {
    if (!day.recipe_id) {
      continue;
    }

    const currentCount =
      recipeCounts.get(day.recipe_id) ?? 0;

    recipeCounts.set(
      day.recipe_id,
      currentCount + 1,
    );
  }

  return recipeCounts;
}

async function loadRecipeIngredientRows(
  recipeIds: string[],
) {
  if (recipeIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('recipe_ingredient_items')
    .select(
      `
        recipe_id,
        ingredient_id,
        unit_id,
        quantity
      `,
    )
    .in('recipe_id', recipeIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as RecipeIngredientRow[];
}

async function loadIngredientRows(
  ingredientIds: string[],
) {
  if (ingredientIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('ingredients')
    .select(
      `
        id,
        name,
        category_id
      `,
    )
    .in('id', ingredientIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as IngredientRow[];
}

async function loadCategoryRows(
  categoryIds: string[],
) {
  if (categoryIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('ingredient_categories')
    .select('id, name')
    .in('id', categoryIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as CategoryRow[];
}

async function loadUnitRows(
  unitIds: string[],
) {
  if (unitIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('units')
    .select('id, code')
    .in('id', unitIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as UnitRow[];
}

function createRecipeIngredients(
  planData: WeeklyVotingData,
  recipeIngredientRows: RecipeIngredientRow[],
  ingredientRows: IngredientRow[],
  categoryRows: CategoryRow[],
  unitRows: UnitRow[],
): RecipeIngredient[] {
  const recipeCounts =
    getPlannedRecipeCounts(planData);

  const ingredientsById =
    new Map<string, IngredientRow>();

  for (const ingredient of ingredientRows) {
    ingredientsById.set(
      ingredient.id,
      ingredient,
    );
  }

  const categoriesById =
    new Map<string, string>();

  for (const category of categoryRows) {
    categoriesById.set(
      category.id,
      category.name,
    );
  }

  const unitsById =
    new Map<string, string>();

  for (const unit of unitRows) {
    unitsById.set(unit.id, unit.code);
  }

  const result: RecipeIngredient[] = [];

  for (const row of recipeIngredientRows) {
    const ingredient =
      ingredientsById.get(row.ingredient_id);

    const unit = unitsById.get(row.unit_id);

    const recipeCount =
      recipeCounts.get(row.recipe_id) ?? 0;

    if (
      !ingredient ||
      !unit ||
      recipeCount === 0
    ) {
      continue;
    }

    result.push({
      ingredientId: ingredient.id,
      ingredientName: ingredient.name,
      category:
        categoriesById.get(
          ingredient.category_id,
        ) ?? 'Other',
      unit,
      quantity:
        toNumber(row.quantity) *
        recipeCount,
    });
  }

  return result;
}

export async function loadWeeklyShoppingData(): Promise<WeeklyShoppingData> {
  const planData =
    await loadWeeklyVotingData();

  if (!planData.plan.is_locked) {
    throw new Error(
      'Finalize the weekly plan before generating the shopping list.',
    );
  }

  const recipeCounts =
    getPlannedRecipeCounts(planData);

  const recipeIds = Array.from(
    recipeCounts.keys(),
  );

  if (recipeIds.length === 0) {
    return {
      weeklyPlanId: planData.plan.id,
      householdId: planData.householdId,
      weekStart: planData.weekStart,
      plannedMealCount: 0,
      shoppingItems: [],
    };
  }

  const recipeIngredientRows =
    await loadRecipeIngredientRows(
      recipeIds,
    );

  const ingredientIds = Array.from(
    new Set(
      recipeIngredientRows.map(
        (row) => row.ingredient_id,
      ),
    ),
  );

  const unitIds = Array.from(
    new Set(
      recipeIngredientRows.map(
        (row) => row.unit_id,
      ),
    ),
  );

  const [ingredientRows, unitRows] =
    await Promise.all([
      loadIngredientRows(ingredientIds),
      loadUnitRows(unitIds),
    ]);

  const categoryIds = Array.from(
    new Set(
      ingredientRows.map(
        (ingredient) =>
          ingredient.category_id,
      ),
    ),
  );

  const categoryRows =
    await loadCategoryRows(categoryIds);

  const recipeIngredients =
    createRecipeIngredients(
      planData,
      recipeIngredientRows,
      ingredientRows,
      categoryRows,
      unitRows,
    );

  const shoppingItems =
    await generateShoppingList(
      recipeIngredients,
    );

  return {
    weeklyPlanId: planData.plan.id,
    householdId: planData.householdId,
    weekStart: planData.weekStart,
    plannedMealCount:
      planData.days.filter(
        (day) => Boolean(day.recipe_id),
      ).length,
    shoppingItems,
  };
}