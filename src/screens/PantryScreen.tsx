import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { Button, Card, Field, SectionTitle, colors } from '../components/UI';

export function PantryScreen() {
  const { pantry, addPantryItem, updatePantryQuantity, removePantryItem } = useApp();
  const [name, setName] = useState(''); const [quantity, setQuantity] = useState('1'); const [unit, setUnit] = useState('pcs'); const [lowAt, setLowAt] = useState('1');
  const add = () => { if (!name.trim()) return Alert.alert('Name required'); addPantryItem({ name: name.trim(), quantity: Number(quantity) || 0, unit: unit.trim() || 'pcs', lowAt: Number(lowAt) || 0 }); setName(''); setQuantity('1'); };
  return <ScrollView contentContainerStyle={styles.container}>
    <SectionTitle>Add pantry item</SectionTitle><Card><Field placeholder="Item name" value={name} onChangeText={setName}/><View style={styles.row}><Field style={styles.flex} placeholder="Quantity" keyboardType="decimal-pad" value={quantity} onChangeText={setQuantity}/><Field style={styles.flex} placeholder="Unit" value={unit} onChangeText={setUnit}/></View><Field placeholder="Low-stock alert at" keyboardType="decimal-pad" value={lowAt} onChangeText={setLowAt}/><Button title="Add to pantry" onPress={add}/></Card>
    <SectionTitle>Your pantry</SectionTitle>{pantry.length === 0 && <Card><Text>No pantry items yet.</Text></Card>}
    {pantry.map(item => <Card key={item.id} style={item.quantity <= item.lowAt ? styles.low : undefined}><Text style={styles.name}>{item.name}</Text><Text style={styles.qty}>{item.quantity} {item.unit}{item.quantity <= item.lowAt ? ' • LOW' : ''}</Text><View style={styles.row}><View style={styles.flex}><Button title="−" kind="ghost" onPress={() => updatePantryQuantity(item.id, item.quantity - 1)}/></View><View style={styles.flex}><Button title="+" kind="secondary" onPress={() => updatePantryQuantity(item.id, item.quantity + 1)}/></View><View style={styles.flex}><Button title="Delete" kind="danger" onPress={() => removePantryItem(item.id)}/></View></View></Card>)}
  </ScrollView>;
}
const styles = StyleSheet.create({ container: { padding: 18, paddingBottom: 40, backgroundColor: colors.bg }, row: { flexDirection: 'row', gap: 8 }, flex: { flex: 1 }, name: { fontSize: 20, fontWeight: '900' }, qty: { color: colors.muted, marginVertical: 8 }, low: { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' } });
