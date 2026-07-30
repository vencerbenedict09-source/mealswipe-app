import { CookingStepEditor } from '../components/recipes/CookingStepEditor';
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
  Recipe,
  RecipeDifficulty,
} from '../components/recipes/RecipeCard';
import {
  Button,
  Card,
  Field,
  SectionTitle,
  colors,
} from '../components/UI';
import { supabase } from '../lib/supabase';

type RecipeDetailScreenProps = {
  route: {
    params: {
      recipeId: string;
      recipeName?: string;
    };
  };
};

type IngredientItemRow = {
  id: string;
  recipe_id: string;
  ingredient_id: string;
  unit_id: string;
  quantity: number;
  is_optional: boolean;
  notes: string | null;
  sort_order: number;
  created_at: string;
};

type IngredientCatalogRow = {
  id: string;
  name: string;
  normalized_name: string;
  category_id: string;
  default_unit_id: string;
  is_active: boolean;
};

type UnitRow = {
  id: string;
  code: string;
  name: string | null;
};

type RecipeIngredient = IngredientItemRow & {
  ingredient_name: string;
  unit_code: string;
};

type RecipeStep = {
  id: string;
  recipe_id: string;
  step_number: number;
  instruction: string;
  created_at: string;
};

function formatDifficulty(
  difficulty: RecipeDifficulty | null,
) {
  if (!difficulty) {
    return 'Not specified';
  }

  return (
    difficulty.charAt(0).toUpperCase() +
    difficulty.slice(1)
  );
}

function formatQuantity(quantity: number) {
  if (Number.isInteger(quantity)) {
    return String(quantity);
  }

  return String(Number(quantity.toFixed(2)));
}

export function RecipeDetailScreen({
  route,
}: RecipeDetailScreenProps) {
  const { recipeId } = route.params;

  const [recipe, setRecipe] =
    useState<Recipe | null>(null);

  const [ingredients, setIngredients] = useState<
    RecipeIngredient[]
  >([]);

  const [steps, setSteps] = useState<RecipeStep[]>([]);

  const [ingredientCatalog, setIngredientCatalog] =
    useState<IngredientCatalogRow[]>([]);

  const [units, setUnits] = useState<UnitRow[]>([]);

  const [userId, setUserId] = useState<string | null>(
    null,
  );

  const [householdId, setHouseholdId] =
    useState<string | null>(null);

  const [showIngredientEditor, setShowIngredientEditor] =
    useState(false);

  const [ingredientSearch, setIngredientSearch] =
    useState('');

  const [selectedIngredient, setSelectedIngredient] =
    useState<IngredientCatalogRow | null>(null);

  const [selectedUnitId, setSelectedUnitId] =
    useState<string | null>(null);

  const [quantity, setQuantity] = useState('1');
  const [ingredientNotes, setIngredientNotes] =
    useState('');

  const [isOptional, setIsOptional] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);

  const [savingIngredient, setSavingIngredient] =
    useState(false);

  const [deletingIngredientId, setDeletingIngredientId] =
    useState<string | null>(null);

  const canEdit =
    Boolean(recipe?.household_id) &&
    recipe?.household_id === householdId;

  const loadAccount = useCallback(async () => {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      Alert.alert(
        'Account unavailable',
        userError?.message ?? 'Please sign in again.',
      );
      return;
    }

    setUserId(user.id);

    const {
      data: membership,
      error: membershipError,
    } = await supabase
      .from('household_members')
      .select('household_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (membershipError) {
      Alert.alert(
        'Unable to load family',
        membershipError.message,
      );
      return;
    }

    setHouseholdId(
      membership?.household_id ?? null,
    );
  }, []);

  const loadIngredientCatalog =
    useCallback(async () => {
      const [
        ingredientResult,
        unitResult,
      ] = await Promise.all([
        supabase
          .from('ingredients')
          .select(
            'id, name, normalized_name, category_id, default_unit_id, is_active',
          )
          .eq('is_active', true)
          .order('name', {
            ascending: true,
          }),

        supabase
          .from('units')
          .select('id, code, name')
          .order('code', {
            ascending: true,
          }),
      ]);

      if (ingredientResult.error) {
        Alert.alert(
          'Unable to load ingredient catalog',
          ingredientResult.error.message,
        );
        return;
      }

      if (unitResult.error) {
        Alert.alert(
          'Unable to load units',
          unitResult.error.message,
        );
        return;
      }

      setIngredientCatalog(
        (ingredientResult.data ??
          []) as IngredientCatalogRow[],
      );

      setUnits(
        (unitResult.data ?? []) as UnitRow[],
      );
    }, []);

  const loadRecipe = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const {
          data: recipeData,
          error: recipeError,
        } = await supabase
          .from('recipes')
          .select('*')
          .eq('id', recipeId)
          .single();

        if (recipeError) {
          Alert.alert(
            'Unable to load recipe',
            recipeError.message,
          );
          return;
        }

        setRecipe(recipeData as Recipe);

        const {
          data: ingredientItemData,
          error: ingredientItemError,
        } = await supabase
          .from('recipe_ingredient_items')
          .select(
            'id, recipe_id, ingredient_id, unit_id, quantity, is_optional, notes, sort_order, created_at',
          )
          .eq('recipe_id', recipeId)
          .order('sort_order', {
            ascending: true,
          });

        if (ingredientItemError) {
          Alert.alert(
            'Unable to load ingredients',
            ingredientItemError.message,
          );
          return;
        }

        const ingredientItems =
          (ingredientItemData ??
            []) as IngredientItemRow[];

        if (ingredientItems.length === 0) {
          setIngredients([]);
        } else {
          const ingredientIds = Array.from(
            new Set(
              ingredientItems.map(
                (item) => item.ingredient_id,
              ),
            ),
          );

          const unitIds = Array.from(
            new Set(
              ingredientItems.map(
                (item) => item.unit_id,
              ),
            ),
          );

          const [
            ingredientResult,
            unitResult,
          ] = await Promise.all([
            supabase
              .from('ingredients')
              .select('id, name')
              .in('id', ingredientIds),

            supabase
              .from('units')
              .select('id, code')
              .in('id', unitIds),
          ]);

          if (ingredientResult.error) {
            Alert.alert(
              'Unable to load ingredient names',
              ingredientResult.error.message,
            );
            return;
          }

          if (unitResult.error) {
            Alert.alert(
              'Unable to load units',
              unitResult.error.message,
            );
            return;
          }

          const ingredientNameById =
            new Map<string, string>();

          (
            ingredientResult.data ?? []
          ).forEach((ingredient) => {
            ingredientNameById.set(
              ingredient.id,
              ingredient.name,
            );
          });

          const unitCodeById =
            new Map<string, string>();

          (unitResult.data ?? []).forEach(
            (unit) => {
              unitCodeById.set(
                unit.id,
                unit.code,
              );
            },
          );

          const combinedIngredients =
            ingredientItems.map((item) => ({
              ...item,
              ingredient_name:
                ingredientNameById.get(
                  item.ingredient_id,
                ) ?? 'Unknown ingredient',
              unit_code:
                unitCodeById.get(item.unit_id) ??
                '',
            }));

          setIngredients(combinedIngredients);
        }

        const {
          data: stepData,
          error: stepError,
        } = await supabase
          .from('recipe_steps')
          .select('*')
          .eq('recipe_id', recipeId)
          .order('step_number', {
            ascending: true,
          });

        if (stepError) {
          Alert.alert(
            'Unable to load cooking steps',
            stepError.message,
          );
          return;
        }

        setSteps((stepData ?? []) as RecipeStep[]);
      } catch {
        Alert.alert(
          'Connection problem',
          'MealSwipe could not load this recipe.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [recipeId],
  );

  useEffect(() => {
    void Promise.all([
      loadAccount(),
      loadIngredientCatalog(),
      loadRecipe(),
    ]);
  }, [
    loadAccount,
    loadIngredientCatalog,
    loadRecipe,
  ]);

  useEffect(() => {
    const ingredientChannel = supabase
      .channel(`recipe-ingredients-${recipeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipe_ingredient_items',
          filter: `recipe_id=eq.${recipeId}`,
        },
        () => {
          void loadRecipe();
        },
      )
      .subscribe();

    const stepChannel = supabase
      .channel(`recipe-steps-${recipeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipe_steps',
          filter: `recipe_id=eq.${recipeId}`,
        },
        () => {
          void loadRecipe();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(
        ingredientChannel,
      );

      void supabase.removeChannel(stepChannel);
    };
  }, [recipeId, loadRecipe]);

  const filteredIngredientCatalog = useMemo(() => {
    const cleanSearch = ingredientSearch
      .trim()
      .toLowerCase();

    if (!cleanSearch) {
      return ingredientCatalog.slice(0, 10);
    }

    return ingredientCatalog
      .filter((ingredient) => {
        return (
          ingredient.name
            .toLowerCase()
            .includes(cleanSearch) ||
          ingredient.normalized_name.includes(
            cleanSearch,
          )
        );
      })
      .slice(0, 10);
  }, [
    ingredientCatalog,
    ingredientSearch,
  ]);

  function resetIngredientEditor() {
    setIngredientSearch('');
    setSelectedIngredient(null);
    setSelectedUnitId(null);
    setQuantity('1');
    setIngredientNotes('');
    setIsOptional(false);
  }

  function closeIngredientEditor() {
    resetIngredientEditor();
    setShowIngredientEditor(false);
  }

  function chooseIngredient(
    ingredient: IngredientCatalogRow,
  ) {
    setSelectedIngredient(ingredient);
    setSelectedUnitId(
      ingredient.default_unit_id,
    );
    setIngredientSearch(ingredient.name);
  }

  async function saveIngredient() {
    if (!selectedIngredient) {
      Alert.alert(
        'Ingredient required',
        'Search for and select an ingredient.',
      );
      return;
    }

    if (!selectedUnitId) {
      Alert.alert(
        'Unit required',
        'Choose a unit for this ingredient.',
      );
      return;
    }

    const parsedQuantity = Number(quantity);

    if (
      !Number.isFinite(parsedQuantity) ||
      parsedQuantity <= 0
    ) {
      Alert.alert(
        'Invalid quantity',
        'Quantity must be greater than zero.',
      );
      return;
    }

    if (!canEdit || !userId) {
      Alert.alert(
        'Editing unavailable',
        'Only members of this family can edit this recipe.',
      );
      return;
    }

    const alreadyExists = ingredients.some(
      (ingredient) =>
        ingredient.ingredient_id ===
        selectedIngredient.id,
    );

    if (alreadyExists) {
      Alert.alert(
        'Ingredient already added',
        `${selectedIngredient.name} is already in this recipe.`,
      );
      return;
    }

    try {
      setSavingIngredient(true);

      const nextSortOrder =
        ingredients.length === 0
          ? 1
          : Math.max(
              ...ingredients.map(
                (ingredient) =>
                  ingredient.sort_order,
              ),
            ) + 1;

      const { error } = await supabase
        .from('recipe_ingredient_items')
        .insert({
          recipe_id: recipeId,
          ingredient_id:
            selectedIngredient.id,
          unit_id: selectedUnitId,
          quantity: parsedQuantity,
          is_optional: isOptional,
          notes:
            ingredientNotes.trim() || null,
          sort_order: nextSortOrder,
        });

      if (error) {
        Alert.alert(
          'Unable to add ingredient',
          error.message,
        );
        return;
      }

      closeIngredientEditor();
      await loadRecipe();
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not save this ingredient.',
      );
    } finally {
      setSavingIngredient(false);
    }
  }

  async function deleteIngredient(
    ingredient: RecipeIngredient,
  ) {
    try {
      setDeletingIngredientId(ingredient.id);

      const { error } = await supabase
        .from('recipe_ingredient_items')
        .delete()
        .eq('id', ingredient.id);

      if (error) {
        Alert.alert(
          'Unable to delete ingredient',
          error.message,
        );
        return;
      }

      setIngredients((currentIngredients) =>
        currentIngredients.filter(
          (currentIngredient) =>
            currentIngredient.id !==
            ingredient.id,
        ),
      );
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not delete this ingredient.',
      );
    } finally {
      setDeletingIngredientId(null);
    }
  }

  function confirmDeleteIngredient(
    ingredient: RecipeIngredient,
  ) {
    Alert.alert(
      `Remove ${ingredient.ingredient_name}?`,
      'This ingredient will be removed from the recipe.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void deleteIngredient(ingredient);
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
          Loading recipe…
        </Text>
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.errorTitle}>
          Recipe unavailable
        </Text>

        <Text style={styles.errorText}>
          This recipe could not be found.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void loadRecipe(true);
          }}
        />
      }
    >
      <Text style={styles.title}>
        {recipe.name}
      </Text>

      <View style={styles.badgeRow}>
        <Text style={styles.sourceBadge}>
          {recipe.source.toUpperCase()}
        </Text>

        <Text style={styles.recipeTypeBadge}>
          {recipe.household_id
            ? 'FAMILY RECIPE'
            : 'GLOBAL RECIPE'}
        </Text>
      </View>

      {recipe.description ? (
        <Text style={styles.description}>
          {recipe.description}
        </Text>
      ) : (
        <Text style={styles.noDescription}>
          No description has been added.
        </Text>
      )}

      <SectionTitle>
        Recipe information
      </SectionTitle>

      <Card>
        <View style={styles.detailsGrid}>
          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Cuisine
            </Text>

            <Text style={styles.detailValue}>
              {recipe.cuisine || 'Not specified'}
            </Text>
          </View>

          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Difficulty
            </Text>

            <Text style={styles.detailValue}>
              {formatDifficulty(
                recipe.difficulty,
              )}
            </Text>
          </View>

          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Preparation
            </Text>

            <Text style={styles.detailValue}>
              {recipe.prep_minutes} min
            </Text>
          </View>

          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Cooking
            </Text>

            <Text style={styles.detailValue}>
              {recipe.cook_minutes} min
            </Text>
          </View>

          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Total
            </Text>

            <Text style={styles.detailValue}>
              {recipe.prep_minutes +
                recipe.cook_minutes}{' '}
              min
            </Text>
          </View>

          <View style={styles.detailBox}>
            <Text style={styles.detailLabel}>
              Servings
            </Text>

            <Text style={styles.detailValue}>
              {recipe.servings}
            </Text>
          </View>
        </View>
      </Card>

      <SectionTitle>
        Ingredients
      </SectionTitle>

      {canEdit ? (
        <Button
          title={
            showIngredientEditor
              ? 'Close ingredient editor'
              : 'Add ingredient'
          }
          kind={
            showIngredientEditor
              ? 'secondary'
              : undefined
          }
          onPress={() => {
            if (showIngredientEditor) {
              closeIngredientEditor();
            } else {
              setShowIngredientEditor(true);
            }
          }}
        />
      ) : null}

      {showIngredientEditor && canEdit ? (
        <Card>
          <Text style={styles.editorTitle}>
            Add an ingredient
          </Text>

          <Text style={styles.editorHelp}>
            Search the catalog and select one
            ingredient.
          </Text>

          <Field
            placeholder="Search ingredients"
            value={ingredientSearch}
            onChangeText={(text) => {
              setIngredientSearch(text);

              if (
                selectedIngredient &&
                text !== selectedIngredient.name
              ) {
                setSelectedIngredient(null);
                setSelectedUnitId(null);
              }
            }}
            editable={!savingIngredient}
          />

          {!selectedIngredient ? (
            <View style={styles.searchResults}>
              {filteredIngredientCatalog.length ===
              0 ? (
                <Text style={styles.noResultsText}>
                  No matching ingredients found.
                </Text>
              ) : (
                filteredIngredientCatalog.map(
                  (ingredient) => (
                    <Pressable
                      key={ingredient.id}
                      style={({ pressed }) => [
                        styles.searchResultButton,
                        pressed
                          ? styles.pressed
                          : undefined,
                      ]}
                      onPress={() =>
                        chooseIngredient(
                          ingredient,
                        )
                      }
                      disabled={savingIngredient}
                    >
                      <Text
                        style={
                          styles.searchResultText
                        }
                      >
                        {ingredient.name}
                      </Text>

                      <Text
                        style={
                          styles.searchResultAction
                        }
                      >
                        Select
                      </Text>
                    </Pressable>
                  ),
                )
              )}
            </View>
          ) : (
            <View style={styles.selectedBox}>
              <View style={styles.flex}>
                <Text
                  style={styles.selectedLabel}
                >
                  Selected ingredient
                </Text>

                <Text
                  style={styles.selectedName}
                >
                  {selectedIngredient.name}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  setSelectedIngredient(null);
                  setSelectedUnitId(null);
                  setIngredientSearch('');
                }}
                disabled={savingIngredient}
              >
                <Text style={styles.changeText}>
                  Change
                </Text>
              </Pressable>
            </View>
          )}

          {selectedIngredient ? (
            <>
              <Text style={styles.fieldLabel}>
                Quantity
              </Text>

              <Field
                placeholder="Quantity"
                keyboardType="decimal-pad"
                value={quantity}
                onChangeText={setQuantity}
                editable={!savingIngredient}
              />

              <Text style={styles.fieldLabel}>
                Unit
              </Text>

              <View style={styles.unitGrid}>
                {units.map((unit) => {
                  const selected =
                    selectedUnitId === unit.id;

                  return (
                    <Pressable
                      key={unit.id}
                      style={[
                        styles.unitButton,
                        selected
                          ? styles.unitButtonSelected
                          : undefined,
                      ]}
                      onPress={() =>
                        setSelectedUnitId(unit.id)
                      }
                      disabled={savingIngredient}
                    >
                      <Text
                        style={[
                          styles.unitButtonText,
                          selected
                            ? styles.unitButtonTextSelected
                            : undefined,
                        ]}
                      >
                        {unit.code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>
                Notes
              </Text>

              <Field
                placeholder="Example: minced or sliced"
                value={ingredientNotes}
                onChangeText={setIngredientNotes}
                multiline
                editable={!savingIngredient}
              />

              <Pressable
                style={[
                  styles.optionalButton,
                  isOptional
                    ? styles.optionalButtonSelected
                    : undefined,
                ]}
                onPress={() =>
                  setIsOptional(
                    (currentValue) =>
                      !currentValue,
                  )
                }
                disabled={savingIngredient}
              >
                <View
                  style={[
                    styles.checkbox,
                    isOptional
                      ? styles.checkboxSelected
                      : undefined,
                  ]}
                >
                  {isOptional ? (
                    <Text
                      style={styles.checkmark}
                    >
                      ✓
                    </Text>
                  ) : null}
                </View>

                <View style={styles.flex}>
                  <Text
                    style={
                      styles.optionalButtonTitle
                    }
                  >
                    Optional ingredient
                  </Text>

                  <Text
                    style={
                      styles.optionalButtonHelp
                    }
                  >
                    The recipe can still be made
                    without this ingredient.
                  </Text>
                </View>
              </Pressable>

              <Button
                title={
                  savingIngredient
                    ? 'Saving ingredient…'
                    : 'Save ingredient'
                }
                onPress={saveIngredient}
                disabled={savingIngredient}
              />
            </>
          ) : null}
        </Card>
      ) : null}

      {ingredients.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            No ingredients yet
          </Text>

          <Text style={styles.emptyText}>
            Tap Add ingredient to begin building
            this recipe.
          </Text>
        </Card>
      ) : (
        <Card>
          {ingredients.map(
            (ingredient, index) => (
              <View
                key={ingredient.id}
                style={[
                  styles.listRow,
                  index < ingredients.length - 1
                    ? styles.listRowBorder
                    : undefined,
                ]}
              >
                <View style={styles.listNumber}>
                  <Text
                    style={styles.listNumberText}
                  >
                    {index + 1}
                  </Text>
                </View>

                <View style={styles.listContent}>
                  <Text
                    style={styles.ingredientName}
                  >
                    {formatQuantity(
                      ingredient.quantity,
                    )}{' '}
                    {ingredient.unit_code}{' '}
                    {ingredient.ingredient_name}
                  </Text>

                  {ingredient.is_optional ? (
                    <Text
                      style={styles.optionalText}
                    >
                      Optional
                    </Text>
                  ) : null}

                  {ingredient.notes ? (
                    <Text style={styles.notesText}>
                      {ingredient.notes}
                    </Text>
                  ) : null}

                  {canEdit ? (
                    <Pressable
                      style={styles.removeButton}
                      onPress={() =>
                        confirmDeleteIngredient(
                          ingredient,
                        )
                      }
                      disabled={
                        deletingIngredientId ===
                        ingredient.id
                      }
                    >
                      <Text
                        style={styles.removeText}
                      >
                        {deletingIngredientId ===
                        ingredient.id
                          ? 'Removing…'
                          : 'Remove'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ),
          )}
        </Card>
      )}

      <SectionTitle>
  Cooking instructions
</SectionTitle>

<CookingStepEditor
  recipeId={recipeId}
  canEdit={canEdit}
/>
      {steps.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            No cooking instructions yet
          </Text>

          <Text style={styles.emptyText}>
            Cooking step editing will be added
            next.
          </Text>
        </Card>
      ) : (
        <Card>
          {steps.map((step, index) => (
            <View
              key={step.id}
              style={[
                styles.listRow,
                index < steps.length - 1
                  ? styles.listRowBorder
                  : undefined,
              ]}
            >
              <View style={styles.stepNumber}>
                <Text
                  style={styles.stepNumberText}
                >
                  {step.step_number}
                </Text>
              </View>

              <Text style={styles.stepText}>
                {step.instruction}
              </Text>
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.65,
  },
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
    marginTop: 6,
    textAlign: 'center',
  },
  container: {
    padding: 18,
    paddingBottom: 48,
    backgroundColor: colors.bg,
  },
  title: {
    color: '#111827',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  sourceBadge: {
    color: colors.primary,
    backgroundColor: '#FFF0EB',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 10,
    fontWeight: '900',
  },
  recipeTypeBadge: {
    color: '#374151',
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 10,
    fontWeight: '900',
  },
  description: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 14,
  },
  noDescription: {
    color: colors.muted,
    fontSize: 15,
    fontStyle: 'italic',
    marginTop: 14,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailBox: {
    width: '31%',
    minWidth: 92,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    padding: 10,
  },
  detailLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  detailValue: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '900',
    marginTop: 3,
  },
  editorTitle: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
  },
  editorHelp: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 14,
  },
  searchResults: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 14,
  },
  searchResultButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchResultText: {
    flex: 1,
    color: '#111827',
    fontSize: 15,
    fontWeight: '800',
  },
  searchResultAction: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
    marginLeft: 12,
  },
  noResultsText: {
    color: colors.muted,
    fontSize: 14,
    padding: 14,
  },
  selectedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 14,
    backgroundColor: '#FFF7F4',
    padding: 14,
    marginBottom: 16,
  },
  selectedLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  selectedName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 3,
  },
  changeText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
    marginLeft: 12,
  },
  fieldLabel: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  unitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  unitButton: {
    minWidth: 58,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
  },
  unitButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF0EB',
  },
  unitButtonText: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '800',
  },
  unitButtonTextSelected: {
    color: colors.primary,
  },
  optionalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    padding: 13,
    marginBottom: 16,
  },
  optionalButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF7F4',
  },
  checkbox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#9CA3AF',
    borderRadius: 7,
    marginRight: 12,
  },
  checkboxSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  optionalButtonTitle: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '900',
  },
  optionalButtonHelp: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  emptyTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 5,
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
  },
  listRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  listNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    marginRight: 11,
  },
  listNumberText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '900',
  },
  listContent: {
    flex: 1,
  },
  ingredientName: {
    color: '#111827',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
  },
  optionalText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 3,
  },
  notesText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  removeButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 5,
  },
  removeText: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '900',
  },
  stepNumber: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF0EB',
    marginRight: 12,
  },
  stepNumberText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '900',
  },
  stepText: {
    flex: 1,
    color: '#111827',
    fontSize: 15,
    lineHeight: 22,
    paddingTop: 5,
  },
});