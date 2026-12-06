import { seedItems } from './seedItems.js';

export interface SeedProduct {
  id: string;
  name: string;
  type: 'base' | 'dispatch';
  sellableDirectly: boolean;
  storedStockId?: string;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: Array<{ itemId?: string; storedStockId?: string; quantity: number }>;
}

export const SEED_STORED_STOCK_IDS = {
  minidonas: '01950000-0000-7000-8000-000000003001',
  tapitasAlfajor: '01950000-0000-7000-8000-000000003002'
} as const;

function findSeedItemId(name: string): string | null {
  const found = seedItems.find(i => i.name.toLowerCase() === name.toLowerCase());
  return found ? found.id : null;
}

function mapNamedIngredients(entries: Array<{ name: string; quantity: number }>): Array<{ itemId: string; quantity: number }> {
  return entries
    .map(entry => {
      const itemId = findSeedItemId(entry.name);
      return itemId ? { itemId, quantity: entry.quantity } : null;
    })
    .filter((entry): entry is { itemId: string; quantity: number } => entry !== null);
}

export const seedProducts: SeedProduct[] = [
  {
    id: '01950000-0000-7000-8000-000000002001',
    name: 'Minidonas',
    type: 'base',
    sellableDirectly: true,
    storedStockId: SEED_STORED_STOCK_IDS.minidonas,
    yieldQuantity: 20,
    yieldUnit: 'u.',
    ingredients: mapNamedIngredients([
      { name: 'Azúcar', quantity: 180 },
      { name: 'Almidón de yuca', quantity: 290 },
      { name: 'Maicena', quantity: 240 },
      { name: 'Leche en polvo', quantity: 240 },
      { name: 'Margarina', quantity: 90 },
      { name: 'Polvo de hornear', quantity: 12 },
      { name: 'Goma xantan', quantity: 15 },
      { name: 'Huevo', quantity: 3 },
      { name: 'Esencia Vainilla negra', quantity: 1 },
      { name: 'Chocolate cobertura', quantity: 300 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002002',
    name: 'Tapitas de alfajor',
    type: 'base',
    sellableDirectly: false,
    storedStockId: SEED_STORED_STOCK_IDS.tapitasAlfajor,
    yieldQuantity: 20,
    yieldUnit: 'tapitas',
    ingredients: mapNamedIngredients([
      { name: 'Maicena', quantity: 200 },
      { name: 'Harina de arroz', quantity: 100 },
      { name: 'Margarina', quantity: 120 },
      { name: 'Azúcar', quantity: 100 },
      { name: 'Huevo', quantity: 2 },
      { name: 'Polvo de hornear', quantity: 8 },
      { name: 'Esencia Vainilla negra', quantity: 5 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002003',
    name: 'Alfajor de maicena',
    type: 'dispatch',
    sellableDirectly: false,
    yieldQuantity: 1,
    yieldUnit: 'u.',
    ingredients: [
      { storedStockId: SEED_STORED_STOCK_IDS.tapitasAlfajor, quantity: 2 },
      ...mapNamedIngredients([
        { name: 'Dulce de leche repostero', quantity: 25 },
        { name: 'Coco rallado', quantity: 5 }
      ])
    ]
  }
];
