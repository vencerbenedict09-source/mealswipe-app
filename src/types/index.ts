export type Meal = {
  id: string;
  name: string;
  category: string;
  description: string;
  ingredients: string[];
};

export type VoteSession = {
  id: string;
  date: string;
  votes: Record<string, string[]>;
  winnerMealId?: string;
};

export type PantryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  lowAt: number;
};

export type ReceiptLineItem = {
  id: string;
  rawName: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  price: number;
  addToPantry: boolean;
};

export type ReceiptDraft = {
  store: string;
  date: string;
  subtotal: number;
  tax: number;
  total: number;
  items: ReceiptLineItem[];
  confidence: number;
};

export type Expense = {
  id: string;
  date: string;
  store: string;
  amount: number;
  note?: string;
  receiptUri?: string;
  items?: ReceiptLineItem[];
};

export type AppState = {
  familyMembers: string[];
  meals: Meal[];
  sessions: VoteSession[];
  pantry: PantryItem[];
  expenses: Expense[];
  currentMember: string;
};
