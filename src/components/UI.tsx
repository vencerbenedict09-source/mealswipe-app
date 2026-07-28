import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';

export const colors = { primary: '#E85D3F', secondary: '#2D6A4F', gold: '#F4A261', muted: '#6B7280', border: '#E5E7EB', bg: '#F8FAFC' };

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled = false }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; disabled?: boolean }) {
  const backgroundColor = kind === 'primary' ? colors.primary : kind === 'secondary' ? colors.secondary : kind === 'danger' ? '#B91C1C' : 'transparent';
  const color = kind === 'ghost' ? colors.primary : '#fff';
  return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.button, { backgroundColor, opacity: disabled ? .45 : pressed ? .75 : 1 }]}><Text style={[styles.buttonText, { color }]}>{title}</Text></Pressable>;
}

export function Field(props: React.ComponentProps<typeof TextInput>) {
  return <TextInput placeholderTextColor="#9CA3AF" {...props} style={[styles.field, props.style]} />;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  button: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginVertical: 5 },
  buttonText: { fontWeight: '800', fontSize: 16 },
  field: { minHeight: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, color: '#111827', backgroundColor: '#fff', marginVertical: 5 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#111827', marginVertical: 10 }
});
