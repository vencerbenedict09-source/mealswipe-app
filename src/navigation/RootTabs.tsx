import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useApp } from '../context/AppContext';
import { HomeScreen } from '../screens/HomeScreen';
import { VoteScreen } from '../screens/VoteScreen';
import { PlanScreen } from '../screens/PlanScreen';
import { PantryScreen } from '../screens/PantryScreen';
import { ExpensesScreen } from '../screens/ExpensesScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { colors } from '../components/UI';

const Tab = createBottomTabNavigator();
const icon = (emoji: string) => ({ color }: { color: string }) => <Text style={{ color, fontSize: 18 }}>{emoji}</Text>;
export function RootTabs() {
  const { ready } = useApp();
  if (!ready) return <View style={{flex:1,alignItems:'center',justifyContent:'center'}}><ActivityIndicator size="large" color={colors.primary}/></View>;
  return <Tab.Navigator screenOptions={{ headerTitleStyle: { fontWeight: '900' }, tabBarActiveTintColor: colors.primary, tabBarLabelStyle: { fontSize: 10, fontWeight: '700' } }}>
    <Tab.Screen name="Home" component={HomeScreen} options={{tabBarIcon:icon('🏠')}}/>
    <Tab.Screen name="Vote" component={VoteScreen} options={{tabBarIcon:icon('❤️')}}/>
    <Tab.Screen name="Plan" component={PlanScreen} options={{tabBarIcon:icon('📅')}}/>
    <Tab.Screen name="Pantry" component={PantryScreen} options={{tabBarIcon:icon('🥫')}}/>
    <Tab.Screen name="Expenses" component={ExpensesScreen} options={{tabBarIcon:icon('🧾')}}/>
    <Tab.Screen name="Settings" component={SettingsScreen} options={{tabBarIcon:icon('⚙️')}}/>
  </Tab.Navigator>;
}
