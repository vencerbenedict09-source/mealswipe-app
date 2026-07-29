import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Button,
  Card,
  Field,
  SectionTitle,
  colors,
} from '../components/UI';
import { supabase } from '../lib/supabase';

type CloudPantryItem = {
  id: string;
  household_id: string;
  created_by: string;
  name: string;
  normalized_name: string | null;
  category: string | null;
  quantity: number;
  unit: string;
  low_at: number;
  expires_on: string | null;
  source: 'manual' | 'receipt' | 'ai';
  created_at: string;
  updated_at: string;
};

export function PantryScreen() {
  const [pantry, setPantry] = useState<CloudPantryItem[]>([]);
  const [householdId, setHouseholdId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('pcs');
  const [lowAt, setLowAt] = useState('1');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadPantry = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          Alert.alert(
            'Account unavailable',
            userError?.message ?? 'Please sign in again.',
          );
          return;
        }

        setUserId(user.id);

        const { data: membership, error: membershipError } =
          await supabase
            .from('household_members')
            .select('household_id')
            .eq('user_id', user.id)
            .maybeSingle();

        if (membershipError) {
          Alert.alert(
            'Unable to load family',
            membershipError.message,
          );
          return;
        }

        if (!membership?.household_id) {
          Alert.alert(
            'No family found',
            'Create or join a MealSwipe family first.',
          );
          return;
        }

        setHouseholdId(membership.household_id);

        const { data, error } = await supabase
          .from('pantry_items')
          .select('*')
          .eq('household_id', membership.household_id)
          .order('name', { ascending: true });

        if (error) {
          Alert.alert('Unable to load pantry', error.message);
          return;
        }

        setPantry((data ?? []) as CloudPantryItem[]);
      } catch {
        Alert.alert(
          'Connection problem',
          'MealSwipe could not load the shared pantry.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPantry();
  }, [loadPantry]);

  useEffect(() => {
    if (!householdId) {
      return;
    }

    const channel = supabase
      .channel(`pantry-${householdId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pantry_items',
          filter: `household_id=eq.${householdId}`,
        },
        () => {
          void loadPantry();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [householdId, loadPantry]);

  async function addPantryItem() {
    const cleanName = name.trim();
    const cleanUnit = unit.trim() || 'pcs';
    const parsedQuantity = Number(quantity);
    const parsedLowAt = Number(lowAt);

    if (!cleanName) {
      Alert.alert('Name required', 'Enter the pantry item name.');
      return;
    }

    if (
      !Number.isFinite(parsedQuantity) ||
      parsedQuantity < 0
    ) {
      Alert.alert(
        'Invalid quantity',
        'Quantity must be zero or greater.',
      );
      return;
    }

    if (!Number.isFinite(parsedLowAt) || parsedLowAt < 0) {
      Alert.alert(
        'Invalid low-stock level',
        'The low-stock amount must be zero or greater.',
      );
      return;
    }

    if (!householdId || !userId) {
      Alert.alert(
        'Family unavailable',
        'MealSwipe could not identify your family. Refresh and try again.',
      );
      return;
    }

    try {
      setSaving(true);

      const normalizedName = cleanName.toLowerCase();

      const existingItem = pantry.find(
        (item) =>
          (item.normalized_name ?? item.name.toLowerCase()) ===
            normalizedName &&
          item.unit.toLowerCase() === cleanUnit.toLowerCase(),
      );

      if (existingItem) {
        const { error } = await supabase
          .from('pantry_items')
          .update({
            quantity:
              Number(existingItem.quantity) + parsedQuantity,
            low_at: parsedLowAt,
          })
          .eq('id', existingItem.id);

        if (error) {
          Alert.alert('Unable to update item', error.message);
          return;
        }
      } else {
        const { error } = await supabase
          .from('pantry_items')
          .insert({
            household_id: householdId,
            created_by: userId,
            name: cleanName,
            normalized_name: normalizedName,
            quantity: parsedQuantity,
            unit: cleanUnit,
            low_at: parsedLowAt,
            source: 'manual',
          });

        if (error) {
          Alert.alert('Unable to add item', error.message);
          return;
        }
      }

      setName('');
      setQuantity('1');
      setUnit('pcs');
      setLowAt('1');

      await loadPantry();
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not update the pantry.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeQuantity(
    item: CloudPantryItem,
    amount: number,
  ) {
    const nextQuantity = Math.max(
      0,
      Number(item.quantity) + amount,
    );

    const { error } = await supabase
      .from('pantry_items')
      .update({ quantity: nextQuantity })
      .eq('id', item.id);

    if (error) {
      Alert.alert('Unable to update quantity', error.message);
      return;
    }

    setPantry((currentPantry) =>
      currentPantry.map((currentItem) =>
        currentItem.id === item.id
          ? { ...currentItem, quantity: nextQuantity }
          : currentItem,
      ),
    );
  }

  async function deleteItem(item: CloudPantryItem) {
    const { error } = await supabase
      .from('pantry_items')
      .delete()
      .eq('id', item.id);

    if (error) {
      Alert.alert('Unable to delete item', error.message);
      return;
    }

    setPantry((currentPantry) =>
      currentPantry.filter(
        (currentItem) => currentItem.id !== item.id,
      ),
    );
  }

  function confirmDelete(item: CloudPantryItem) {
    Alert.alert(
      `Delete ${item.name}?`,
      'This removes the item from the shared family pantry.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteItem(item);
          },
        },
      ],
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void loadPantry(true);
          }}
        />
      }
    >
      <SectionTitle>Shared family pantry</SectionTitle>

      <Card>
        <Text style={styles.helperText}>
          Items added here are shared with everyone in your
          MealSwipe family.
        </Text>

        <Field
          placeholder="Item name"
          value={name}
          onChangeText={setName}
          editable={!saving}
        />

        <View style={styles.row}>
          <Field
            style={styles.flex}
            placeholder="Quantity"
            keyboardType="decimal-pad"
            value={quantity}
            onChangeText={setQuantity}
            editable={!saving}
          />

          <Field
            style={styles.flex}
            placeholder="Unit"
            value={unit}
            onChangeText={setUnit}
            editable={!saving}
          />
        </View>

        <Field
          placeholder="Low-stock alert at"
          keyboardType="decimal-pad"
          value={lowAt}
          onChangeText={setLowAt}
          editable={!saving}
        />

        <Button
          title={saving ? 'Saving…' : 'Add to Pantry'}
          onPress={addPantryItem}
          disabled={saving}
        />
      </Card>

      <SectionTitle>Your pantry</SectionTitle>

      {loading ? (
        <Card>
          <ActivityIndicator
            size="large"
            color={colors.primary}
          />
          <Text style={styles.loadingText}>
            Loading shared pantry…
          </Text>
        </Card>
      ) : null}

      {!loading && pantry.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            Your pantry is empty
          </Text>
          <Text style={styles.helperText}>
            Add your first item above or scan a grocery receipt
            later.
          </Text>
        </Card>
      ) : null}

      {!loading
        ? pantry.map((item) => {
            const quantityValue = Number(item.quantity);
            const lowAtValue = Number(item.low_at);
            const isLow = quantityValue <= lowAtValue;

            return (
              <Card
                key={item.id}
                style={isLow ? styles.low : undefined}
              >
                <View style={styles.itemHeading}>
                  <View style={styles.flex}>
                    <Text style={styles.name}>
                      {item.name}
                    </Text>

                    <Text style={styles.qty}>
                      {quantityValue} {item.unit}
                      {isLow ? ' • LOW STOCK' : ''}
                    </Text>
                  </View>

                  <Text style={styles.source}>
                    {item.source === 'receipt'
                      ? 'Receipt'
                      : item.source === 'ai'
                        ? 'AI'
                        : 'Manual'}
                  </Text>
                </View>

                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button
                      title="−"
                      kind="ghost"
                      onPress={() => {
                        void changeQuantity(item, -1);
                      }}
                    />
                  </View>

                  <View style={styles.flex}>
                    <Button
                      title="+"
                      kind="secondary"
                      onPress={() => {
                        void changeQuantity(item, 1);
                      }}
                    />
                  </View>

                  <View style={styles.flex}>
                    <Button
                      title="Delete"
                      kind="danger"
                      onPress={() => confirmDelete(item)}
                    />
                  </View>
                </View>
              </Card>
            );
          })
        : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 40,
    backgroundColor: colors.bg,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  flex: {
    flex: 1,
  },
  helperText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  loadingText: {
    color: colors.muted,
    textAlign: 'center',
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 6,
  },
  itemHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  name: {
    fontSize: 20,
    fontWeight: '900',
  },
  qty: {
    color: colors.muted,
    marginTop: 6,
    marginBottom: 10,
  },
  source: {
    color: colors.primary,
    backgroundColor: '#FFF0EB',
    borderRadius: 999,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontSize: 11,
    fontWeight: '800',
  },
  low: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
});