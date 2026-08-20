import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';

import { colors } from '../components/UI';
import { useApp } from '../context/AppContext';
import { ExpensesScreen } from '../screens/ExpensesScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { PantryScreen } from '../screens/PantryScreen';
import { ShoppingListScreen } from '../screens/ShoppingListScreen';
import { PlanScreen } from '../screens/PlanScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { WeeklyVoteScreen } from '../screens/WeeklyVoteScreen';
import { RecipesStack } from './RecipesStack';

const Tab = createBottomTabNavigator();

function tabIcon(label: string) {
  return function TabIcon({
    color,
  }: {
    color: string;
  }) {
    return (
      <Text style={[styles.tabIcon, { color }]}>
        {label}
      </Text>
    );
  };
}

export function RootTabs() {
  const { ready } = useApp();

  if (!ready) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />
      </View>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{
        headerTitleStyle: {
          fontWeight: '900',
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: {
          fontSize: 9,
          fontWeight: '700',
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: tabIcon('H'),
        }}
      />

      <Tab.Screen
        name="Recipes"
        component={RecipesStack}
        options={{
          headerShown: false,
          tabBarIcon: tabIcon('R'),
        }}
      />

      <Tab.Screen
        name="Vote"
        component={WeeklyVoteScreen}
        options={{
          title: 'Weekly Vote',
          tabBarIcon: tabIcon('V'),
        }}
      />

      <Tab.Screen
        name="Plan"
        component={PlanScreen}
        options={{
          tabBarIcon: tabIcon('P'),
        }}
      />

      <Tab.Screen
  name="Shopping"
  component={ShoppingListScreen}
  options={{
    title: 'Shopping List',
    tabBarLabel: 'Shopping',
    tabBarIcon: tabIcon('SL'),
  }}
/>

      <Tab.Screen
        name="Pantry"
        component={PantryScreen}
        options={{
          tabBarIcon: tabIcon('PA'),
        }}
      />

      <Tab.Screen
        name="Expenses"
        component={ExpensesScreen}
        options={{
          tabBarIcon: tabIcon('E'),
        }}
      />

      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarIcon: tabIcon('S'),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIcon: {
    fontSize: 13,
    fontWeight: '900',
  },
});