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
    name: 'Budín de Vainilla Clásico',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003001',
    yieldQuantity: 6,
    yieldUnit: 'unidades',
    ingredients: mapNamedIngredients([
      { name: 'Harina 0000', quantity: 600 },
      { name: 'Azúcar blanca', quantity: 450 },
      { name: 'Manteca', quantity: 300 },
      { name: 'Huevo', quantity: 6 },
      { name: 'Leche entera', quantity: 250 },
      { name: 'Esencia de vainilla', quantity: 15 },
      { name: 'Polvo de hornear', quantity: 20 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002002',
    name: 'Cookies con Chips',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003002',
    yieldQuantity: 24,
    yieldUnit: 'unidades',
    ingredients: mapNamedIngredients([
      { name: 'Harina 0000', quantity: 500 },
      { name: 'Azúcar blanca', quantity: 280 },
      { name: 'Manteca', quantity: 220 },
      { name: 'Huevo', quantity: 2 },
      { name: 'Chocolate semiamargo', quantity: 250 },
      { name: 'Esencia de vainilla', quantity: 10 },
      { name: 'Polvo de hornear', quantity: 10 },
      { name: 'Sal fina', quantity: 3 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002003',
    name: 'Muffins de Cacao',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003003',
    yieldQuantity: 12,
    yieldUnit: 'unidades',
    ingredients: mapNamedIngredients([
      { name: 'Harina 0000', quantity: 320 },
      { name: 'Cacao en polvo', quantity: 60 },
      { name: 'Azúcar blanca', quantity: 240 },
      { name: 'Aceite vegetal', quantity: 120 },
      { name: 'Leche entera', quantity: 200 },
      { name: 'Huevo', quantity: 3 },
      { name: 'Polvo de hornear', quantity: 12 },
      { name: 'Pirotines N° 10', quantity: 12 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002004',
    name: 'Pan Integral de Molde',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003004',
    yieldQuantity: 4,
    yieldUnit: 'unidades',
    ingredients: mapNamedIngredients([
      { name: 'Harina integral', quantity: 800 },
      { name: 'Harina 0000', quantity: 400 },
      { name: 'Levadura fresca', quantity: 30 },
      { name: 'Aceite vegetal', quantity: 60 },
      { name: 'Sal fina', quantity: 20 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002005',
    name: 'Brownie de Chocolate y Nueces',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003005',
    yieldQuantity: 16,
    yieldUnit: 'porciones',
    ingredients: mapNamedIngredients([
      { name: 'Chocolate semiamargo', quantity: 300 },
      { name: 'Manteca', quantity: 200 },
      { name: 'Azúcar blanca', quantity: 320 },
      { name: 'Huevo', quantity: 4 },
      { name: 'Harina 0000', quantity: 140 },
      { name: 'Cacao en polvo', quantity: 30 },
      { name: 'Nueces peladas', quantity: 120 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002006',
    name: 'Tapas de Alfajor (Base)',
    type: 'base',
    sellableDirectly: false,
    storedStockId: '01950000-0000-7000-8000-000000003006',
    yieldQuantity: 40,
    yieldUnit: 'tapas',
    ingredients: mapNamedIngredients([
      { name: 'Harina 0000', quantity: 450 },
      { name: 'Azúcar impalpable', quantity: 150 },
      { name: 'Manteca', quantity: 200 },
      { name: 'Huevo', quantity: 2 },
      { name: 'Esencia de vainilla', quantity: 10 },
      { name: 'Polvo de hornear', quantity: 8 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002007',
    name: 'Rollos de Canela',
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003007',
    yieldQuantity: 12,
    yieldUnit: 'unidades',
    ingredients: mapNamedIngredients([
      { name: 'Harina 0000', quantity: 550 },
      { name: 'Leche entera', quantity: 240 },
      { name: 'Manteca', quantity: 120 },
      { name: 'Azúcar blanca', quantity: 150 },
      { name: 'Levadura fresca', quantity: 25 },
      { name: 'Canela molida', quantity: 18 },
      { name: 'Huevo', quantity: 1 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002008',
    name: 'Caja x6 Alfajores Rellenos',
    type: 'dispatch',
    sellableDirectly: false,
    yieldQuantity: 1,
    yieldUnit: 'cajas',
    ingredients: [
      { storedStockId: '01950000-0000-7000-8000-000000003006', quantity: 12 },
      ...mapNamedIngredients([
        { name: 'Dulce de leche', quantity: 240 },
        { name: 'Cajas de cartón x6', quantity: 1 }
      ])
    ]
  },
  {
    id: '01950000-0000-7000-8000-000000002009',
    name: 'Bolsa x6 Cookies Surtidas',
    type: 'dispatch',
    sellableDirectly: false,
    yieldQuantity: 1,
    yieldUnit: 'bolsas',
    ingredients: [
      { storedStockId: '01950000-0000-7000-8000-000000003002', quantity: 6 },
      ...mapNamedIngredients([{ name: 'Bolsas kraft medianas', quantity: 1 }])
    ]
  }
];
