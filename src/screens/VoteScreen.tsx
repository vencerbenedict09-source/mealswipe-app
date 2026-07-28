import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { Button, Card, SectionTitle, colors } from '../components/UI';
import { isoDate } from '../utils/date';

export function VoteScreen() {
  const { meals, sessions, familyMembers, currentMember, setCurrentMember, castVote, finalizeToday } = useApp();
  const [index, setIndex] = useState(0);
  const meal = meals[index];
  const session = sessions.find(s => s.date === isoDate());
  const liked = meal ? (session?.votes[meal.id] ?? []).includes(currentMember) : false;
  const winner = meals.find(m => m.id === session?.winnerMealId);
  const counts = useMemo(() => meals.map(m => ({ name: m.name, count: session?.votes[m.id]?.length ?? 0 })).sort((a,b) => b.count-a.count), [meals, session]);
  const advance = () => setIndex(i => meals.length ? (i + 1) % meals.length : 0);
  if (!meal) return <View style={styles.empty}><Text>Add meals in Settings first.</Text></View>;
  return <ScrollView contentContainerStyle={styles.container}>
    <SectionTitle>Who is voting?</SectionTitle>
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>{familyMembers.map(name => <Button key={name} title={name} kind={name === currentMember ? 'secondary' : 'ghost'} onPress={() => { setCurrentMember(name); setIndex(0); }} />)}</ScrollView>
    <Text style={styles.progress}>Meal {index + 1} of {meals.length}</Text>
    <Card style={styles.mealCard}><Text style={styles.category}>{meal.category.toUpperCase()}</Text><Text style={styles.mealName}>{meal.name}</Text><Text style={styles.description}>{meal.description}</Text><Text style={styles.votes}>{session?.votes[meal.id]?.length ?? 0} family vote(s)</Text></Card>
    <View style={styles.row}><View style={styles.flex}><Button title="Pass" kind="danger" onPress={() => { castVote(meal.id, false); advance(); }} /></View><View style={styles.flex}><Button title={liked ? 'Liked ✓' : 'Like'} kind="secondary" onPress={() => { castVote(meal.id, true); advance(); }} /></View></View>
    <Button title="Choose today's winner" onPress={() => { finalizeToday(); Alert.alert('Winner selected', 'The meal with the most likes is now today’s meal.'); }} />
    {winner && <Card style={styles.winner}><Text style={styles.category}>TODAY'S WINNER</Text><Text style={styles.mealName}>{winner.name}</Text><Text style={styles.description}>{winner.ingredients.join(' • ')}</Text></Card>}
    <SectionTitle>Live vote totals</SectionTitle>
    <Card>{counts.map(x => <Text key={x.name} style={styles.total}>{x.count} — {x.name}</Text>)}</Card>
  </ScrollView>;
}
const styles = StyleSheet.create({ container: { padding: 18, paddingBottom: 40, backgroundColor: colors.bg }, empty: { flex: 1, alignItems: 'center', justifyContent: 'center' }, progress: { textAlign: 'center', color: colors.muted, marginVertical: 10 }, mealCard: { minHeight: 270, justifyContent: 'center', padding: 24 }, category: { color: colors.primary, fontWeight: '900', letterSpacing: 1 }, mealName: { fontSize: 30, fontWeight: '900', marginVertical: 10 }, description: { color: colors.muted, fontSize: 16, lineHeight: 23 }, votes: { marginTop: 18, fontWeight: '800', color: colors.secondary }, row: { flexDirection: 'row', gap: 10 }, flex: { flex: 1 }, winner: { marginTop: 15, backgroundColor: '#ECFDF5' }, total: { paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border } });
