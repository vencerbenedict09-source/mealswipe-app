import {
  PantryIngredient,
  PantryUnit,
  addPantryItem,
  loadPantryData,
} from './pantryService';
import {
  ShoppingIngredient,
} from './shoppingEngine';

export type PurchasedShoppingItemResult = {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  status: 'saved' | 'skipped' | 'failed';
  message: string;
};

export type CompleteShoppingTripResult = {
  savedCount: number;
  skippedCount: number;
  failedCount: number;
  items: PurchasedShoppingItemResult[];
};

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function findIngredient(
  ingredientId: string,
  ingredients: PantryIngredient[],
) {
  return (
    ingredients.find(
      (ingredient) =>
        ingredient.id === ingredientId,
    ) ?? null
  );
}

function findUnit(
  unitCode: string,
  units: PantryUnit[],
) {
  const normalizedCode = normalize(unitCode);

  return (
    units.find(
      (unit) =>
        normalize(unit.code) ===
        normalizedCode,
    ) ?? null
  );
}

export async function completeShoppingTrip(
  purchasedItems: ShoppingIngredient[],
): Promise<CompleteShoppingTripResult> {
  const pantryData = await loadPantryData();

  const results: PurchasedShoppingItemResult[] =
    [];

  for (const item of purchasedItems) {
    if (item.toBuy <= 0) {
      results.push({
        ingredientId: item.ingredientId,
        ingredientName:
          item.ingredientName,
        quantity: 0,
        unit: item.unit,
        status: 'skipped',
        message:
          'This ingredient was already covered by the pantry.',
      });

      continue;
    }

    const ingredient = findIngredient(
      item.ingredientId,
      pantryData.ingredients,
    );

    if (!ingredient) {
      results.push({
        ingredientId: item.ingredientId,
        ingredientName:
          item.ingredientName,
        quantity: item.toBuy,
        unit: item.unit,
        status: 'failed',
        message:
          'Ingredient could not be found in the pantry catalog.',
      });

      continue;
    }

    const unit = findUnit(
      item.unit,
      pantryData.units,
    );

    if (!unit) {
      results.push({
        ingredientId: item.ingredientId,
        ingredientName:
          item.ingredientName,
        quantity: item.toBuy,
        unit: item.unit,
        status: 'failed',
        message:
          `Unit "${item.unit}" could not be found.`,
      });

      continue;
    }

    try {
      await addPantryItem({
        householdId:
          pantryData.householdId,
        userId: pantryData.userId,
        ingredient,
        unit,
        quantity: item.toBuy,
        lowAt: 1,
        expiresOn: null,
      });

      results.push({
        ingredientId: item.ingredientId,
        ingredientName:
          item.ingredientName,
        quantity: item.toBuy,
        unit: item.unit,
        status: 'saved',
        message:
          'Purchased quantity was added to the shared pantry.',
      });
    } catch (error) {
      results.push({
        ingredientId: item.ingredientId,
        ingredientName:
          item.ingredientName,
        quantity: item.toBuy,
        unit: item.unit,
        status: 'failed',
        message:
          error instanceof Error
            ? error.message
            : 'MealSwipe could not update the pantry.',
      });
    }
  }

  return {
    savedCount: results.filter(
      (result) =>
        result.status === 'saved',
    ).length,

    skippedCount: results.filter(
      (result) =>
        result.status === 'skipped',
    ).length,

    failedCount: results.filter(
      (result) =>
        result.status === 'failed',
    ).length,

    items: results,
  };
}