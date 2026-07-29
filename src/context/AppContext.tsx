import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Expense, Meal, PantryItem, ReceiptDraft } from '../types';
import { defaultMeals } from '../data/defaultMeals';
import { makeId } from '../utils/id';
import { isoDate } from '../utils/date';

const STORAGE_KEY = '@mealswipe/state-v1';
const initialState: AppState = {
  familyMembers: ['Member 1', 'Member 2', 'Member 3', 'Member 4', 'Member 5'],
  meals: defaultMeals,
  sessions: [],
  pantry: [],
  expenses: [],
  currentMember: 'Member 1'
};

type AppContextValue = AppState & {
  ready: boolean;
  setCurrentMember: (name: string) => void;
  renameMember: (index: number, name: string) => void;
  addMeal: (meal: Omit<Meal, 'id'>) => void;
  removeMeal: (id: string) => void;
  castVote: (mealId: string, liked: boolean) => void;
  finalizeToday: () => void;
  addPantryItem: (item: Omit<PantryItem, 'id'>) => void;
  updatePantryQuantity: (id: string, quantity: number) => void;
  removePantryItem: (id: string) => void;
  addExpense: (expense: Omit<Expense, 'id'>) => void;
  saveReceiptTransaction: (draft: ReceiptDraft, receiptUri: string) => void;
  removeExpense: (id: string) => void;
  resetAll: () => void;
};

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(initialState);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => raw && setState(JSON.parse(raw) as AppState))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, ready]);

  const value = useMemo<AppContextValue>(() => ({
    ...state,
    ready,
    setCurrentMember: currentMember => setState(s => ({ ...s, currentMember })),
    renameMember: (index, name) => setState(s => {
      const old = s.familyMembers[index];
      if (!old || !name.trim()) return s;
      const familyMembers = [...s.familyMembers];
      familyMembers[index] = name.trim();
      return { ...s, familyMembers, currentMember: s.currentMember === old ? name.trim() : s.currentMember };
    }),
    addMeal: meal => setState(s => ({ ...s, meals: [...s.meals, { ...meal, id: makeId() }] })),
    removeMeal: id => setState(s => ({ ...s, meals: s.meals.filter(m => m.id !== id) })),
    castVote: (mealId, liked) => setState(s => {
      const date = isoDate();
      const sessions = [...s.sessions];
      let session = sessions.find(x => x.date === date);
      if (!session) {
        session = { id: makeId(), date, votes: {} };
        sessions.push(session);
      }
      const existing = new Set(session.votes[mealId] ?? []);
      liked ? existing.add(s.currentMember) : existing.delete(s.currentMember);
      session.votes = { ...session.votes, [mealId]: [...existing] };
      session.winnerMealId = undefined;
      return { ...s, sessions };
    }),
    finalizeToday: () => setState(s => {
      const date = isoDate();
      const sessions = s.sessions.map(session => {
        if (session.date !== date) return session;
        let winnerMealId: string | undefined;
        let best = -1;
        Object.entries(session.votes).forEach(([mealId, voters]) => {
          if (voters.length > best) { best = voters.length; winnerMealId = mealId; }
        });
        return { ...session, winnerMealId };
      });
      return { ...s, sessions };
    }),
    addPantryItem: item => setState(s => ({ ...s, pantry: [...s.pantry, { ...item, id: makeId() }] })),
    updatePantryQuantity: (id, quantity) => setState(s => ({ ...s, pantry: s.pantry.map(x => x.id === id ? { ...x, quantity: Math.max(0, quantity) } : x) })),
    removePantryItem: id => setState(s => ({ ...s, pantry: s.pantry.filter(x => x.id !== id) })),
    addExpense: expense => setState(s => ({ ...s, expenses: [{ ...expense, id: makeId() }, ...s.expenses] })),
    saveReceiptTransaction: (draft, receiptUri) => setState(s => {
      const pantry = [...s.pantry];
      draft.items.filter(item => item.addToPantry).forEach(item => {
        const existingIndex = pantry.findIndex(p => p.name.trim().toLowerCase() === item.name.trim().toLowerCase() && p.unit.toLowerCase() === item.unit.toLowerCase());
        if (existingIndex >= 0) {
  const existingItem = pantry[existingIndex];

  if (existingItem) {
    pantry[existingIndex] = {
      ...existingItem,
      quantity: existingItem.quantity + item.quantity,
    };
  }
}
        else pantry.push({ id: makeId(), name: item.name.trim(), quantity: item.quantity, unit: item.unit.trim() || 'item', lowAt: Math.max(1, item.quantity * 0.25) });
      });
      const expense: Expense = { id: makeId(), store: draft.store.trim() || 'Grocery Store', date: draft.date, amount: draft.total, receiptUri, items: draft.items, note: `${draft.items.length} receipt items` };
      return { ...s, pantry, expenses: [expense, ...s.expenses] };
    }),
    removeExpense: id => setState(s => ({ ...s, expenses: s.expenses.filter(x => x.id !== id) })),
    resetAll: () => setState(initialState)
  }), [state, ready]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
