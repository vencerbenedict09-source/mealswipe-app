import { loadPantryData } from './pantryService';

export type ShoppingIngredient = {
  ingredientId: string;
  ingredientName: string;
  category: string;
  unit: string;

  needed: number;
  inPantry: number;
  toBuy: number;

  pantryEnough: boolean;
};

export type RecipeIngredient = {
  ingredientId: string;
  ingredientName: string;
  category: string;
  unit: string;
  quantity: number;
};

function round(value: number) {
  return Math.round(value * 100) / 100;
}

export async function generateShoppingList(
  recipeIngredients: RecipeIngredient[],
): Promise<ShoppingIngredient[]> {

  const pantry = await loadPantryData();

  const map = new Map<string, ShoppingIngredient>();

  // Combine recipe ingredients
  for (const ingredient of recipeIngredients) {

    const key =
      `${ingredient.ingredientId}_${ingredient.unit}`;

    const existing = map.get(key);

    if (existing) {
      existing.needed += ingredient.quantity;
      continue;
    }

    map.set(key, {
      ingredientId: ingredient.ingredientId,
      ingredientName: ingredient.ingredientName,
      category: ingredient.category,
      unit: ingredient.unit,

      needed: ingredient.quantity,
      inPantry: 0,
      toBuy: 0,

      pantryEnough: false,
    });
  }

  // Compare with pantry
  for (const pantryItem of pantry.items) {

    const key =
      `${pantryItem.ingredientId}_${pantryItem.unit}`;

    const shoppingItem = map.get(key);

    if (!shoppingItem) {
      continue;
    }

    shoppingItem.inPantry = pantryItem.quantity;
  }

  // Calculate what needs buying
  for (const item of map.values()) {

    item.toBuy = round(
      Math.max(
        0,
        item.needed - item.inPantry,
      ),
    );

    item.pantryEnough =
      item.toBuy === 0;
  }

  return [...map.values()]
    .sort((a, b) => {

      if (a.category !== b.category) {
        return a.category.localeCompare(
          b.category,
        );
      }

      return a.ingredientName.localeCompare(
        b.ingredientName,
      );

    });
}