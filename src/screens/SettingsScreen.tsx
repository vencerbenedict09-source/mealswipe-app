import React, { useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';

import { Button, Card, Field, SectionTitle, colors } from '../components/UI';
import { useApp } from '../context/AppContext';
import { supabase } from '../lib/supabase';

export function SettingsScreen() {
  const {
    familyMembers,
    renameMember,
    meals,
    addMeal,
    removeMeal,
    resetAll,
  } = useApp();

  const [names, setNames] = useState(familyMembers);
  const [mealName, setMealName] = useState('');
  const [category, setCategory] = useState('Family');
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    try {
      setSigningOut(true);

      const { error } = await supabase.auth.signOut();

      if (error) {
        Alert.alert('Unable to sign out', error.message);
      }
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not sign you out. Please try again.',
      );
    } finally {
      setSigningOut(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(
      'Sign out?',
      'You will need to sign in again to access your household.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            void handleSignOut();
          },
        },
      ],
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SectionTitle>Account</SectionTitle>

      <Card>
        <Text style={styles.accountText}>
          You are signed in to MealSwipe and connected to your household.
        </Text>

        <Button
          title={signingOut ? 'Signing Out…' : 'Sign Out'}
          kind="danger"
          onPress={confirmSignOut}
          disabled={signingOut}
        />
      </Card>

      <SectionTitle>Family members</SectionTitle>

      <Card>
        {names.map((name, index) => (
          <Field
            key={index}
            value={name}
            onChangeText={(value) => {
              const nextNames = [...names];
              nextNames[index] = value;
              setNames(nextNames);
            }}
          />
        ))}

        <Button
          title="Save family names"
          onPress={() => {
            names.forEach((name, index) => {
              renameMember(index, name);
            });
          }}
        />
      </Card>

      <SectionTitle>Add a meal</SectionTitle>

      <Card>
        <Field
          placeholder="Meal name"
          value={mealName}
          onChangeText={setMealName}
        />

        <Field
          placeholder="Category"
          value={category}
          onChangeText={setCategory}
        />

        <Field
          placeholder="Description"
          value={description}
          onChangeText={setDescription}
        />

        <Field
          placeholder="Ingredients, separated by commas"
          value={ingredients}
          onChangeText={setIngredients}
          multiline
        />

        <Button
          title="Add meal"
          onPress={() => {
            if (!mealName.trim()) {
              Alert.alert('Meal name required');
              return;
            }

            addMeal({
              name: mealName.trim(),
              category: category.trim() || 'Family',
              description: description.trim(),
              ingredients: ingredients
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
            });

            setMealName('');
            setDescription('');
            setIngredients('');
          }}
        />
      </Card>

      <SectionTitle>Meal library</SectionTitle>

      {meals.map((meal) => (
        <Card key={meal.id}>
          <Text style={styles.name}>{meal.name}</Text>
          <Text style={styles.category}>{meal.category}</Text>

          <Button
            title="Delete meal"
            kind="danger"
            onPress={() => removeMeal(meal.id)}
          />
        </Card>
      ))}

      <SectionTitle>Danger zone</SectionTitle>

      <Card>
        <Text style={styles.dangerText}>
          This permanently erases all local votes, pantry items, expenses and
          changes stored on this device.
        </Text>

        <Button
          title="Reset local data"
          kind="danger"
          onPress={() =>
            Alert.alert(
              'Reset everything?',
              'This cannot be undone.',
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                },
                {
                  text: 'Reset',
                  style: 'destructive',
                  onPress: resetAll,
                },
              ],
            )
          }
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 40,
    backgroundColor: colors.bg,
  },
  accountText: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 12,
  },
  name: {
    fontSize: 18,
    fontWeight: '900',
  },
  category: {
    color: colors.muted,
    marginBottom: 6,
  },
  dangerText: {
    color: colors.muted,
    lineHeight: 20,
    marginBottom: 12,
  },
});