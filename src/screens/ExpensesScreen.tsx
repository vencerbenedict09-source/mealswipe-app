import React, { useMemo, useState } from 'react';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useApp } from '../context/AppContext';
import { Button, Card, Field, SectionTitle, colors } from '../components/UI';
import { ReceiptDraft } from '../types';
import { isoDate, startOfWeek } from '../utils/date';
import { recognizeReceipt } from '../services/receiptRecognition';

const money = (value: number) => `$${Number.isFinite(value) ? value.toFixed(2) : '0.00'}`;

export function ExpensesScreen() {
  const { expenses, addExpense, removeExpense, saveReceiptTransaction } = useApp();
  const [store, setStore] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(isoDate());
  const [note, setNote] = useState('');
  const [receiptUri, setReceiptUri] = useState<string>();
  const [draft, setDraft] = useState<ReceiptDraft>();
  const [processing, setProcessing] = useState(false);

  const totals = useMemo(() => {
    const now = new Date();
    const week = startOfWeek(now);
    return {
      week: expenses.filter(e => new Date(`${e.date}T12:00:00`) >= week).reduce((a, b) => a + b.amount, 0),
      month: expenses.filter(e => e.date.slice(0, 7) === isoDate().slice(0, 7)).reduce((a, b) => a + b.amount, 0),
      year: expenses.filter(e => e.date.slice(0, 4) === isoDate().slice(0, 4)).reduce((a, b) => a + b.amount, 0)
    };
  }, [expenses]);

  const chooseReceipt = async (camera: boolean) => {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert('Permission needed', camera ? 'Camera access is required to photograph receipts.' : 'Photo access is required to select a receipt.');

    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]?.uri) return;

    const uri = result.assets[0].uri;
    setReceiptUri(uri);
    setProcessing(true);
    try {
      setDraft(await recognizeReceipt(uri));
    } catch {
      Alert.alert('Could not process receipt', 'Please try a clearer photo.');
    } finally {
      setProcessing(false);
    }
  };

  const saveManual = () => {
    const value = Number(amount);
    if (!store.trim() || !value) return Alert.alert('Store and amount are required');
    addExpense({ store: store.trim(), amount: value, date, note: note.trim() || undefined, receiptUri });
    setStore(''); setAmount(''); setNote(''); setReceiptUri(undefined);
  };

  const updateDraft = (patch: Partial<ReceiptDraft>) => setDraft(current => current ? { ...current, ...patch } : current);
  const updateItem = (id: string, patch: Partial<ReceiptDraft['items'][number]>) => setDraft(current => current ? ({ ...current, items: current.items.map(item => item.id === id ? { ...item, ...patch } : item) }) : current);

  const confirmReceipt = () => {
    if (!draft || !receiptUri) return;
    if (!draft.store.trim() || draft.total <= 0) return Alert.alert('Check receipt', 'Store and total are required.');
    saveReceiptTransaction(draft, receiptUri);
    setDraft(undefined);
    setReceiptUri(undefined);
    Alert.alert('Receipt saved', `${money(draft.total)} was added to expenses and selected grocery items were added to the pantry.`);
  };

  return <>
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.largeTitle}>Expenses</Text>
      <Text style={styles.subtitle}>Scan once. Update spending and pantry together.</Text>

      <View style={styles.row}>{Object.entries(totals).map(([key, value]) => <Card key={key} style={styles.totalCard}><Text style={styles.total}>{money(value)}</Text><Text style={styles.period}>{key}</Text></Card>)}</View>

      <Card style={styles.scanCard}>
        <Text style={styles.scanIcon}>🧾</Text>
        <Text style={styles.scanTitle}>Smart Receipt Scanner</Text>
        <Text style={styles.scanCopy}>Photograph a grocery receipt, review the detected items, then update your pantry and expenses in one step.</Text>
        <Button title={processing ? 'Reading receipt…' : 'Photograph receipt'} onPress={() => chooseReceipt(true)} disabled={processing}/>
        <Button title="Choose from photos" kind="secondary" onPress={() => chooseReceipt(false)} disabled={processing}/>
        <Text style={styles.demoNote}>Current build uses a local demo recognizer so the complete workflow can be tested safely. The secure live AI connection is the next backend step.</Text>
      </Card>

      <SectionTitle>Manual entry</SectionTitle>
      <Card><Field placeholder="Store" value={store} onChangeText={setStore}/><Field placeholder="Amount" keyboardType="decimal-pad" value={amount} onChangeText={setAmount}/><Field placeholder="Date YYYY-MM-DD" value={date} onChangeText={setDate}/><Field placeholder="Optional note" value={note} onChangeText={setNote} multiline/><Button title="Save expense" onPress={saveManual}/></Card>

      <SectionTitle>History</SectionTitle>
      {expenses.length === 0 && <Card><Text style={styles.empty}>No grocery expenses yet.</Text></Card>}
      {expenses.map(e => <Card key={e.id}><View style={styles.historyHeader}><View><Text style={styles.store}>{e.store}</Text><Text style={styles.meta}>{e.date}{e.items ? ` • ${e.items.length} items` : ''}</Text></View><Text style={styles.money}>{money(e.amount)}</Text></View>{e.receiptUri && <Image source={{uri:e.receiptUri}} style={styles.thumb}/>}<Button title="Delete" kind="danger" onPress={() => removeExpense(e.id)}/></Card>)}
    </ScrollView>

    <Modal visible={!!draft} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDraft(undefined)}>
      {draft && <ScrollView contentContainerStyle={styles.review} keyboardShouldPersistTaps="handled">
        <View style={styles.reviewTop}><View><Text style={styles.largeTitle}>Review receipt</Text><Text style={styles.subtitle}>{Math.round(draft.confidence * 100)}% recognition confidence</Text></View><Pressable onPress={() => setDraft(undefined)}><Text style={styles.close}>Close</Text></Pressable></View>
        {receiptUri && <Image source={{ uri: receiptUri }} style={styles.receiptPreview}/>} 
        <Card>
          <Field placeholder="Store" value={draft.store} onChangeText={value => updateDraft({ store: value })}/>
          <Field placeholder="Date YYYY-MM-DD" value={draft.date} onChangeText={value => updateDraft({ date: value })}/>
          <View style={styles.numberRow}><View style={styles.numberField}><Field placeholder="Subtotal" keyboardType="decimal-pad" value={String(draft.subtotal)} onChangeText={value => updateDraft({ subtotal: Number(value) || 0 })}/></View><View style={styles.numberField}><Field placeholder="Tax" keyboardType="decimal-pad" value={String(draft.tax)} onChangeText={value => updateDraft({ tax: Number(value) || 0 })}/></View></View>
          <Field placeholder="Total" keyboardType="decimal-pad" value={String(draft.total)} onChangeText={value => updateDraft({ total: Number(value) || 0 })}/>
        </Card>

        <SectionTitle>Detected items</SectionTitle>
        {draft.items.map(item => <Card key={item.id}>
          <Text style={styles.raw}>Receipt text: {item.rawName}</Text>
          <Field placeholder="Item name" value={item.name} onChangeText={value => updateItem(item.id, { name: value })}/>
          <Field placeholder="Category" value={item.category} onChangeText={value => updateItem(item.id, { category: value })}/>
          <View style={styles.numberRow}><View style={styles.numberField}><Field placeholder="Quantity" keyboardType="decimal-pad" value={String(item.quantity)} onChangeText={value => updateItem(item.id, { quantity: Number(value) || 0 })}/></View><View style={styles.numberField}><Field placeholder="Unit" value={item.unit} onChangeText={value => updateItem(item.id, { unit: value })}/></View><View style={styles.numberField}><Field placeholder="Price" keyboardType="decimal-pad" value={String(item.price)} onChangeText={value => updateItem(item.id, { price: Number(value) || 0 })}/></View></View>
          <View style={styles.switchRow}><View style={{flex:1}}><Text style={styles.switchTitle}>Add to pantry</Text><Text style={styles.meta}>Turn off for household supplies or items you do not track.</Text></View><Switch value={item.addToPantry} onValueChange={value => updateItem(item.id, { addToPantry: value })}/></View>
        </Card>)}
        <Button title={`Confirm and save ${money(draft.total)}`} onPress={confirmReceipt}/>
        <Button title="Cancel" kind="secondary" onPress={() => setDraft(undefined)}/>
      </ScrollView>}
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  container: { padding: 18, paddingBottom: 42, backgroundColor: colors.bg }, largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', color: '#111827', letterSpacing: -0.8 }, subtitle: { fontSize: 16, color: colors.muted, marginTop: 2, marginBottom: 20 }, row: { flexDirection: 'row', gap: 7 }, totalCard: { flex: 1, padding: 10 }, total: { fontSize: 16, fontWeight: '900', color: colors.secondary }, period: { textTransform: 'capitalize', color: colors.muted }, scanCard: { marginTop: 14, paddingVertical: 22 }, scanIcon: { fontSize: 40, marginBottom: 8 }, scanTitle: { fontSize: 23, fontWeight: '800', color: '#111827' }, scanCopy: { color: colors.muted, fontSize: 15, lineHeight: 22, marginVertical: 10 }, demoNote: { color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 8 }, empty: { color: colors.muted }, historyHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 }, store: { fontSize: 19, fontWeight: '800' }, money: { fontSize: 23, fontWeight: '900', color: colors.primary }, meta: { color: colors.muted, marginTop: 3 }, thumb: { height: 120, borderRadius: 14, marginTop: 12 }, review: { padding: 18, paddingBottom: 50, backgroundColor: colors.bg }, reviewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }, close: { color: colors.primary, fontSize: 16, fontWeight: '700', padding: 8 }, receiptPreview: { width: '100%', height: 210, borderRadius: 18, marginBottom: 12, backgroundColor: '#E5E7EB' }, numberRow: { flexDirection: 'row', gap: 8 }, numberField: { flex: 1 }, raw: { fontSize: 12, color: colors.muted, marginBottom: 8, textTransform: 'uppercase' }, switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 }, switchTitle: { fontSize: 16, fontWeight: '700' }
});
