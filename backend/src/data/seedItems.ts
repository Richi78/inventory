import { InventoryItem, calculateStatus } from '../types/inventory.js';

export { calculateStatus };

const rawSeed = [
  { name: 'Azúcar', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Almidón yuca', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Maicena', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Leche en polvo', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Margarina', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Polvo de hornear', quantity: 0, unit: 'g', category: 'Ingrediente', min: 50, max: 200 },
  { name: 'Goma xantana', quantity: 0, unit: 'g', category: 'Ingrediente', min: 100, max: 500 },
  { name: 'Huevo', quantity: 0, unit: 'u.', category: 'Ingrediente', min: 12, max: 60 },
  { name: 'Esencia de vainilla', quantity: 0, unit: 'mL', category: 'Ingrediente', min: 100, max: 500 },
  { name: 'Chocolate cobertura', quantity: 0, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Bandejas 4u', quantity: 0, unit: 'u.', category: 'Material', min: 20, max: 80 },
  { name: 'Film transparente', quantity: 0, unit: 'm', category: 'Material', min: 20, max: 100 },
  { name: 'Etiquetas', quantity: 0, unit: 'u.', category: 'Material', min: 50, max: 200 },
  { name: 'Detergente líquido', quantity: 0, unit: 'mL', category: 'Limpieza', min: 500, max: 1500 }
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
