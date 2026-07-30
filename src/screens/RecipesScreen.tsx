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
  RecipeCard,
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

function formatDifficulty(
  difficulty: RecipeDifficulty,
) {
  return (
    difficulty.charAt(0).toUpperCase() +
    difficulty.slice(1)
  );
}

export function RecipesScreen() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [householdId, setHouseholdId] =
    useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(
    null,
  );

  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] =
    useState('');
  const [cuisine, setCuisine] = useState('');
  const [difficulty, setDifficulty] =
    useState<RecipeDifficulty>('easy');
  const [prepMinutes, setPrepMinutes] =
    useState('10');
  const [cookMinutes, setCookMinutes] =
    useState('20');
  const [servings, setServings] = useState('5');

  const [showCreateForm, setShowCreateForm] =
    useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);
  const [saving, setSaving] = useState(false);

  const loadRecipes = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          Alert.alert(
            'Account unavailable',
            userError?.message ??
              'Please sign in again.',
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

        if (!membership?.household_id) {
          Alert.alert(
            'No family found',
            'Create or join a family before using recipes.',
          );
          return;
        }

        setHouseholdId(membership.household_id);

        const { data, error } = await supabase
          .from('recipes')
          .select('*')
          .eq('is_active', true)
          .order('name', { ascending: true });

        if (error) {
          Alert.alert(
            'Unable to load recipes',
            error.message,
          );
          return;
        }

        setRecipes((data ?? []) as Recipe[]);
      } catch {
        Alert.alert(
          'Connection problem',
          'MealSwipe could not load the recipe library.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);

  useEffect(() => {
    if (!householdId) {
      return;
    }

    const channel = supabase
      .channel(`recipes-${householdId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipes',
        },
        () => {
          void loadRecipes();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [householdId, loadRecipes]);

  const filteredRecipes = useMemo(() => {
    const cleanSearch = search
      .trim()
      .toLowerCase();

    if (!cleanSearch) {
      return recipes;
    }

    return recipes.filter((recipe) => {
      const recipeName =
        recipe.name.toLowerCase();
      const recipeCuisine =
        recipe.cuisine?.toLowerCase() ?? '';
      const recipeDescription =
        recipe.description?.toLowerCase() ?? '';

      return (
        recipeName.includes(cleanSearch) ||
        recipeCuisine.includes(cleanSearch) ||
        recipeDescription.includes(cleanSearch)
      );
    });
  }, [recipes, search]);

  const familyRecipes = useMemo(
    () =>
      filteredRecipes.filter(
        (recipe) =>
          recipe.household_id === householdId,
      ),
    [filteredRecipes, householdId],
  );

  const globalRecipes = useMemo(
    () =>
      filteredRecipes.filter(
        (recipe) => recipe.household_id === null,
      ),
    [filteredRecipes],
  );

  function resetCreateForm() {
    setName('');
    setDescription('');
    setCuisine('');
    setDifficulty('easy');
    setPrepMinutes('10');
    setCookMinutes('20');
    setServings('5');
  }

  async function createRecipe() {
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    const cleanCuisine = cuisine.trim();

    const parsedPrepMinutes = Number(prepMinutes);
    const parsedCookMinutes = Number(cookMinutes);
    const parsedServings = Number(servings);

    if (!cleanName) {
      Alert.alert(
        'Recipe name required',
        'Enter the name of the recipe.',
      );
      return;
    }

    if (
      !Number.isInteger(parsedPrepMinutes) ||
      parsedPrepMinutes < 0
    ) {
      Alert.alert(
        'Invalid preparation time',
        'Preparation time must be zero or more minutes.',
      );
      return;
    }

    if (
      !Number.isInteger(parsedCookMinutes) ||
      parsedCookMinutes < 0
    ) {
      Alert.alert(
        'Invalid cooking time',
        'Cooking time must be zero or more minutes.',
      );
      return;
    }

    if (
      !Number.isFinite(parsedServings) ||
      parsedServings <= 0
    ) {
      Alert.alert(
        'Invalid servings',
        'Servings must be greater than zero.',
      );
      return;
    }

    if (!householdId || !userId) {
      Alert.alert(
        'Family unavailable',
        'MealSwipe could not identify your family.',
      );
      return;
    }

    try {
      setSaving(true);

      const { data, error } = await supabase
        .from('recipes')
        .insert({
          name: cleanName,
          normalized_name:
            cleanName.toLowerCase(),
          description:
            cleanDescription || null,
          cuisine: cleanCuisine || null,
          difficulty,
          prep_minutes: parsedPrepMinutes,
          cook_minutes: parsedCookMinutes,
          servings: parsedServings,
          source: 'family',
          household_id: householdId,
          created_by: userId,
          image_url: null,
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        Alert.alert(
          'Unable to create recipe',
          error.message,
        );
        return;
      }

      setRecipes((currentRecipes) =>
        [...currentRecipes, data as Recipe].sort(
          (firstRecipe, secondRecipe) =>
            firstRecipe.name.localeCompare(
              secondRecipe.name,
            ),
        ),
      );

      resetCreateForm();
      setShowCreateForm(false);

      Alert.alert(
        'Recipe created',
        `${cleanName} was added to your family library.`,
      );
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not create the recipe.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecipe(recipe: Recipe) {
    const { error } = await supabase
      .from('recipes')
      .delete()
      .eq('id', recipe.id);

    if (error) {
      Alert.alert(
        'Unable to delete recipe',
        error.message,
      );
      return;
    }

    setRecipes((currentRecipes) =>
      currentRecipes.filter(
        (currentRecipe) =>
          currentRecipe.id !== recipe.id,
      ),
    );
  }

  function renderRecipe(recipe: Recipe) {
    const isFamilyRecipe =
      recipe.household_id === householdId;

    const canDelete =
      isFamilyRecipe &&
      recipe.created_by === userId;

    return (
      <RecipeCard
        key={recipe.id}
        recipe={recipe}
        isFamilyRecipe={isFamilyRecipe}
        canDelete={canDelete}
        onDelete={(selectedRecipe) => {
          void deleteRecipe(selectedRecipe);
        }}
      />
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
            void loadRecipes(true);
          }}
        />
      }
    >
      <Text style={styles.largeTitle}>
        Recipes
      </Text>

      <Text style={styles.subtitle}>
        Browse global recipes and create private
        recipes for your family.
      </Text>

      <Field
        placeholder="Search by recipe, cuisine, or description"
        value={search}
        onChangeText={setSearch}
      />

      <Button
        title={
          showCreateForm
            ? 'Close recipe form'
            : 'Create family recipe'
        }
        kind={
          showCreateForm
            ? 'secondary'
            : undefined
        }
        onPress={() =>
          setShowCreateForm(
            (currentValue) => !currentValue,
          )
        }
      />

      {showCreateForm ? (
        <>
          <SectionTitle>
            New family recipe
          </SectionTitle>

          <Card>
            <Field
              placeholder="Recipe name"
              value={name}
              onChangeText={setName}
              editable={!saving}
            />

            <Field
              placeholder="Description"
              value={description}
              onChangeText={setDescription}
              multiline
              editable={!saving}
            />

            <Field
              placeholder="Cuisine"
              value={cuisine}
              onChangeText={setCuisine}
              editable={!saving}
            />

            <Text style={styles.fieldLabel}>
              Difficulty
            </Text>

            <View style={styles.difficultyRow}>
              {(
                [
                  'easy',
                  'medium',
                  'hard',
                ] as RecipeDifficulty[]
              ).map((option) => {
                const selected =
                  difficulty === option;

                return (
                  <Pressable
                    key={option}
                    style={[
                      styles.difficultyButton,
                      selected
                        ? styles.difficultyButtonSelected
                        : undefined,
                    ]}
                    onPress={() =>
                      setDifficulty(option)
                    }
                    disabled={saving}
                  >
                    <Text
                      style={[
                        styles.difficultyText,
                        selected
                          ? styles.difficultyTextSelected
                          : undefined,
                      ]}
                    >
                      {formatDifficulty(option)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.row}>
              <Field
                style={styles.flex}
                placeholder="Prep minutes"
                keyboardType="number-pad"
                value={prepMinutes}
                onChangeText={setPrepMinutes}
                editable={!saving}
              />

              <Field
                style={styles.flex}
                placeholder="Cook minutes"
                keyboardType="number-pad"
                value={cookMinutes}
                onChangeText={setCookMinutes}
                editable={!saving}
              />
            </View>

            <Field
              placeholder="Servings"
              keyboardType="decimal-pad"
              value={servings}
              onChangeText={setServings}
              editable={!saving}
            />

            <Button
              title={
                saving
                  ? 'Creating recipe…'
                  : 'Create recipe'
              }
              onPress={createRecipe}
              disabled={saving}
            />
          </Card>
        </>
      ) : null}

      {loading ? (
        <Card>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />

          <Text style={styles.loadingText}>
            Loading recipe library…
          </Text>
        </Card>
      ) : null}

      {!loading ? (
        <>
          <SectionTitle>
            Family recipes
          </SectionTitle>

          {familyRecipes.length === 0 ? (
            <Card>
              <Text style={styles.emptyTitle}>
                No family recipes yet
              </Text>

              <Text style={styles.emptyText}>
                Create your first family recipe
                using the form above.
              </Text>
            </Card>
          ) : (
            familyRecipes.map(renderRecipe)
          )}

          <SectionTitle>
            Global recipes
          </SectionTitle>

          {globalRecipes.length === 0 ? (
            <Card>
              <Text style={styles.emptyTitle}>
                No global recipes yet
              </Text>

              <Text style={styles.emptyText}>
                The global recipe catalog will
                be imported after the recipe
                editor is complete.
              </Text>
            </Card>
          ) : (
            globalRecipes.map(renderRecipe)
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 48,
    backgroundColor: colors.bg,
  },
  largeTitle: {
    color: '#111827',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 22,
    marginTop: 3,
    marginBottom: 18,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  flex: {
    flex: 1,
  },
  loadingText: {
    color: colors.muted,
    textAlign: 'center',
    marginTop: 12,
  },
  fieldLabel: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  difficultyRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  difficultyButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  difficultyButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF0EB',
  },
  difficultyText: {
    color: colors.muted,
    fontWeight: '800',
  },
  difficultyTextSelected: {
    color: colors.primary,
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
});