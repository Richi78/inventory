import { seedItems } from './seedItems.js';

export interface SeedProduct {
  id: string;
  name: string;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: Array<{ itemId: string; quantity: number }>;
}

export const seedProducts: SeedProduct[] = [
  {
    id: '01950000-0000-7000-8000-000000002001',
    name: 'Minidonas',
    yieldQuantity: 20,
    yieldUnit: 'u.',
    ingredients: [
      { itemId: seedItems[0].id, quantity: 180 },  // Azúcar
      { itemId: seedItems[1].id, quantity: 290 },  // Almidón yuca
      { itemId: seedItems[2].id, quantity: 240 },  // Maicena
      { itemId: seedItems[3].id, quantity: 240 },  // Leche en polvo
      { itemId: seedItems[4].id, quantity: 90 },   // Margarina
      { itemId: seedItems[5].id, quantity: 12 },   // Polvo de hornear
      { itemId: seedItems[6].id, quantity: 15 },   // Goma xantana
      { itemId: seedItems[7].id, quantity: 3 },    // Huevo
      { itemId: seedItems[8].id, quantity: 1 },    // Esencia de vainilla
      { itemId: seedItems[9].id, quantity: 300 },  // Chocolate cobertura
      { itemId: seedItems[10].id, quantity: 20 }   // Bandejas 4u
    ]
  }
];
