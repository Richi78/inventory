export interface SeedProduct {
  id: string;
  name: string;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: Array<{ itemId: string; quantity: number }>;
}

export const seedProducts: SeedProduct[] = [
  {
    id: 'prod-1',
    name: 'Minidonas (bandeja de 4 unidades)',
    yieldQuantity: 20,
    yieldUnit: 'bandejas de 4 unidades',
    ingredients: [
      { itemId: 'item-1', quantity: 180 },  // Azúcar
      { itemId: 'item-2', quantity: 290 },  // Almidón yuca
      { itemId: 'item-3', quantity: 240 },  // Maicena
      { itemId: 'item-4', quantity: 240 },  // Leche en polvo
      { itemId: 'item-5', quantity: 90 },   // Margarina
      { itemId: 'item-6', quantity: 12 },   // Polvo de hornear
      { itemId: 'item-7', quantity: 15 },   // Goma xantana
      { itemId: 'item-8', quantity: 3 },    // Huevo
      { itemId: 'item-9', quantity: 1 },    // Esencia de vainilla
      { itemId: 'item-10', quantity: 300 }, // Chocolate cobertura
      { itemId: 'item-11', quantity: 20 }   // Bandejas 4u
    ]
  }
];
