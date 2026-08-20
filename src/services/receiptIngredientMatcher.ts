import { supabase } from '../lib/supabase';

export type IngredientMatch = {
  ingredientId: string | null;
  ingredientName: string;
  confidence: number;
  matchType: 'exact' | 'alias' | 'partial' | 'none';
};

export type ReceiptIngredientCatalogItem = {
  id: string;
  name: string;
  normalizedName: string;
};

type IngredientRow = {
  id: string;
  name: string;
  normalized_name: string | null;
};

const RECEIPT_ALIASES: Record<string, string[]> = {
  chickenbreast: [
    'cknbrst',
    'chickenbrst',
    'chknbreast',
    'chknbrst',
    'cknbreast',
  ],
  chicken: [
    'ckn',
    'chkn',
  ],
  jasminerice: [
    'jasmrice',
    'jasmine rice',
    'jasmnrice',
    'jasminrice',
  ],
  rice: [
    'rce',
  ],
  organicmilk: [
    'orgmlk',
    'organicmlk',
    'orgmilk',
  ],
  milk: [
    'mlk',
  ],
  garlic: [
    'grlc',
    'garlic',
  ],
  tomato: [
    'tmt',
    'tom',
    'tomato',
  ],
  onion: [
    'onion',
    'onions',
    'ogn',
  ],
  beef: [
    'bf',
  ],
  pork: [
    'prk',
  ],
  egg: [
    'eggs',
    'egg',
  ],
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function uniqueValues(values: string[]) {
  return Array.from(new Set(values));
}

function calculatePartialScore(
  receiptValue: string,
  ingredientValue: string,
) {
  if (!receiptValue || !ingredientValue) {
    return 0;
  }

  if (
    ingredientValue.includes(receiptValue) ||
    receiptValue.includes(ingredientValue)
  ) {
    const shorterLength = Math.min(
      receiptValue.length,
      ingredientValue.length,
    );

    const longerLength = Math.max(
      receiptValue.length,
      ingredientValue.length,
    );

    return shorterLength / longerLength;
  }

  const receiptCharacters = uniqueValues(
    receiptValue.split(''),
  );

  const ingredientCharacters = new Set(
    ingredientValue.split(''),
  );

  const sharedCharacterCount =
    receiptCharacters.filter((character) =>
      ingredientCharacters.has(character),
    ).length;

  return (
    sharedCharacterCount /
    Math.max(
      receiptCharacters.length,
      ingredientCharacters.size,
      1,
    )
  );
}

export async function loadIngredients(): Promise<
  ReceiptIngredientCatalogItem[]
> {
  const { data, error } = await supabase
    .from('ingredients')
    .select('id, name, normalized_name')
    .eq('is_active', true)
    .order('name', {
      ascending: true,
    });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as IngredientRow[]).map(
    (ingredient) => ({
      id: ingredient.id,
      name: ingredient.name,
      normalizedName:
        ingredient.normalized_name?.trim() ||
        normalize(ingredient.name),
    }),
  );
}

export function exactIngredientMatch(
  receiptName: string,
  ingredients: ReceiptIngredientCatalogItem[],
): IngredientMatch {
  const normalizedReceipt = normalize(receiptName);

  const match = ingredients.find(
    (ingredient) =>
      normalize(ingredient.name) ===
        normalizedReceipt ||
      normalize(ingredient.normalizedName) ===
        normalizedReceipt,
  );

  if (match) {
    return {
      ingredientId: match.id,
      ingredientName: match.name,
      confidence: 1,
      matchType: 'exact',
    };
  }

  return {
    ingredientId: null,
    ingredientName: receiptName,
    confidence: 0,
    matchType: 'none',
  };
}

export function aliasIngredientMatch(
  receiptName: string,
  ingredients: ReceiptIngredientCatalogItem[],
): IngredientMatch {
  const normalizedReceipt = normalize(receiptName);

  for (const ingredient of ingredients) {
    const normalizedIngredient = normalize(
      ingredient.normalizedName ||
        ingredient.name,
    );

    const aliases =
      RECEIPT_ALIASES[normalizedIngredient] ?? [];

    const normalizedAliases = aliases.map(
      normalize,
    );

    if (
      normalizedAliases.includes(
        normalizedReceipt,
      )
    ) {
      return {
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        confidence: 0.95,
        matchType: 'alias',
      };
    }
  }

  return {
    ingredientId: null,
    ingredientName: receiptName,
    confidence: 0,
    matchType: 'none',
  };
}

export function partialIngredientMatch(
  receiptName: string,
  ingredients: ReceiptIngredientCatalogItem[],
): IngredientMatch {
  const normalizedReceipt = normalize(receiptName);

  let bestIngredient:
    | ReceiptIngredientCatalogItem
    | null = null;

  let bestScore = 0;

  for (const ingredient of ingredients) {
    const normalizedIngredient = normalize(
      ingredient.normalizedName ||
        ingredient.name,
    );

    const score = calculatePartialScore(
      normalizedReceipt,
      normalizedIngredient,
    );

    if (score > bestScore) {
      bestIngredient = ingredient;
      bestScore = score;
    }
  }

  if (bestIngredient && bestScore >= 0.72) {
    return {
      ingredientId: bestIngredient.id,
      ingredientName: bestIngredient.name,
      confidence: Math.min(
        0.85,
        Math.max(0.72, bestScore),
      ),
      matchType: 'partial',
    };
  }

  return {
    ingredientId: null,
    ingredientName: receiptName,
    confidence: 0,
    matchType: 'none',
  };
}

export function matchReceiptIngredient(
  receiptName: string,
  ingredients: ReceiptIngredientCatalogItem[],
): IngredientMatch {
  const exactMatch = exactIngredientMatch(
    receiptName,
    ingredients,
  );

  if (exactMatch.ingredientId) {
    return exactMatch;
  }

  const aliasMatch = aliasIngredientMatch(
    receiptName,
    ingredients,
  );

  if (aliasMatch.ingredientId) {
    return aliasMatch;
  }

  return partialIngredientMatch(
    receiptName,
    ingredients,
  );
}

export async function matchReceiptIngredientFromDatabase(
  receiptName: string,
): Promise<IngredientMatch> {
  const ingredients = await loadIngredients();

  return matchReceiptIngredient(
    receiptName,
    ingredients,
  );
}