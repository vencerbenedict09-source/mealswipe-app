import React from 'react';
import {
  createNativeStackNavigator,
} from '@react-navigation/native-stack';

import { colors } from '../components/UI';
import { RecipeDetailScreen } from '../screens/RecipeDetailScreen';
import { RecipesScreen } from '../screens/RecipesScreen';

export type RecipesStackParamList = {
  RecipeLibrary: undefined;
  RecipeDetail: {
    recipeId: string;
    recipeName?: string;
  };
};

const Stack =
  createNativeStackNavigator<RecipesStackParamList>();

export function RecipesStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerTitleStyle: {
          fontWeight: '900',
        },
        headerTintColor: colors.primary,
      }}
    >
      <Stack.Screen
        name="RecipeLibrary"
        component={RecipesScreen}
        options={{
          title: 'Recipes',
        }}
      />

      <Stack.Screen
        name="RecipeDetail"
        component={RecipeDetailScreen}
        options={({ route }) => ({
          title:
            route.params.recipeName ??
            'Recipe Details',
        })}
      />
    </Stack.Navigator>
  );
}