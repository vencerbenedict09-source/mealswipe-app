import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { Card, SectionTitle, colors } from '../components/UI';
import { isoDate, startOfWeek } from '../utils/date';

export function HomeScreen() {
  const { meals, sessions, pantry, expenses, familyMembers } = useApp();
  const today = sessions.find(s => s.date === isoDate());
  const winner = meals.find(m => m.id === today?.winnerMealId);
  const weekStart = startOfWeek();
  const weekly = expenses.filter(e => new Date(`${e.date}T12:00:00`) >= weekStart).reduce((a, b) => a + b.amount, 0);
  const low = pantry.filter(x => x.quantity <= x.lowAt);
  return <ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.title}>MealSwipe</Text>
    <Text style={styles.subtitle}>Decide meals together. Buy only what you need.</Text>
    <Card style={styles.hero}><Text style={styles.kicker}>TODAY'S FAMILY MEAL</Text><Text style={styles.heroTitle}>{winner?.name ?? 'Voting is still open'}</Text><Text style={styles.heroText}>{winner?.description ?? 'Each family member can open Vote and choose the meals they like.'}</Text></Card>
    <SectionTitle>At a glance</SectionTitle>
    <View style={styles.row}>
      <Card style={styles.half}><Text style={styles.number}>{familyMembers.length}</Text><Text>Family members</Text></Card>
      <Card style={styles.half}><Text style={styles.number}>{meals.length}</Text><Text>Meal choices</Text></Card>
    </View>
    <View style={styles.row}>
      <Card style={styles.half}><Text style={styles.number}>{low.length}</Text><Text>Low pantry items</Text></Card>
      <Card style={styles.half}><Text style={styles.number}>${weekly.toFixed(2)}</Text><Text>Spent this week</Text></Card>
    </View>
    {low.length > 0 && <><SectionTitle>Shopping reminders</SectionTitle><Card>{low.map(x => <Text key={x.id} style={styles.list}>• {x.name}: {x.quantity} {x.unit}</Text>)}</Card></>}
  </ScrollView>;
}
const styles = StyleSheet.create({ container: { padding: 18, paddingBottom: 40, backgroundColor: colors.bg, flexGrow: 1 }, title: { fontSize: 34, fontWeight: '900', color: colors.primary }, subtitle: { fontSize: 16, color: colors.muted, marginBottom: 18 }, hero: { backgroundColor: '#FFF1EC', borderColor: '#FFD4C8' }, kicker: { fontSize: 12, fontWeight: '900', color: colors.primary, letterSpacing: 1.2 }, heroTitle: { fontSize: 27, fontWeight: '900', marginTop: 7 }, heroText: { color: colors.muted, marginTop: 8, lineHeight: 21 }, row: { flexDirection: 'row', gap: 10 }, half: { flex: 1 }, number: { fontSize: 24, fontWeight: '900', color: colors.secondary }, list: { lineHeight: 25 } });
