import { supabase } from '../lib/supabase';

export type PantryIngredient = {
  id: string;
  name: string;
  normalizedName: string;
  defaultUnitId: string;
};

export type PantryUnit = {
  id: string;
  code: string;
  name: string;
  unitType: string;
};

export type PantryItem = {
  id: string;
  householdId: string;
  createdBy: string;
  ingredientId: string | null;
  unitId: string | null;
  name: string;
  normalizedName: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  lowAt: number;
  expiresOn: string | null;
  source: 'manual' | 'receipt' | 'ai';
  createdAt: string;
  updatedAt: string;
};

type PantryItemRow = {
  id: string;
  household_id: string;
  created_by: string;
  ingredient_id: string | null;
  unit_id: string | null;
  name: string;
  normalized_name: string | null;
  category: string | null;
  quantity: number | string;
  unit: string;
  low_at: number | string;
  expires_on: string | null;
  source: 'manual' | 'receipt' | 'ai';
  created_at: string;
  updated_at: string;
};

type IngredientRow = {
  id: string;
  name: string;
  normalized_name: string;
  default_unit_id: string;
};

type UnitRow = {
  id: string;
  code: string;
  name: string;
  unit_type: string;
};

export type PantryData = {
  userId: string;
  householdId: string;
  ingredients: PantryIngredient[];
  units: PantryUnit[];
  items: PantryItem[];
};

export type AddPantryItemInput = {
  householdId: string;
  userId: string;
  ingredient: PantryIngredient;
  unit: PantryUnit;
  quantity: number;
  lowAt: number;
  expiresOn?: string | null;
};

export type UpdatePantryItemInput = {
  itemId: string;
  quantity: number;
  lowAt: number;
  unit: PantryUnit;
  expiresOn?: string | null;
};

function toNumber(value: number | string) {
  const result = Number(value);

  return Number.isFinite(result) ? result : 0;
}

function mapPantryItem(row: PantryItemRow): PantryItem {
  return {
    id: row.id,
    householdId: row.household_id,
    createdBy: row.created_by,
    ingredientId: row.ingredient_id,
    unitId: row.unit_id,
    name: row.name,
    normalizedName: row.normalized_name,
    category: row.category,
    quantity: toNumber(row.quantity),
    unit: row.unit,
    lowAt: toNumber(row.low_at),
    expiresOn: row.expires_on,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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

  const { data: membership, error: membershipError } =
    await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', user.id)
      .maybeSingle();

  if (membershipError) {
    throw new Error(membershipError.message);
  }

  if (!membership?.household_id) {
    throw new Error(
      'Create or join a household before using the pantry.',
    );
  }

  return {
    userId: user.id,
    householdId: membership.household_id as string,
  };
}

async function loadIngredientCatalog() {
  const { data, error } = await supabase
    .from('ingredients')
    .select(
      'id, name, normalized_name, default_unit_id',
    )
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as IngredientRow[]).map(
    (ingredient): PantryIngredient => ({
      id: ingredient.id,
      name: ingredient.name,
      normalizedName: ingredient.normalized_name,
      defaultUnitId: ingredient.default_unit_id,
    }),
  );
}

async function loadUnits() {
  const { data, error } = await supabase
    .from('units')
    .select('id, code, name, unit_type')
    .order('unit_type', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as UnitRow[]).map(
    (unit): PantryUnit => ({
      id: unit.id,
      code: unit.code,
      name: unit.name,
      unitType: unit.unit_type,
    }),
  );
}

async function loadItems(householdId: string) {
  const { data, error } = await supabase
    .from('pantry_items')
    .select(
      `
        id,
        household_id,
        created_by,
        ingredient_id,
        unit_id,
        name,
        normalized_name,
        category,
        quantity,
        unit,
        low_at,
        expires_on,
        source,
        created_at,
        updated_at
      `,
    )
    .eq('household_id', householdId)
    .order('name', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as PantryItemRow[]).map(
    mapPantryItem,
  );
}

export async function loadPantryData(): Promise<PantryData> {
  const { userId, householdId } =
    await getAccountAndHousehold();

  const [ingredients, units, items] =
    await Promise.all([
      loadIngredientCatalog(),
      loadUnits(),
      loadItems(householdId),
    ]);

  return {
    userId,
    householdId,
    ingredients,
    units,
    items,
  };
}

export async function addPantryItem({
  householdId,
  userId,
  ingredient,
  unit,
  quantity,
  lowAt,
  expiresOn = null,
}: AddPantryItemInput) {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(
      'Quantity must be zero or greater.',
    );
  }

  if (!Number.isFinite(lowAt) || lowAt < 0) {
    throw new Error(
      'Low-stock level must be zero or greater.',
    );
  }

  const { data: existingItem, error: findError } =
    await supabase
      .from('pantry_items')
      .select('id, quantity')
      .eq('household_id', householdId)
      .eq('ingredient_id', ingredient.id)
      .eq('unit_id', unit.id)
      .maybeSingle();

  if (findError) {
    throw new Error(findError.message);
  }

  if (existingItem) {
    const nextQuantity =
      toNumber(existingItem.quantity) + quantity;

    const { error } = await supabase
      .from('pantry_items')
      .update({
        quantity: nextQuantity,
        low_at: lowAt,
        expires_on: expiresOn,
        name: ingredient.name,
        normalized_name: ingredient.normalizedName,
        unit: unit.code,
      })
      .eq('id', existingItem.id);

    if (error) {
      throw new Error(error.message);
    }

    return;
  }

  const { error } = await supabase
    .from('pantry_items')
    .insert({
      household_id: householdId,
      created_by: userId,
      ingredient_id: ingredient.id,
      unit_id: unit.id,
      name: ingredient.name,
      normalized_name: ingredient.normalizedName,
      quantity,
      unit: unit.code,
      low_at: lowAt,
      expires_on: expiresOn,
      source: 'manual',
    });

  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePantryItem({
  itemId,
  quantity,
  lowAt,
  unit,
  expiresOn = null,
}: UpdatePantryItemInput) {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(
      'Quantity must be zero or greater.',
    );
  }

  if (!Number.isFinite(lowAt) || lowAt < 0) {
    throw new Error(
      'Low-stock level must be zero or greater.',
    );
  }

  const { error } = await supabase
    .from('pantry_items')
    .update({
      quantity,
      low_at: lowAt,
      unit_id: unit.id,
      unit: unit.code,
      expires_on: expiresOn,
    })
    .eq('id', itemId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function changePantryQuantity(
  itemId: string,
  nextQuantity: number,
) {
  const safeQuantity = Math.max(0, nextQuantity);

  const { error } = await supabase
    .from('pantry_items')
    .update({
      quantity: safeQuantity,
    })
    .eq('id', itemId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deletePantryItem(
  itemId: string,
) {
  const { error } = await supabase
    .from('pantry_items')
    .delete()
    .eq('id', itemId);

  if (error) {
    throw new Error(error.message);
  }
}