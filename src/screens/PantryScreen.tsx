import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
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
import {
  PantryData,
  PantryIngredient,
  PantryItem,
  PantryUnit,
  addPantryItem,
  changePantryQuantity,
  deletePantryItem,
  loadPantryData,
  updatePantryItem,
} from '../services/pantryService';

function formatQuantity(quantity: number) {
  if (Number.isInteger(quantity)) {
    return quantity.toString();
  }

  return quantity
    .toFixed(2)
    .replace(/\.?0+$/, '');
}

function normalizeDateInput(value: string) {
  return value.trim() || null;
}

export function PantryScreen() {
  const [pantryData, setPantryData] =
    useState<PantryData | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);

  const [showAddEditor, setShowAddEditor] =
    useState(false);

  const [searchText, setSearchText] =
    useState('');

  const [
    selectedIngredient,
    setSelectedIngredient,
  ] = useState<PantryIngredient | null>(null);

  const [selectedUnit, setSelectedUnit] =
    useState<PantryUnit | null>(null);

  const [quantityText, setQuantityText] =
    useState('1');

  const [lowAtText, setLowAtText] =
    useState('1');

  const [expiresOnText, setExpiresOnText] =
    useState('');

  const [saving, setSaving] = useState(false);

  const [editingItem, setEditingItem] =
    useState<PantryItem | null>(null);

  const [editQuantityText, setEditQuantityText] =
    useState('');

  const [editLowAtText, setEditLowAtText] =
    useState('');

  const [editExpiresOnText, setEditExpiresOnText] =
    useState('');

  const [editUnit, setEditUnit] =
    useState<PantryUnit | null>(null);

  const [updatingItemId, setUpdatingItemId] =
    useState<string | null>(null);

  const loadPantry = useCallback(
    async (showRefreshIndicator = false) => {
      if (showRefreshIndicator) {
        setRefreshing(true);
      }

      try {
        const data = await loadPantryData();

        setPantryData(data);
      } catch (error) {
        Alert.alert(
          'Unable to load pantry',
          error instanceof Error
            ? error.message
            : 'MealSwipe could not load your pantry.',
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
    if (!pantryData?.householdId) {
      return;
    }

    const channel = supabase
      .channel(
        `pantry-screen-${pantryData.householdId}`,
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pantry_items',
          filter: `household_id=eq.${pantryData.householdId}`,
        },
        () => {
          void loadPantry();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [pantryData?.householdId, loadPantry]);

  const filteredIngredients = useMemo(() => {
    if (!pantryData) {
      return [];
    }

    const searchValue = searchText
      .trim()
      .toLowerCase();

    if (!searchValue) {
      return pantryData.ingredients.slice(0, 12);
    }

    return pantryData.ingredients
      .filter((ingredient) => {
        return (
          ingredient.name
            .toLowerCase()
            .includes(searchValue) ||
          ingredient.normalizedName.includes(
            searchValue,
          )
        );
      })
      .slice(0, 12);
  }, [pantryData, searchText]);

  const lowStockItems = useMemo(() => {
    if (!pantryData) {
      return [];
    }

    return pantryData.items.filter(
      (item) => item.quantity <= item.lowAt,
    );
  }, [pantryData]);

  const sortedItems = useMemo(() => {
    if (!pantryData) {
      return [];
    }

    return [...pantryData.items].sort(
      (firstItem, secondItem) => {
        const firstLow =
          firstItem.quantity <= firstItem.lowAt;

        const secondLow =
          secondItem.quantity <= secondItem.lowAt;

        if (firstLow !== secondLow) {
          return firstLow ? -1 : 1;
        }

        return firstItem.name.localeCompare(
          secondItem.name,
        );
      },
    );
  }, [pantryData]);

  function resetAddEditor() {
    setSearchText('');
    setSelectedIngredient(null);
    setSelectedUnit(null);
    setQuantityText('1');
    setLowAtText('1');
    setExpiresOnText('');
  }

  function closeAddEditor() {
    resetAddEditor();
    setShowAddEditor(false);
  }

  function selectIngredient(
    ingredient: PantryIngredient,
  ) {
    if (!pantryData) {
      return;
    }

    setSelectedIngredient(ingredient);
    setSearchText(ingredient.name);

    const defaultUnit =
      pantryData.units.find(
        (unit) =>
          unit.id === ingredient.defaultUnitId,
      ) ?? null;

    setSelectedUnit(defaultUnit);
  }

  async function saveNewItem() {
    if (
      !pantryData ||
      !selectedIngredient ||
      !selectedUnit
    ) {
      Alert.alert(
        'Missing information',
        'Select an ingredient and a unit.',
      );
      return;
    }

    const quantity = Number(quantityText);
    const lowAt = Number(lowAtText);

    if (
      !Number.isFinite(quantity) ||
      quantity < 0
    ) {
      Alert.alert(
        'Invalid quantity',
        'Quantity must be zero or greater.',
      );
      return;
    }

    if (
      !Number.isFinite(lowAt) ||
      lowAt < 0
    ) {
      Alert.alert(
        'Invalid low-stock level',
        'Low-stock level must be zero or greater.',
      );
      return;
    }

    try {
      setSaving(true);

      await addPantryItem({
        householdId: pantryData.householdId,
        userId: pantryData.userId,
        ingredient: selectedIngredient,
        unit: selectedUnit,
        quantity,
        lowAt,
        expiresOn:
          normalizeDateInput(expiresOnText),
      });

      closeAddEditor();
      await loadPantry();
    } catch (error) {
      Alert.alert(
        'Unable to add pantry item',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not add this item.',
      );
    } finally {
      setSaving(false);
    }
  }

  function beginEditItem(item: PantryItem) {
    if (!pantryData) {
      return;
    }

    setEditingItem(item);
    setEditQuantityText(
      formatQuantity(item.quantity),
    );
    setEditLowAtText(
      formatQuantity(item.lowAt),
    );
    setEditExpiresOnText(
      item.expiresOn ?? '',
    );

    const currentUnit =
      pantryData.units.find(
        (unit) => unit.id === item.unitId,
      ) ??
      pantryData.units.find(
        (unit) => unit.code === item.unit,
      ) ??
      null;

    setEditUnit(currentUnit);
  }

  function cancelEditing() {
    setEditingItem(null);
    setEditQuantityText('');
    setEditLowAtText('');
    setEditExpiresOnText('');
    setEditUnit(null);
  }

  async function saveEditedItem() {
    if (!editingItem || !editUnit) {
      Alert.alert(
        'Unit required',
        'Choose a unit before saving.',
      );
      return;
    }

    const quantity = Number(editQuantityText);
    const lowAt = Number(editLowAtText);

    if (
      !Number.isFinite(quantity) ||
      quantity < 0
    ) {
      Alert.alert(
        'Invalid quantity',
        'Quantity must be zero or greater.',
      );
      return;
    }

    if (
      !Number.isFinite(lowAt) ||
      lowAt < 0
    ) {
      Alert.alert(
        'Invalid low-stock level',
        'Low-stock level must be zero or greater.',
      );
      return;
    }

    try {
      setUpdatingItemId(editingItem.id);

      await updatePantryItem({
        itemId: editingItem.id,
        quantity,
        lowAt,
        unit: editUnit,
        expiresOn:
          normalizeDateInput(
            editExpiresOnText,
          ),
      });

      cancelEditing();
      await loadPantry();
    } catch (error) {
      Alert.alert(
        'Unable to update pantry item',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not update this item.',
      );
    } finally {
      setUpdatingItemId(null);
    }
  }

  async function adjustQuantity(
    item: PantryItem,
    difference: number,
  ) {
    try {
      setUpdatingItemId(item.id);

      await changePantryQuantity(
        item.id,
        item.quantity + difference,
      );

      await loadPantry();
    } catch (error) {
      Alert.alert(
        'Unable to update quantity',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not update this quantity.',
      );
    } finally {
      setUpdatingItemId(null);
    }
  }

  function confirmDeleteItem(item: PantryItem) {
    Alert.alert(
      `Delete ${item.name}?`,
      'This item will be removed from the shared pantry.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void removeItem(item);
          },
        },
      ],
    );
  }

  async function removeItem(item: PantryItem) {
    try {
      setUpdatingItemId(item.id);

      await deletePantryItem(item.id);

      if (editingItem?.id === item.id) {
        cancelEditing();
      }

      await loadPantry();
    } catch (error) {
      Alert.alert(
        'Unable to delete pantry item',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not delete this item.',
      );
    } finally {
      setUpdatingItemId(null);
    }
  }

  if (loading) {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={styles.loadingText}>
          Loading shared pantry…
        </Text>
      </View>
    );
  }

  if (!pantryData) {
    return (
      <View style={styles.centeredContainer}>
        <Text style={styles.errorTitle}>
          Pantry unavailable
        </Text>

        <Text style={styles.errorText}>
          Return to this tab to try loading the
          pantry again.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void loadPantry(true);
          }}
        />
      }
    >
      <Text style={styles.title}>
        Pantry
      </Text>

      <Text style={styles.subtitle}>
        Shared inventory for your household.
      </Text>

      <View style={styles.summaryGrid}>
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryNumber}>
            {pantryData.items.length}
          </Text>

          <Text style={styles.summaryLabel}>
            Pantry items
          </Text>
        </Card>

        <Card style={styles.summaryCard}>
          <Text
            style={[
              styles.summaryNumber,
              lowStockItems.length > 0
                ? styles.lowStockNumber
                : undefined,
            ]}
          >
            {lowStockItems.length}
          </Text>

          <Text style={styles.summaryLabel}>
            Low-stock items
          </Text>
        </Card>
      </View>

      <Button
        title={
          showAddEditor
            ? 'Close item editor'
            : 'Add pantry item'
        }
        kind={
          showAddEditor
            ? 'secondary'
            : undefined
        }
        onPress={() => {
          if (showAddEditor) {
            closeAddEditor();
          } else {
            setShowAddEditor(true);
          }
        }}
      />

      {showAddEditor ? (
        <Card>
          <Text style={styles.editorTitle}>
            Add pantry item
          </Text>

          <Text style={styles.editorHelp}>
            Search the ingredient catalog, then
            choose quantity and unit.
          </Text>

          <Field
            placeholder="Search ingredients"
            value={searchText}
            onChangeText={(text) => {
              setSearchText(text);

              if (
                selectedIngredient &&
                text !== selectedIngredient.name
              ) {
                setSelectedIngredient(null);
                setSelectedUnit(null);
              }
            }}
            editable={!saving}
          />

          {!selectedIngredient ? (
            <View style={styles.searchResults}>
              {filteredIngredients.length === 0 ? (
                <Text style={styles.noResultsText}>
                  No matching ingredients found.
                </Text>
              ) : (
                filteredIngredients.map(
                  (ingredient) => (
                    <Pressable
                      key={ingredient.id}
                      style={({ pressed }) => [
                        styles.searchResult,
                        pressed
                          ? styles.pressed
                          : undefined,
                      ]}
                      onPress={() =>
                        selectIngredient(
                          ingredient,
                        )
                      }
                      disabled={saving}
                    >
                      <Text
                        style={
                          styles.searchResultName
                        }
                      >
                        {ingredient.name}
                      </Text>

                      <Text
                        style={
                          styles.searchResultAction
                        }
                      >
                        Select
                      </Text>
                    </Pressable>
                  ),
                )
              )}
            </View>
          ) : (
            <View style={styles.selectedBox}>
              <View style={styles.flex}>
                <Text style={styles.selectedLabel}>
                  Selected ingredient
                </Text>

                <Text style={styles.selectedName}>
                  {selectedIngredient.name}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  setSelectedIngredient(null);
                  setSelectedUnit(null);
                  setSearchText('');
                }}
                disabled={saving}
              >
                <Text style={styles.changeText}>
                  Change
                </Text>
              </Pressable>
            </View>
          )}

          {selectedIngredient ? (
            <>
              <Text style={styles.fieldLabel}>
                Quantity
              </Text>

              <Field
                placeholder="Quantity"
                keyboardType="decimal-pad"
                value={quantityText}
                onChangeText={setQuantityText}
                editable={!saving}
              />

              <Text style={styles.fieldLabel}>
                Unit
              </Text>

              <View style={styles.unitGrid}>
                {pantryData.units.map((unit) => {
                  const selected =
                    selectedUnit?.id === unit.id;

                  return (
                    <Pressable
                      key={unit.id}
                      style={[
                        styles.unitButton,
                        selected
                          ? styles.unitButtonSelected
                          : undefined,
                      ]}
                      onPress={() =>
                        setSelectedUnit(unit)
                      }
                      disabled={saving}
                    >
                      <Text
                        style={[
                          styles.unitCode,
                          selected
                            ? styles.unitCodeSelected
                            : undefined,
                        ]}
                      >
                        {unit.code}
                      </Text>

                      <Text
                        style={[
                          styles.unitName,
                          selected
                            ? styles.unitNameSelected
                            : undefined,
                        ]}
                      >
                        {unit.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>
                Low-stock warning
              </Text>

              <Field
                placeholder="Example: 1"
                keyboardType="decimal-pad"
                value={lowAtText}
                onChangeText={setLowAtText}
                editable={!saving}
              />

              <Text style={styles.fieldLabel}>
                Expiration date
              </Text>

              <Field
                placeholder="YYYY-MM-DD (optional)"
                value={expiresOnText}
                onChangeText={setExpiresOnText}
                editable={!saving}
              />

              <Button
                title={
                  saving
                    ? 'Saving item…'
                    : 'Save pantry item'
                }
                onPress={saveNewItem}
                disabled={saving}
              />
            </>
          ) : null}
        </Card>
      ) : null}

      <SectionTitle>
        Your pantry
      </SectionTitle>

      {sortedItems.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            Your pantry is empty
          </Text>

          <Text style={styles.emptyText}>
            Add ingredients manually or scan a
            grocery receipt later.
          </Text>
        </Card>
      ) : (
        sortedItems.map((item) => {
          const isLow =
            item.quantity <= item.lowAt;

          const isEditing =
            editingItem?.id === item.id;

          const isUpdating =
            updatingItemId === item.id;

          return (
            <Card
              key={item.id}
              style={
                isLow
                  ? styles.lowStockCard
                  : undefined
              }
            >
              <View style={styles.itemHeading}>
                <View style={styles.flex}>
                  <Text style={styles.itemName}>
                    {item.name}
                  </Text>

                  <Text style={styles.itemQuantity}>
                    {formatQuantity(
                      item.quantity,
                    )}{' '}
                    {item.unit}
                  </Text>
                </View>

                <View
                  style={[
                    styles.stockBadge,
                    isLow
                      ? styles.lowBadge
                      : styles.stockedBadge,
                  ]}
                >
                  <Text
                    style={[
                      styles.stockBadgeText,
                      isLow
                        ? styles.lowBadgeText
                        : styles.stockedBadgeText,
                    ]}
                  >
                    {isLow ? 'LOW' : 'IN STOCK'}
                  </Text>
                </View>
              </View>

              <View style={styles.itemMeta}>
                <Text style={styles.itemMetaText}>
                  Low warning:{' '}
                  {formatQuantity(item.lowAt)}{' '}
                  {item.unit}
                </Text>

                {item.expiresOn ? (
                  <Text style={styles.itemMetaText}>
                    Expires: {item.expiresOn}
                  </Text>
                ) : null}
              </View>

              <View style={styles.quantityActions}>
                <Pressable
                  style={[
                    styles.quantityButton,
                    isUpdating
                      ? styles.disabledButton
                      : undefined,
                  ]}
                  onPress={() => {
                    void adjustQuantity(item, -1);
                  }}
                  disabled={isUpdating}
                >
                  <Text
                    style={styles.quantityButtonText}
                  >
                    −
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.quantityButton,
                    isUpdating
                      ? styles.disabledButton
                      : undefined,
                  ]}
                  onPress={() => {
                    void adjustQuantity(item, 1);
                  }}
                  disabled={isUpdating}
                >
                  <Text
                    style={styles.quantityButtonText}
                  >
                    +
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.editButton}
                  onPress={() => {
                    if (isEditing) {
                      cancelEditing();
                    } else {
                      beginEditItem(item);
                    }
                  }}
                  disabled={isUpdating}
                >
                  <Text style={styles.editButtonText}>
                    {isEditing
                      ? 'Cancel'
                      : 'Edit'}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.deleteButton}
                  onPress={() =>
                    confirmDeleteItem(item)
                  }
                  disabled={isUpdating}
                >
                  <Text
                    style={styles.deleteButtonText}
                  >
                    Delete
                  </Text>
                </Pressable>
              </View>

              {isEditing ? (
                <View style={styles.editPanel}>
                  <Text style={styles.editorTitle}>
                    Edit {item.name}
                  </Text>

                  <Text style={styles.fieldLabel}>
                    Quantity
                  </Text>

                  <Field
                    keyboardType="decimal-pad"
                    value={editQuantityText}
                    onChangeText={
                      setEditQuantityText
                    }
                    editable={!isUpdating}
                  />

                  <Text style={styles.fieldLabel}>
                    Unit
                  </Text>

                  <View style={styles.unitGrid}>
                    {pantryData.units.map(
                      (unit) => {
                        const selected =
                          editUnit?.id === unit.id;

                        return (
                          <Pressable
                            key={unit.id}
                            style={[
                              styles.unitButton,
                              selected
                                ? styles.unitButtonSelected
                                : undefined,
                            ]}
                            onPress={() =>
                              setEditUnit(unit)
                            }
                            disabled={isUpdating}
                          >
                            <Text
                              style={[
                                styles.unitCode,
                                selected
                                  ? styles.unitCodeSelected
                                  : undefined,
                              ]}
                            >
                              {unit.code}
                            </Text>

                            <Text
                              style={[
                                styles.unitName,
                                selected
                                  ? styles.unitNameSelected
                                  : undefined,
                              ]}
                            >
                              {unit.name}
                            </Text>
                          </Pressable>
                        );
                      },
                    )}
                  </View>

                  <Text style={styles.fieldLabel}>
                    Low-stock warning
                  </Text>

                  <Field
                    keyboardType="decimal-pad"
                    value={editLowAtText}
                    onChangeText={setEditLowAtText}
                    editable={!isUpdating}
                  />

                  <Text style={styles.fieldLabel}>
                    Expiration date
                  </Text>

                  <Field
                    placeholder="YYYY-MM-DD"
                    value={editExpiresOnText}
                    onChangeText={
                      setEditExpiresOnText
                    }
                    editable={!isUpdating}
                  />

                  <Button
                    title={
                      isUpdating
                        ? 'Saving changes…'
                        : 'Save changes'
                    }
                    onPress={saveEditedItem}
                    disabled={isUpdating}
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.65,
  },
  disabledButton: {
    opacity: 0.45,
  },
  centeredContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: colors.bg,
  },
  loadingText: {
    color: colors.muted,
    fontSize: 15,
    marginTop: 12,
  },
  errorTitle: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '900',
  },
  errorText: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 6,
  },
  container: {
    padding: 18,
    paddingBottom: 60,
    backgroundColor: colors.bg,
  },
  title: {
    color: '#111827',
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '900',
    letterSpacing: -0.8,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 5,
    marginBottom: 16,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
  },
  summaryNumber: {
    color: '#166534',
    fontSize: 28,
    fontWeight: '900',
  },
  lowStockNumber: {
    color: '#B45309',
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  editorTitle: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
  },
  editorHelp: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 14,
  },
  fieldLabel: {
    color: '#374151',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 4,
    marginBottom: 8,
  },
  searchResults: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 14,
  },
  searchResult: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchResultName: {
    flex: 1,
    color: '#111827',
    fontSize: 15,
    fontWeight: '800',
  },
  searchResultAction: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
    marginLeft: 12,
  },
  noResultsText: {
    color: colors.muted,
    fontSize: 14,
    padding: 14,
  },
  selectedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 14,
    backgroundColor: '#FFF7F4',
    padding: 14,
    marginBottom: 16,
  },
  selectedLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  selectedName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 3,
  },
  changeText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
    marginLeft: 12,
  },
  unitGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  unitButton: {
    minWidth: 84,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  unitButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: '#FFF0EB',
  },
  unitCode: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '900',
  },
  unitCodeSelected: {
    color: colors.primary,
  },
  unitName: {
    color: colors.muted,
    fontSize: 10,
    marginTop: 2,
  },
  unitNameSelected: {
    color: colors.primary,
  },
  emptyTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 5,
  },
  lowStockCard: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  itemHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  itemName: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
  },
  itemQuantity: {
    color: '#374151',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  stockBadge: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  lowBadge: {
    backgroundColor: '#FEF3C7',
  },
  stockedBadge: {
    backgroundColor: '#DCFCE7',
  },
  stockBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  lowBadgeText: {
    color: '#92400E',
  },
  stockedBadgeText: {
    color: '#166534',
  },
  itemMeta: {
    gap: 3,
    marginTop: 10,
  },
  itemMetaText: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
  quantityActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  quantityButton: {
    width: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  quantityButtonText: {
    color: '#111827',
    fontSize: 21,
    fontWeight: '900',
  },
  editButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FFF0EB',
    paddingHorizontal: 14,
  },
  editButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '900',
  },
  deleteButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 14,
  },
  deleteButtonText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '900',
  },
  editPanel: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    marginTop: 16,
    paddingTop: 16,
  },
});