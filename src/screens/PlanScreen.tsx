import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useApp } from '../context/AppContext';
import { Card, SectionTitle, colors } from '../components/UI';

export function PlanScreen() {
  const { sessions, meals, pantry } = useApp();
  const completed = sessions.filter(s => s.winnerMealId).sort((a,b) => b.date.localeCompare(a.date));
  const missingFor = (ingredients: string[]) => ingredients.filter(i => !pantry.some(p => i.toLowerCase().includes(p.name.toLowerCase()) && p.quantity > 0));
  return <ScrollView contentContainerStyle={styles.container}>
    <SectionTitle>Meal plan and grocery list</SectionTitle>
    {completed.length === 0 && <Card><Text>Finalize a vote to create your first meal plan.</Text></Card>}
    {completed.map(s => { const meal = meals.find(m => m.id === s.winnerMealId); if (!meal) return null; const missing = missingFor(meal.ingredients); return <Card key={s.id}><Text style={styles.date}>{s.date}</Text><Text style={styles.name}>{meal.name}</Text><Text style={styles.label}>Ingredients</Text>{meal.ingredients.map(x => <Text key={x} style={styles.item}>• {x}</Text>)}<Text style={styles.label}>Likely shopping list</Text>{missing.length ? missing.map(x => <Text key={x} style={styles.missing}>□ {x}</Text>) : <Text style={styles.good}>Your pantry appears to cover this meal.</Text>}</Card>; })}
  </ScrollView>;
}
const styles = StyleSheet.create({ container: { padding: 18, paddingBottom: 40, backgroundColor: colors.bg, flexGrow: 1 }, date: { color: colors.muted }, name: { fontSize: 23, fontWeight: '900', marginVertical: 6 }, label: { marginTop: 12, marginBottom: 5, fontWeight: '900' }, item: { lineHeight: 23 }, missing: { lineHeight: 24, color: '#9A3412' }, good: { color: colors.secondary, fontWeight: '700' } });
