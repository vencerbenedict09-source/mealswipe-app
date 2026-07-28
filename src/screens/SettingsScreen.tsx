import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';
import { useApp } from '../context/AppContext';
import { Button, Card, Field, SectionTitle, colors } from '../components/UI';

export function SettingsScreen() {
  const { familyMembers, renameMember, meals, addMeal, removeMeal, resetAll } = useApp();
  const [names, setNames] = useState(familyMembers); const [mealName, setMealName] = useState(''); const [category, setCategory] = useState('Family'); const [description, setDescription] = useState(''); const [ingredients, setIngredients] = useState('');
  return <ScrollView contentContainerStyle={styles.container}><SectionTitle>Family members</SectionTitle><Card>{names.map((n,i) => <Field key={i} value={n} onChangeText={v => { const next=[...names]; next[i]=v; setNames(next); }}/>) }<Button title="Save family names" onPress={() => names.forEach((n,i)=>renameMember(i,n))}/></Card>
    <SectionTitle>Add a meal</SectionTitle><Card><Field placeholder="Meal name" value={mealName} onChangeText={setMealName}/><Field placeholder="Category" value={category} onChangeText={setCategory}/><Field placeholder="Description" value={description} onChangeText={setDescription}/><Field placeholder="Ingredients, separated by commas" value={ingredients} onChangeText={setIngredients} multiline/><Button title="Add meal" onPress={() => { if (!mealName.trim()) return Alert.alert('Meal name required'); addMeal({ name: mealName.trim(), category: category.trim() || 'Family', description: description.trim(), ingredients: ingredients.split(',').map(x=>x.trim()).filter(Boolean) }); setMealName(''); setDescription(''); setIngredients(''); }}/></Card>
    <SectionTitle>Meal library</SectionTitle>{meals.map(m => <Card key={m.id}><Text style={styles.name}>{m.name}</Text><Text style={styles.category}>{m.category}</Text><Button title="Delete meal" kind="danger" onPress={() => removeMeal(m.id)}/></Card>)}
    <SectionTitle>Danger zone</SectionTitle><Card><Text>This permanently erases all votes, pantry items, expenses, and changes on this device.</Text><Button title="Reset all data" kind="danger" onPress={() => Alert.alert('Reset everything?', 'This cannot be undone.', [{text:'Cancel'}, {text:'Reset', style:'destructive', onPress: resetAll}])}/></Card>
  </ScrollView>;
}
const styles = StyleSheet.create({ container: { padding: 18, paddingBottom: 40, backgroundColor: colors.bg }, name: { fontSize: 18, fontWeight: '900' }, category: { color: colors.muted, marginBottom: 6 } });
