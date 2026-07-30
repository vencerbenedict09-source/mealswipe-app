import React from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';

import {
  Button,
  Card,
  colors,
} from '../UI';

export type RecipeDifficulty =
  | 'easy'
  | 'medium'
  | 'hard';

export type Recipe = {
  id: string;
  name: string;
  normalized_name: string;
  description: string | null;
  cuisine: string | null;
  difficulty: RecipeDifficulty | null;
  prep_minutes: number;
  cook_minutes: number;
  servings: number;
  source: 'global' | 'family' | 'ai' | 'imported';
  household_id: string | null;
  created_by: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type RecipeCardProps = {
  recipe: Recipe;
  isFamilyRecipe: boolean;
  canDelete: boolean;
  onDelete: (recipe: Recipe) => void;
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

export function RecipeCard({
  recipe,
  isFamilyRecipe,
  canDelete,
  onDelete,
}: RecipeCardProps) {
  const navigation = useNavigation<any>();

  function openRecipe() {
    navigation.navigate('RecipeDetail', {
      recipeId: recipe.id,
      recipeName: recipe.name,
    });
  }

  function confirmDelete() {
    Alert.alert(
      `Delete ${recipe.name}?`,
      'This will also delete its ingredients and cooking steps.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDelete(recipe),
        },
      ],
    );
  }

  return (
    <Pressable
      onPress={openRecipe}
      style={({ pressed }) => [
        styles.pressable,
        pressed ? styles.pressed : undefined,
      ]}
    >
      <Card>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.name}>
              {recipe.name}
            </Text>

            <Text style={styles.type}>
              {isFamilyRecipe
                ? 'Family recipe'
                : 'Global recipe'}
            </Text>
          </View>

          <Text style={styles.sourceBadge}>
            {recipe.source.toUpperCase()}
          </Text>
        </View>

        {recipe.description ? (
          <Text style={styles.description}>
            {recipe.description}
          </Text>
        ) : null}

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
              {formatDifficulty(recipe.difficulty)}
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

        <View style={styles.openRow}>
          <Text style={styles.openText}>
            View recipe
          </Text>

          <Text style={styles.openArrow}>
            ›
          </Text>
        </View>

        {canDelete ? (
          <View
            onStartShouldSetResponder={() => true}
            onTouchEnd={(event) => {
              event.stopPropagation();
            }}
          >
            <Button
              title="Delete recipe"
              kind="danger"
              onPress={confirmDelete}
            />
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: 18,
  },
  pressed: {
    opacity: 0.72,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  name: {
    color: '#111827',
    fontSize: 21,
    fontWeight: '900',
  },
  type: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 3,
  },
  sourceBadge: {
    color: colors.primary,
    backgroundColor: '#FFF0EB',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontSize: 10,
    fontWeight: '900',
  },
  description: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 12,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
    marginBottom: 12,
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
  openRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    marginTop: 2,
    paddingTop: 12,
    marginBottom: 8,
  },
  openText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '900',
  },
  openArrow: {
    color: colors.primary,
    fontSize: 28,
    lineHeight: 28,
    fontWeight: '700',
  },
});