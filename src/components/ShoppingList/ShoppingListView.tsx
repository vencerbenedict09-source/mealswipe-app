import React, { useMemo } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Card, colors } from '../UI';
import { ShoppingIngredient } from '../../services/shoppingEngine';

type ShoppingListViewProps = {
  items: ShoppingIngredient[];
  purchasedKeys?: string[];
  onTogglePurchased?: (
    item: ShoppingIngredient,
  ) => void;
  showPantryCovered?: boolean;
};

type ShoppingCategoryGroup = {
  category: string;
  items: ShoppingIngredient[];
};

function formatQuantity(value: number) {
  if (Number.isInteger(value)) {
    return String(value);
  }

  return value
    .toFixed(2)
    .replace(/\.?0+$/, '');
}

function createItemKey(
  item: ShoppingIngredient,
) {
  return `${item.ingredientId}_${item.unit}`;
}

function groupItemsByCategory(
  items: ShoppingIngredient[],
): ShoppingCategoryGroup[] {
  const groups = new Map<
    string,
    ShoppingIngredient[]
  >();

  for (const item of items) {
    const category =
      item.category.trim() || 'Other';

    const currentItems =
      groups.get(category) ?? [];

    currentItems.push(item);
    groups.set(category, currentItems);
  }

  return Array.from(groups.entries())
    .map(([category, categoryItems]) => ({
      category,
      items: [...categoryItems].sort(
        (firstItem, secondItem) =>
          firstItem.ingredientName.localeCompare(
            secondItem.ingredientName,
          ),
      ),
    }))
    .sort((firstGroup, secondGroup) =>
      firstGroup.category.localeCompare(
        secondGroup.category,
      ),
    );
}

export function ShoppingListView({
  items,
  purchasedKeys = [],
  onTogglePurchased,
  showPantryCovered = true,
}: ShoppingListViewProps) {
  const purchasedKeySet = useMemo(
    () => new Set(purchasedKeys),
    [purchasedKeys],
  );

  const visibleItems = useMemo(() => {
    if (showPantryCovered) {
      return items;
    }

    return items.filter(
      (item) => !item.pantryEnough,
    );
  }, [items, showPantryCovered]);

  const groupedItems = useMemo(
    () => groupItemsByCategory(visibleItems),
    [visibleItems],
  );

  const itemCountToBuy = useMemo(
    () =>
      items.filter(
        (item) => item.toBuy > 0,
      ).length,
    [items],
  );

  const completedCount = useMemo(
    () =>
      items.filter((item) =>
        purchasedKeySet.has(
          createItemKey(item),
        ),
      ).length,
    [items, purchasedKeySet],
  );

  if (items.length === 0) {
    return (
      <Card>
        <Text style={styles.emptyTitle}>
          No shopping items
        </Text>

        <Text style={styles.emptyText}>
          Add ingredients to the recipes in your
          finalized weekly plan.
        </Text>
      </Card>
    );
  }

  return (
    <View>
      <Card>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryNumber}>
              {itemCountToBuy}
            </Text>

            <Text style={styles.summaryLabel}>
              Items to buy
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <Text style={styles.summaryNumber}>
              {completedCount}
            </Text>

            <Text style={styles.summaryLabel}>
              Purchased
            </Text>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryItem}>
            <Text style={styles.summaryNumber}>
              {
                items.filter(
                  (item) => item.pantryEnough,
                ).length
              }
            </Text>

            <Text style={styles.summaryLabel}>
              Pantry covers
            </Text>
          </View>
        </View>
      </Card>

      <View style={styles.groups}>
        {groupedItems.map((group) => (
          <View key={group.category}>
            <Text style={styles.categoryTitle}>
              {group.category}
            </Text>

            <Card>
              {group.items.map(
                (item, index) => {
                  const itemKey =
                    createItemKey(item);

                  const purchased =
                    purchasedKeySet.has(itemKey);

                  const isLast =
                    index ===
                    group.items.length - 1;

                  return (
                    <View
                      key={itemKey}
                      style={[
                        styles.itemRow,
                        !isLast
                          ? styles.itemBorder
                          : undefined,
                      ]}
                    >
                      <Pressable
                        style={[
                          styles.checkbox,
                          purchased
                            ? styles.checkboxSelected
                            : undefined,
                          item.pantryEnough
                            ? styles.checkboxCovered
                            : undefined,
                        ]}
                        onPress={() => {
                          if (
                            onTogglePurchased &&
                            !item.pantryEnough
                          ) {
                            onTogglePurchased(item);
                          }
                        }}
                        disabled={
                          item.pantryEnough ||
                          !onTogglePurchased
                        }
                      >
                        <Text
                          style={[
                            styles.checkboxText,
                            purchased ||
                            item.pantryEnough
                              ? styles.checkboxTextSelected
                              : undefined,
                          ]}
                        >
                          {purchased ||
                          item.pantryEnough
                            ? '✓'
                            : ''}
                        </Text>
                      </Pressable>

                      <View style={styles.itemContent}>
                        <Text
                          style={[
                            styles.itemName,
                            purchased
                              ? styles.itemNamePurchased
                              : undefined,
                          ]}
                        >
                          {item.ingredientName}
                        </Text>

                        <View
                          style={styles.quantityRow}
                        >
                          <View
                            style={
                              styles.quantityColumn
                            }
                          >
                            <Text
                              style={
                                styles.quantityLabel
                              }
                            >
                              Need
                            </Text>

                            <Text
                              style={
                                styles.quantityValue
                              }
                            >
                              {formatQuantity(
                                item.needed,
                              )}{' '}
                              {item.unit}
                            </Text>
                          </View>

                          <View
                            style={
                              styles.quantityColumn
                            }
                          >
                            <Text
                              style={
                                styles.quantityLabel
                              }
                            >
                              Pantry
                            </Text>

                            <Text
                              style={
                                styles.quantityValue
                              }
                            >
                              {formatQuantity(
                                item.inPantry,
                              )}{' '}
                              {item.unit}
                            </Text>
                          </View>

                          <View
                            style={
                              styles.quantityColumn
                            }
                          >
                            <Text
                              style={
                                styles.quantityLabel
                              }
                            >
                              Buy
                            </Text>

                            <Text
                              style={[
                                styles.quantityValue,
                                item.toBuy > 0
                                  ? styles.buyQuantity
                                  : styles.coveredQuantity,
                              ]}
                            >
                              {formatQuantity(
                                item.toBuy,
                              )}{' '}
                              {item.unit}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View
                        style={[
                          styles.statusBadge,
                          item.pantryEnough
                            ? styles.coveredBadge
                            : purchased
                              ? styles.purchasedBadge
                              : styles.buyBadge,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            item.pantryEnough
                              ? styles.coveredText
                              : purchased
                                ? styles.purchasedText
                                : styles.buyText,
                          ]}
                        >
                          {item.pantryEnough
                            ? 'HAVE'
                            : purchased
                              ? 'DONE'
                              : 'BUY'}
                        </Text>
                      </View>
                    </View>
                  );
                },
              )}
            </Card>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryNumber: {
    color: colors.primary,
    fontSize: 24,
    fontWeight: '900',
  },
  summaryLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 3,
  },
  summaryDivider: {
    width: 1,
    height: 42,
    backgroundColor: '#E5E7EB',
  },
  groups: {
    gap: 18,
    marginTop: 18,
  },
  categoryTitle: {
    color: '#111827',
    fontSize: 21,
    fontWeight: '900',
    marginBottom: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
  },
  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  checkbox: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#D1D5DB',
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    marginTop: 2,
  },
  checkboxSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkboxCovered: {
    borderColor: '#16A34A',
    backgroundColor: '#16A34A',
  },
  checkboxText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
  },
  checkboxTextSelected: {
    color: '#FFFFFF',
  },
  itemContent: {
    flex: 1,
  },
  itemName: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '900',
  },
  itemNamePurchased: {
    color: colors.muted,
    textDecorationLine: 'line-through',
  },
  quantityRow: {
    flexDirection: 'row',
    gap: 7,
    marginTop: 10,
  },
  quantityColumn: {
    flex: 1,
    borderRadius: 9,
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 7,
    paddingVertical: 7,
  },
  quantityLabel: {
    color: colors.muted,
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  quantityValue: {
    color: '#111827',
    fontSize: 11,
    fontWeight: '900',
    marginTop: 3,
  },
  buyQuantity: {
    color: '#B91C1C',
  },
  coveredQuantity: {
    color: '#166534',
  },
  statusBadge: {
    minWidth: 48,
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginTop: 3,
  },
  buyBadge: {
    backgroundColor: '#FEE2E2',
  },
  purchasedBadge: {
    backgroundColor: '#DBEAFE',
  },
  coveredBadge: {
    backgroundColor: '#DCFCE7',
  },
  statusText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  buyText: {
    color: '#B91C1C',
  },
  purchasedText: {
    color: '#1D4ED8',
  },
  coveredText: {
    color: '#166534',
  },
});