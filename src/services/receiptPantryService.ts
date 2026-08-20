import { ReceiptDraft } from '../types';
import {
  PantryData,
  PantryIngredient,
  PantryUnit,
  addPantryItem,
  loadPantryData,
} from './pantryService';
import {
  IngredientMatch,
  matchReceiptIngredient,
} from './receiptIngredientMatcher';

export type ReceiptPantryItemResult = {
  receiptItemId: string;
  receiptName: string;
  ingredientId: string | null;
  ingredientName: string;
  originalQuantity: number;
  originalUnit: string;
  savedQuantity: number | null;
  savedUnit: string | null;
  confidence: number;
  matchType: IngredientMatch['matchType'];
  status: 'saved' | 'skipped' | 'unmatched';
  message: string;
};

export type ReceiptPantryImportResult = {
  savedCount: number;
  skippedCount: number;
  unmatchedCount: number;
  items: ReceiptPantryItemResult[];
};

type ConvertedUnit = {
  unit: PantryUnit;
  quantity: number;
};

const UNIT_ALIASES: Record<string, string[]> = {
  pcs: [
    'pc',
    'pcs',
    'piece',
    'pieces',
    'each',
    'ea',
    'unit',
    'units',
  ],
  g: [
    'g',
    'gram',
    'grams',
    'gr',
  ],
  kg: [
    'kg',
    'kilogram',
    'kilograms',
    'kilo',
    'kilos',
  ],
  mg: [
    'mg',
    'milligram',
    'milligrams',
  ],
  ml: [
    'ml',
    'milliliter',
    'milliliters',
    'millilitre',
    'millilitres',
  ],
  l: [
    'l',
    'liter',
    'liters',
    'litre',
    'litres',
  ],
  bottle: [
    'bottle',
    'bottles',
    'btl',
  ],
  can: [
    'can',
    'cans',
    'tin',
    'tins',
  ],
  box: [
    'box',
    'boxes',
    'carton',
    'cartons',
  ],
  bag: [
    'bag',
    'bags',
  ],
  pack: [
    'pack',
    'packs',
    'package',
    'packages',
    'pkg',
  ],
  jar: [
    'jar',
    'jars',
  ],
  dozen: [
    'dozen',
    'doz',
  ],
  cup: [
    'cup',
    'cups',
  ],
  tbsp: [
    'tbsp',
    'tablespoon',
    'tablespoons',
  ],
  tsp: [
    'tsp',
    'teaspoon',
    'teaspoons',
  ],
};

function normalizeText(value: string) {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function findIngredient(
  match: IngredientMatch,
  pantryData: PantryData,
): PantryIngredient | null {
  if (!match.ingredientId) {
    return null;
  }

  return (
    pantryData.ingredients.find(
      (ingredient) =>
        ingredient.id === match.ingredientId,
    ) ?? null
  );
}

function findUnitByCode(
  pantryData: PantryData,
  expectedCode: string,
) {
  const normalizedExpectedCode =
    normalizeText(expectedCode);

  return (
    pantryData.units.find(
      (unit) =>
        normalizeText(unit.code) ===
        normalizedExpectedCode,
    ) ?? null
  );
}

function findAliasedUnit(
  receiptUnit: string,
  pantryData: PantryData,
): PantryUnit | null {
  const normalizedReceiptUnit =
    normalizeText(receiptUnit);

  for (const [unitCode, aliases] of Object.entries(
    UNIT_ALIASES,
  )) {
    const normalizedAliases = aliases.map(
      normalizeText,
    );

    if (
      normalizedAliases.includes(
        normalizedReceiptUnit,
      )
    ) {
      return findUnitByCode(
        pantryData,
        unitCode,
      );
    }
  }

  return null;
}

function convertWeightUnit(
  quantity: number,
  receiptUnit: string,
  pantryData: PantryData,
): ConvertedUnit | null {
  const normalizedUnit =
    normalizeText(receiptUnit);

  if (
    normalizedUnit === 'lb' ||
    normalizedUnit === 'lbs' ||
    normalizedUnit === 'pound' ||
    normalizedUnit === 'pounds'
  ) {
    const kilogramUnit = findUnitByCode(
      pantryData,
      'kg',
    );

    if (!kilogramUnit) {
      return null;
    }

    return {
      unit: kilogramUnit,
      quantity:
        Math.round(
          quantity * 0.453592 * 1000,
        ) / 1000,
    };
  }

  if (
    normalizedUnit === 'oz' ||
    normalizedUnit === 'ounce' ||
    normalizedUnit === 'ounces'
  ) {
    const gramUnit = findUnitByCode(
      pantryData,
      'g',
    );

    if (!gramUnit) {
      return null;
    }

    return {
      unit: gramUnit,
      quantity:
        Math.round(
          quantity * 28.3495 * 100,
        ) / 100,
    };
  }

  return null;
}

function convertVolumeUnit(
  quantity: number,
  receiptUnit: string,
  pantryData: PantryData,
): ConvertedUnit | null {
  const normalizedUnit =
    normalizeText(receiptUnit);

  if (
    normalizedUnit === 'floz' ||
    normalizedUnit === 'fluidounce' ||
    normalizedUnit === 'fluidounces'
  ) {
    const milliliterUnit = findUnitByCode(
      pantryData,
      'ml',
    );

    if (!milliliterUnit) {
      return null;
    }

    return {
      unit: milliliterUnit,
      quantity:
        Math.round(
          quantity * 29.5735 * 100,
        ) / 100,
    };
  }

  if (
    normalizedUnit === 'gallon' ||
    normalizedUnit === 'gallons' ||
    normalizedUnit === 'gal'
  ) {
    const literUnit = findUnitByCode(
      pantryData,
      'L',
    );

    if (!literUnit) {
      return null;
    }

    return {
      unit: literUnit,
      quantity:
        Math.round(
          quantity * 3.78541 * 100,
        ) / 100,
    };
  }

  return null;
}

function resolveReceiptUnit(
  quantity: number,
  receiptUnit: string,
  pantryData: PantryData,
  ingredient: PantryIngredient,
): ConvertedUnit | null {
  const directUnit = findAliasedUnit(
    receiptUnit,
    pantryData,
  );

  if (directUnit) {
    return {
      unit: directUnit,
      quantity,
    };
  }

  const convertedWeight = convertWeightUnit(
    quantity,
    receiptUnit,
    pantryData,
  );

  if (convertedWeight) {
    return convertedWeight;
  }

  const convertedVolume = convertVolumeUnit(
    quantity,
    receiptUnit,
    pantryData,
  );

  if (convertedVolume) {
    return convertedVolume;
  }

  const defaultUnit = pantryData.units.find(
    (unit) =>
      unit.id === ingredient.defaultUnitId,
  );

  if (
    defaultUnit &&
    !receiptUnit.trim()
  ) {
    return {
      unit: defaultUnit,
      quantity,
    };
  }

  return null;
}

export async function importReceiptItemsToPantry(
  draft: ReceiptDraft,
): Promise<ReceiptPantryImportResult> {
  const pantryData = await loadPantryData();

  const results: ReceiptPantryItemResult[] = [];

  for (const receiptItem of draft.items) {
    if (!receiptItem.addToPantry) {
      results.push({
        receiptItemId: receiptItem.id,
        receiptName: receiptItem.name,
        ingredientId: null,
        ingredientName: receiptItem.name,
        originalQuantity: receiptItem.quantity,
        originalUnit: receiptItem.unit,
        savedQuantity: null,
        savedUnit: null,
        confidence: 0,
        matchType: 'none',
        status: 'skipped',
        message:
          'The item was not selected for pantry tracking.',
      });

      continue;
    }

    const matchFromName =
      matchReceiptIngredient(
        receiptItem.name,
        pantryData.ingredients,
      );

    const match =
      matchFromName.ingredientId
        ? matchFromName
        : matchReceiptIngredient(
            receiptItem.rawName,
            pantryData.ingredients,
          );

    const ingredient = findIngredient(
      match,
      pantryData,
    );

    if (!ingredient) {
      results.push({
        receiptItemId: receiptItem.id,
        receiptName: receiptItem.name,
        ingredientId: null,
        ingredientName: receiptItem.name,
        originalQuantity: receiptItem.quantity,
        originalUnit: receiptItem.unit,
        savedQuantity: null,
        savedUnit: null,
        confidence: match.confidence,
        matchType: match.matchType,
        status: 'unmatched',
        message:
          'No matching ingredient was found in the catalog.',
      });

      continue;
    }

    const convertedUnit = resolveReceiptUnit(
      receiptItem.quantity,
      receiptItem.unit,
      pantryData,
      ingredient,
    );

    if (!convertedUnit) {
      results.push({
        receiptItemId: receiptItem.id,
        receiptName: receiptItem.name,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        originalQuantity: receiptItem.quantity,
        originalUnit: receiptItem.unit,
        savedQuantity: null,
        savedUnit: null,
        confidence: match.confidence,
        matchType: match.matchType,
        status: 'unmatched',
        message:
          `The unit "${receiptItem.unit}" could not be matched or converted.`,
      });

      continue;
    }

    try {
      await addPantryItem({
        householdId: pantryData.householdId,
        userId: pantryData.userId,
        ingredient,
        unit: convertedUnit.unit,
        quantity: convertedUnit.quantity,
        lowAt: 1,
        expiresOn: null,
      });

      results.push({
        receiptItemId: receiptItem.id,
        receiptName: receiptItem.name,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        originalQuantity: receiptItem.quantity,
        originalUnit: receiptItem.unit,
        savedQuantity:
          convertedUnit.quantity,
        savedUnit:
          convertedUnit.unit.code,
        confidence: match.confidence,
        matchType: match.matchType,
        status: 'saved',
        message:
          'The pantry quantity was added or merged successfully.',
      });
    } catch (error) {
      results.push({
        receiptItemId: receiptItem.id,
        receiptName: receiptItem.name,
        ingredientId: ingredient.id,
        ingredientName: ingredient.name,
        originalQuantity: receiptItem.quantity,
        originalUnit: receiptItem.unit,
        savedQuantity: null,
        savedUnit: null,
        confidence: match.confidence,
        matchType: match.matchType,
        status: 'unmatched',
        message:
          error instanceof Error
            ? error.message
            : 'MealSwipe could not save this pantry item.',
      });
    }
  }

  return {
    savedCount: results.filter(
      (item) => item.status === 'saved',
    ).length,
    skippedCount: results.filter(
      (item) => item.status === 'skipped',
    ).length,
    unmatchedCount: results.filter(
      (item) => item.status === 'unmatched',
    ).length,
    items: results,
  };
}