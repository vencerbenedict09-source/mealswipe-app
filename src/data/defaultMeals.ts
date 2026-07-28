import { Meal } from '../types';

export const defaultMeals: Meal[] = [
  { id: 'adobo', name: 'Chicken Adobo', category: 'Filipino', description: 'Savory chicken braised in soy sauce, vinegar, garlic, and pepper.', ingredients: ['1 kg chicken', '1/2 cup soy sauce', '1/3 cup vinegar', '1 head garlic', '2 bay leaves', '1 tsp black pepper', '2 cups rice'] },
  { id: 'kaldereta', name: 'Beef Kaldereta', category: 'Filipino', description: 'Rich tomato-based beef stew with potatoes and carrots.', ingredients: ['1 kg beef', '2 potatoes', '2 carrots', '1 bell pepper', '2 cups tomato sauce', '1 onion', '4 cloves garlic', '2 cups rice'] },
  { id: 'sinigang', name: 'Pork Sinigang', category: 'Filipino', description: 'Comforting sour tamarind soup with pork and vegetables.', ingredients: ['1 kg pork ribs', '1 packet tamarind soup base', '2 tomatoes', '1 onion', '1 radish', '1 bunch bok choy', '8 cups water'] },
  { id: 'tinola', name: 'Chicken Tinola', category: 'Filipino', description: 'Ginger chicken soup with green papaya and leafy greens.', ingredients: ['1 kg chicken', '1 green papaya', '1 bunch spinach', '1 thumb ginger', '1 onion', '5 cloves garlic', '8 cups water'] },
  { id: 'spaghetti', name: 'Filipino Spaghetti', category: 'Pasta', description: 'Sweet-style spaghetti with ground meat and hotdogs.', ingredients: ['500 g spaghetti', '500 g ground beef', '5 hotdogs', '3 cups tomato sauce', '1 onion', '4 cloves garlic', '1 cup grated cheese'] },
  { id: 'tacos', name: 'Beef Tacos', category: 'Mexican', description: 'Seasoned beef tacos with fresh toppings.', ingredients: ['12 tortillas', '700 g ground beef', '1 lettuce', '3 tomatoes', '1 onion', '1 cup cheese', '1 packet taco seasoning'] },
  { id: 'salmon', name: 'Baked Salmon', category: 'Seafood', description: 'Oven-baked salmon with lemon, garlic, and vegetables.', ingredients: ['5 salmon fillets', '2 lemons', '5 cloves garlic', '1 kg mixed vegetables', '2 tbsp olive oil'] },
  { id: 'curry', name: 'Chicken Curry', category: 'Asian', description: 'Creamy chicken curry with potatoes and carrots.', ingredients: ['1 kg chicken', '2 potatoes', '2 carrots', '1 can coconut milk', '2 tbsp curry powder', '1 onion', '4 cloves garlic', '2 cups rice'] }
];
