import { InventoryItem, calculateStatus } from '../types/inventory.js';

export { calculateStatus };

const rawSeed = [
  { name: 'Harina 0000', quantity: 25000, unit: 'g', category: 'Ingrediente', min: 5000, max: 15000 },
  { name: 'Harina integral', quantity: 6200, unit: 'g', category: 'Ingrediente', min: 3000, max: 10000 },
  { name: 'Azúcar blanca', quantity: 14500, unit: 'g', category: 'Ingrediente', min: 4000, max: 12000 },
  { name: 'Azúcar impalpable', quantity: 1800, unit: 'g', category: 'Ingrediente', min: 2000, max: 6000 },
  { name: 'Manteca', quantity: 7500, unit: 'g', category: 'Ingrediente', min: 2000, max: 6000 },
  { name: 'Aceite vegetal', quantity: 4200, unit: 'mL', category: 'Ingrediente', min: 1500, max: 5000 },
  { name: 'Huevo', quantity: 120, unit: 'u', category: 'Ingrediente', min: 60, max: 180 },
  { name: 'Leche entera', quantity: 8000, unit: 'mL', category: 'Ingrediente', min: 3000, max: 10000 },
  { name: 'Crema de leche', quantity: 950, unit: 'mL', category: 'Ingrediente', min: 1000, max: 3000 },
  { name: 'Chocolate semiamargo', quantity: 5400, unit: 'g', category: 'Ingrediente', min: 1500, max: 5000 },
  { name: 'Cacao en polvo', quantity: 2300, unit: 'g', category: 'Ingrediente', min: 800, max: 2500 },
  { name: 'Dulce de leche', quantity: 9200, unit: 'g', category: 'Ingrediente', min: 2500, max: 8000 },
  { name: 'Esencia de vainilla', quantity: 650, unit: 'mL', category: 'Ingrediente', min: 200, max: 600 },
  { name: 'Polvo de hornear', quantity: 1400, unit: 'g', category: 'Ingrediente', min: 400, max: 1200 },
  { name: 'Levadura fresca', quantity: 550, unit: 'g', category: 'Ingrediente', min: 600, max: 1500 },
  { name: 'Sal fina', quantity: 3100, unit: 'g', category: 'Ingrediente', min: 500, max: 2000 },
  { name: 'Canela molida', quantity: 420, unit: 'g', category: 'Ingrediente', min: 150, max: 500 },
  { name: 'Nueces peladas', quantity: 1100, unit: 'g', category: 'Ingrediente', min: 800, max: 2500 },
  { name: 'Cajas de cartón x6', quantity: 140, unit: 'u', category: 'Material', min: 50, max: 150 },
  { name: 'Bolsas kraft medianas', quantity: 320, unit: 'u', category: 'Material', min: 100, max: 300 },
  { name: 'Pirotines N° 10', quantity: 45, unit: 'u', category: 'Material', min: 100, max: 400 },
  { name: 'Papel manteca', quantity: 18, unit: 'm', category: 'Material', min: 10, max: 30 },
  { name: 'Detergente neutro', quantity: 3500, unit: 'mL', category: 'Limpieza', min: 1000, max: 4000 },
  { name: 'Alcohol sanitizante', quantity: 2200, unit: 'mL', category: 'Limpieza', min: 1000, max: 3000 },
  { name: 'Guantes descartables', quantity: 80, unit: 'u', category: 'Otros', min: 50, max: 200 }
] as const;

export const seedItems: InventoryItem[] = rawSeed.map((item, index) => {
  const now = new Date().toISOString();
  return {
    id: `01950000-0000-7000-8000-000000001${String(index + 1).padStart(3, '0')}`,
    name: item.name,
    category: item.category as InventoryItem['category'],
    quantity: item.quantity,
    unit: item.unit,
    minThreshold: item.min,
    maxThreshold: item.max,
    status: calculateStatus(item.quantity, item.min, item.max),
    createdAt: now,
    updatedAt: now
  };
});
