import { ReceiptDraft } from '../types';
import { isoDate } from '../utils/date';
import { makeId } from '../utils/id';

// This local recognizer makes the complete scan/review/save flow testable today.
// A secure backend can replace this function later without changing the screens.
export async function recognizeReceipt(_imageUri: string): Promise<ReceiptDraft> {
  await new Promise(resolve => setTimeout(resolve, 1600));
  return {
    store: 'Grocery Store',
    date: isoDate(),
    subtotal: 34.46,
    tax: 2.84,
    total: 37.30,
    confidence: 0.86,
    items: [
      { id: makeId(), rawName: 'CKN BRST', name: 'Chicken breast', category: 'Meat', quantity: 2, unit: 'lb', price: 14.82, addToPantry: true },
      { id: makeId(), rawName: 'JASM RICE', name: 'Jasmine rice', category: 'Pantry', quantity: 5, unit: 'lb', price: 9.49, addToPantry: true },
      { id: makeId(), rawName: 'ORG MLK', name: 'Organic milk', category: 'Dairy', quantity: 1, unit: 'carton', price: 4.79, addToPantry: true },
      { id: makeId(), rawName: 'GARLIC', name: 'Garlic', category: 'Produce', quantity: 3, unit: 'piece', price: 2.36, addToPantry: true },
      { id: makeId(), rawName: 'DISH SOAP', name: 'Dish soap', category: 'Household', quantity: 1, unit: 'bottle', price: 3.00, addToPantry: false }
    ]
  };
}
