import { InventoryItem, calculateStatus } from '../types/inventory.js';

export { calculateStatus };

const rawSeed = [
  { name: 'Azúcar', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Almidón yuca', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Maicena', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Leche en polvo', quantity: 800, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Margarina', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Polvo de hornear', quantity: 250, unit: 'g', category: 'Ingrediente', min: 50, max: 200 },
  { name: 'Goma xantana', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 100, max: 500 },
  { name: 'Huevo', quantity: 90, unit: 'u.', category: 'Ingrediente', min: 12, max: 60 },
  { name: 'Esencia de vainilla', quantity: 1000, unit: 'mL', category: 'Ingrediente', min: 100, max: 500 },
  { name: 'Chocolate cobertura', quantity: 1000, unit: 'g', category: 'Ingrediente', min: 250, max: 750 },
  { name: 'Bandejas 4u', quantity: 100, unit: 'u.', category: 'Material', min: 20, max: 80 },
  { name: 'Film transparente', quantity: 300, unit: 'm', category: 'Material', min: 20, max: 100 },
  { name: 'Etiquetas', quantity: 500, unit: 'u.', category: 'Material', min: 50, max: 200 },
  { name: 'Detergente líquido', quantity: 2000, unit: 'mL', category: 'Limpieza', min: 500, max: 1500 }
] as const;

export const seedItems: InventoryItem[] = rawSeed.map((item, index) => {
  const now = new Date().toISOString();
  return {
    id: `item-${index + 1}`,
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
