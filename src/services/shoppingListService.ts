import { supabase } from '../lib/supabase';
import {
  WeeklyVotingData,
  loadWeeklyVotingData,
} from './weeklyPlanService';

export type ShoppingListIngredient = {
  key: string;
  ingredientId: string;
  ingredientName: string;
  unitId: string | null;
  unitName: string | null;
  requiredQuantity: number;
  pantryQuantity: number;
  quantityToBuy: number;
  recipeNames: string[];
  isAvailableInPantry: boolean;
};

export type ShoppingListData = {
  householdId: string;
  weeklyPlanId: string;
  weekStart: string;
  isPlanFinalized: boolean;
  plannedMealCount: number;
  items: ShoppingListIngredient[];
};

type RecipeIngredientRow = {
  recipe_id: string;
  ingredient_id: string;
  quantity: number | string | null;
  unit_id: string | null;
  ingredients:
    | {
        id: string;
        name: string;
      }
    | {
        id: string;
        name: string;
      }[]
    | null;
  units:
    | {
        id: string;
        name: string;
        abbreviation?: string | null;
      }
    | {
        id: string;
        name: string;
        abbreviation?: string | null;
      }[]
    | null;
};

type PantryItemRow = {
  ingredient_id: string;
  quantity: number | string | null;
  unit_id: string | null;
};

type IngredientRelation = {
  id: string;
  name: string;
};

type UnitRelation = {
  id: string;
  name: string;
  abbreviation?: string | null;
};

type AggregatedIngredient = {
  ingredientId: string;
  ingredientName: string;
  unitId: string | null;
  unitName: string | null;
  requiredQuantity: number;
  recipeNames: Set<string>;
};

function getSingleRelation<T>(
  relation: T | T[] | null,
): T | null {
  if (!relation) {
    return null;
  }

  if (Array.isArray(relation)) {
    return relation[0] ?? null;
  }

  return relation;
}

function toNumber(
  value: number | string | null | undefined,
) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === 'string') {
    const parsedValue = Number(value);

    return Number.isFinite(parsedValue)
      ? parsedValue
      : 0;
  }

  return 0;
}

function roundQuantity(value: number) {
  return Math.round(value * 100) / 100;
}

function createIngredientKey(
  ingredientId: string,
  unitId: string | null,
) {
  return `${ingredientId}:${unitId ?? 'no-unit'}`;
}

function getRecipeName(
  planData: WeeklyVotingData,
  recipeId: string,
) {
  const recipe = planData.recipes.find(
    (item) => item.id === recipeId,
  );

  return recipe?.name ?? 'Unknown recipe';
}

function getPlannedRecipeIds(
  planData: WeeklyVotingData,
) {
  return planData.days
    .map((day) => day.recipe_id)
    .filter(
      (recipeId): recipeId is string =>
        typeof recipeId === 'string' &&
        recipeId.length > 0,
    );
}

async function loadRecipeIngredients(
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
        quantity,
        unit_id,
        ingredients (
          id,
          name
        ),
        units (
          id,
          name,
          abbreviation
        )
      `,
    )
    .in('recipe_id', recipeIds);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as RecipeIngredientRow[];
}

async function loadPantryItems(
  householdId: string,
) {
  const { data, error } = await supabase
    .from('pantry_items')
    .select(
      `
        ingredient_id,
        quantity,
        unit_id
      `,
    )
    .eq('household_id', householdId);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as PantryItemRow[];
}

function aggregateRequiredIngredients(
  planData: WeeklyVotingData,
  rows: RecipeIngredientRow[],
) {
  const ingredients =
    new Map<string, AggregatedIngredient>();

  for (const row of rows) {
    const ingredient =
      getSingleRelation<IngredientRelation>(
        row.ingredients,
      );

    if (!ingredient) {
      continue;
    }

    const unit =
      getSingleRelation<UnitRelation>(row.units);

    const key = createIngredientKey(
      row.ingredient_id,
      row.unit_id,
    );

    const recipeName = getRecipeName(
      planData,
      row.recipe_id,
    );

    const quantity = toNumber(row.quantity);

    const existingIngredient =
      ingredients.get(key);

    if (existingIngredient) {
      existingIngredient.requiredQuantity +=
        quantity;

      existingIngredient.recipeNames.add(
        recipeName,
      );

      continue;
    }

    ingredients.set(key, {
      ingredientId: row.ingredient_id,
      ingredientName: ingredient.name,
      unitId: row.unit_id,
      unitName:
        unit?.abbreviation?.trim() ||
        unit?.name ||
        null,
      requiredQuantity: quantity,
      recipeNames: new Set([recipeName]),
    });
  }

  return ingredients;
}

function aggregatePantryQuantities(
  rows: PantryItemRow[],
) {
  const pantryQuantities =
    new Map<string, number>();

  for (const row of rows) {
    const key = createIngredientKey(
      row.ingredient_id,
      row.unit_id,
    );

    const currentQuantity =
      pantryQuantities.get(key) ?? 0;

    pantryQuantities.set(
      key,
      currentQuantity + toNumber(row.quantity),
    );
  }

  return pantryQuantities;
}

function createShoppingListItems(
  requiredIngredients: Map<
    string,
    AggregatedIngredient
  >,
  pantryQuantities: Map<string, number>,
) {
  const items: ShoppingListIngredient[] = [];

  for (const [
    key,
    ingredient,
  ] of requiredIngredients) {
    const requiredQuantity = roundQuantity(
      ingredient.requiredQuantity,
    );

    const pantryQuantity = roundQuantity(
      pantryQuantities.get(key) ?? 0,
    );

    const quantityToBuy = roundQuantity(
      Math.max(
        requiredQuantity - pantryQuantity,
        0,
      ),
    );

    items.push({
      key,
      ingredientId: ingredient.ingredientId,
      ingredientName:
        ingredient.ingredientName,
      unitId: ingredient.unitId,
      unitName: ingredient.unitName,
      requiredQuantity,
      pantryQuantity,
      quantityToBuy,
      recipeNames: Array.from(
        ingredient.recipeNames,
      ).sort((firstName, secondName) =>
        firstName.localeCompare(secondName),
      ),
      isAvailableInPantry:
        quantityToBuy === 0,
    });
  }

  return items.sort((firstItem, secondItem) => {
    if (
      firstItem.isAvailableInPantry !==
      secondItem.isAvailableInPantry
    ) {
      return firstItem.isAvailableInPantry
        ? 1
        : -1;
    }

    return firstItem.ingredientName.localeCompare(
      secondItem.ingredientName,
    );
  });
}

export async function loadShoppingList(): Promise<ShoppingListData> {
  const planData =
    await loadWeeklyVotingData();

  const plannedRecipeIds =
    getPlannedRecipeIds(planData);

  const uniqueRecipeIds = Array.from(
    new Set(plannedRecipeIds),
  );

  const [
    recipeIngredientRows,
    pantryItemRows,
  ] = await Promise.all([
    loadRecipeIngredients(uniqueRecipeIds),
    loadPantryItems(planData.householdId),
  ]);

  const requiredIngredients =
    aggregateRequiredIngredients(
      planData,
      recipeIngredientRows,
    );

  const pantryQuantities =
    aggregatePantryQuantities(
      pantryItemRows,
    );

  const items = createShoppingListItems(
    requiredIngredients,
    pantryQuantities,
  );

  return {
    householdId: planData.householdId,
    weeklyPlanId: planData.plan.id,
    weekStart: planData.weekStart,
    isPlanFinalized:
      planData.plan.is_locked,
    plannedMealCount:
      plannedRecipeIds.length,
    items,
  };
}