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
    name: "Alfajores Corazón SA",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003001',
    yieldQuantity: 20,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 50 },
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar de coco", quantity: 30 },
      { name: "Chocolate sin azúcar", quantity: 120 },
      { name: "Cocoa", quantity: 60 },
      { name: "Dulce de leche repostero", quantity: 200 },
      { name: "Eritritol", quantity: 30 },
      { name: "Goma xantan", quantity: 6 },
      { name: "Harina de arroz", quantity: 30 },
      { name: "Huevo", quantity: 2 },
      { name: "Maicena", quantity: 80 },
      { name: "Polvo de hornear", quantity: 4 },
      { name: "Stevia", quantity: 0.67 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002002',
    name: "Bizcochos de 80g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003002',
    yieldQuantity: 20,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 30 },
      { name: "Agua", quantity: 440 },
      { name: "Almendra lluvia", quantity: 100 },
      { name: "Almidón de yuca", quantity: 144 },
      { name: "Azúcar", quantity: 180 },
      { name: "Canela Molida", quantity: 4 },
      { name: "Goma xantan", quantity: 13 },
      { name: "Harina de arroz", quantity: 144 },
      { name: "Huevo", quantity: 3 },
      { name: "Leche en polvo", quantity: 50 },
      { name: "Levadura seca", quantity: 6 },
      { name: "Maicena", quantity: 192 },
      { name: "Pasa de uva", quantity: 120 },
      { name: "Polvo de hornear", quantity: 10 },
      { name: "Psyllium", quantity: 8 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002003',
    name: "Budin navideño SA SL",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003003',
    yieldQuantity: 12,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Almendra lluvia", quantity: 60 },
      { name: "Almidón de yuca", quantity: 180 },
      { name: "Canela Molida", quantity: 4 },
      { name: "Cocoa", quantity: 40 },
      { name: "Eritritol", quantity: 120 },
      { name: "Esencia de naranja", quantity: 0.1 },
      { name: "Esencia Vainilla negra", quantity: 20 },
      { name: "Fruta abrillantada", quantity: 280 },
      { name: "Goma xantan", quantity: 8 },
      { name: "Harina de arroz", quantity: 180 },
      { name: "Huevo", quantity: 3 },
      { name: "Maicena", quantity: 240 },
      { name: "Margarina", quantity: 400 },
      { name: "Miel", quantity: 40 },
      { name: "Pasa de uva", quantity: 60 },
      { name: "Polvo de hornear", quantity: 24 },
      { name: "Stevia", quantity: 6 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002004',
    name: "Cookie Jar",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003004',
    yieldQuantity: 5,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar", quantity: 100 },
      { name: "Chips de chocolate", quantity: 82 },
      { name: "Esencia de vainilla rubia", quantity: 2 },
      { name: "Goma xantan", quantity: 3 },
      { name: "Harina de arroz", quantity: 60 },
      { name: "Huevo", quantity: 2 },
      { name: "Maicena", quantity: 80 },
      { name: "Margarina", quantity: 100 },
      { name: "Polvo de hornear", quantity: 4 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002005',
    name: "Empanadas de Queso",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003005',
    yieldQuantity: 11,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 120 },
      { name: "Almidón de yuca", quantity: 100 },
      { name: "Azúcar", quantity: 25 },
      { name: "Goma xantan", quantity: 6 },
      { name: "Harina de arroz", quantity: 75 },
      { name: "Huevo", quantity: 2 },
      { name: "Leche agria", quantity: 30 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 100 },
      { name: "Margarina", quantity: 30 },
      { name: "Mayonesa", quantity: 20 },
      { name: "Miel", quantity: 10 },
      { name: "Polvo de hornear", quantity: 6 },
      { name: "Queso", quantity: 220 },
      { name: "Sal", quantity: 3 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002006',
    name: "Empanadas Napolitanas 65g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003006',
    yieldQuantity: 12,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 120 },
      { name: "Almidón de yuca", quantity: 100 },
      { name: "Azúcar", quantity: 25 },
      { name: "Goma xantan", quantity: 6 },
      { name: "Harina de arroz", quantity: 75 },
      { name: "Huevo", quantity: 2 },
      { name: "Ketchup", quantity: 40 },
      { name: "Leche agria", quantity: 30 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 100 },
      { name: "Margarina", quantity: 30 },
      { name: "Mayonesa", quantity: 20 },
      { name: "Miel", quantity: 10 },
      { name: "Mortadela", quantity: 65 },
      { name: "Polvo de hornear", quantity: 6 },
      { name: "Queso", quantity: 220 },
      { name: "Sal", quantity: 3 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002007',
    name: "Galletas de chocolate SA",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003007',
    yieldQuantity: 40,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 50 },
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar de coco", quantity: 30 },
      { name: "Cocoa", quantity: 60 },
      { name: "Eritritol", quantity: 30 },
      { name: "Goma xantan", quantity: 6 },
      { name: "Harina de arroz", quantity: 30 },
      { name: "Huevo", quantity: 2 },
      { name: "Maicena", quantity: 80 },
      { name: "Polvo de hornear", quantity: 4 },
      { name: "Stevia", quantity: 0.67 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002008',
    name: "Galletas de Jengibre de 80g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003008',
    yieldQuantity: 40,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 50 },
      { name: "Almidón de yuca", quantity: 140 },
      { name: "Azúcar morena", quantity: 60 },
      { name: "Canela Molida", quantity: 2 },
      { name: "Esencia Vainilla negra", quantity: 5 },
      { name: "Goma xantan", quantity: 4.5 },
      { name: "Huevo", quantity: 2 },
      { name: "Jengibre en Polvo", quantity: 2 },
      { name: "Maicena", quantity: 80 },
      { name: "Polvo de hornear", quantity: 3 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002009',
    name: "Mini alfajores de Maicena",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003009',
    yieldQuantity: 250,
    yieldUnit: "Tapitas de minialfajores",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 120 },
      { name: "Almidón de yuca", quantity: 35 },
      { name: "Azúcar", quantity: 168 },
      { name: "Esencia de naranja", quantity: 0.25 },
      { name: "Goma xantan", quantity: 5 },
      { name: "Harina de arroz", quantity: 70 },
      { name: "Huevo", quantity: 3 },
      { name: "Maicena", quantity: 340 },
      { name: "Maicena", quantity: 160 },
      { name: "Polvo de hornear", quantity: 10 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002010',
    name: "Minidonas",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003010',
    yieldQuantity: 20,
    yieldUnit: "bandejas de 4 unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 300 },
      { name: "Almidón de yuca", quantity: 50 },
      { name: "Almidón de yuca", quantity: 240 },
      { name: "Azúcar", quantity: 180 },
      { name: "Chispas de colores", quantity: 18 },
      { name: "Chocolate cobertura", quantity: 300 },
      { name: "Esencia de vainilla rubia", quantity: 1 },
      { name: "Goma xantan", quantity: 15 },
      { name: "Huevo", quantity: 3 },
      { name: "Leche en polvo", quantity: 240 },
      { name: "Levadura seca", quantity: 15 },
      { name: "Maicena", quantity: 240 },
      { name: "Manteca", quantity: 250 },
      { name: "Margarina", quantity: 90 },
      { name: "Polvo de hornear", quantity: 12 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002011',
    name: "Muffin",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003011',
    yieldQuantity: 20,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 120 },
      { name: "Agua", quantity: 125 },
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar", quantity: 200 },
      { name: "Bicarbonato", quantity: 6 },
      { name: "Café", quantity: 2 },
      { name: "Cocoa", quantity: 60 },
      { name: "Goma xantan", quantity: 4 },
      { name: "Harina de arroz", quantity: 60 },
      { name: "Huevo", quantity: 2 },
      { name: "Leche fluida", quantity: 125 },
      { name: "Maicena", quantity: 80 },
      { name: "Pirotines muffin 5 cm", quantity: 20 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002012',
    name: "Pan Molde",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003012',
    yieldQuantity: 6,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 240 },
      { name: "Agua", quantity: 1050 },
      { name: "Almidón de yuca", quantity: 500 },
      { name: "Azúcar", quantity: 180 },
      { name: "Goma xantan", quantity: 20 },
      { name: "Harina de arroz", quantity: 500 },
      { name: "Huevo", quantity: 12 },
      { name: "Levadura seca", quantity: 36 },
      { name: "Maicena", quantity: 630 },
      { name: "Propionato de calcio", quantity: 5 },
      { name: "Psyllium", quantity: 10 },
      { name: "Sal", quantity: 6 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002013',
    name: "Pan Molido",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003013',
    yieldQuantity: 2.5,
    yieldUnit: "Kilogramos",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 240 },
      { name: "Agua", quantity: 1050 },
      { name: "Almidón de yuca", quantity: 500 },
      { name: "Azúcar", quantity: 100 },
      { name: "Goma xantan", quantity: 15 },
      { name: "Harina de arroz", quantity: 500 },
      { name: "Huevo", quantity: 12 },
      { name: "Levadura seca", quantity: 36 },
      { name: "Maicena", quantity: 630 },
      { name: "Psyllium", quantity: 5 },
      { name: "Sal", quantity: 22 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002014',
    name: "Pan Sarnita",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003014',
    yieldQuantity: 24,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 35 },
      { name: "Agua", quantity: 500 },
      { name: "Almidón de yuca", quantity: 180 },
      { name: "Azúcar", quantity: 40 },
      { name: "Goma xantan", quantity: 15 },
      { name: "Harina de arroz", quantity: 180 },
      { name: "Huevo", quantity: 6 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 240 },
      { name: "Polvo de hornear", quantity: 5 },
      { name: "Propionato de calcio", quantity: 5 },
      { name: "Psyllium", quantity: 10 },
      { name: "Queso", quantity: 10 },
      { name: "Sal", quantity: 8 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002015',
    name: "Panetón Chocochips 450 g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003015',
    yieldQuantity: 6,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 700 },
      { name: "Almidón de yuca", quantity: 330 },
      { name: "Chips de chocolate", quantity: 550 },
      { name: "Eritritol", quantity: 100 },
      { name: "Esencia de panettone", quantity: 5 },
      { name: "Goma xantan", quantity: 16 },
      { name: "Harina de arroz", quantity: 330 },
      { name: "Huevo", quantity: 14 },
      { name: "IMO", quantity: 40 },
      { name: "Levadura seca", quantity: 20 },
      { name: "Maicena", quantity: 420 },
      { name: "Margarina", quantity: 200 },
      { name: "Miel", quantity: 40 },
      { name: "Psyllium", quantity: 5 },
      { name: "Stevia", quantity: 1.5 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002016',
    name: "Panetón Chocotón 450 g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003016',
    yieldQuantity: 6,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 700 },
      { name: "Almidón de yuca", quantity: 330 },
      { name: "Chips de chocolate", quantity: 550 },
      { name: "Cocoa", quantity: 80 },
      { name: "Eritritol", quantity: 100 },
      { name: "Esencia de panettone", quantity: 5 },
      { name: "Goma xantan", quantity: 16 },
      { name: "Harina de arroz", quantity: 330 },
      { name: "Huevo", quantity: 14 },
      { name: "IMO", quantity: 40 },
      { name: "Levadura seca", quantity: 20 },
      { name: "Maicena", quantity: 420 },
      { name: "Margarina", quantity: 200 },
      { name: "Miel", quantity: 40 },
      { name: "Psyllium", quantity: 5 },
      { name: "Stevia", quantity: 1.5 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002017',
    name: "Panetón Clásico 450 g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003017',
    yieldQuantity: 6,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 700 },
      { name: "Almendra lluvia", quantity: 60 },
      { name: "Almidón de yuca", quantity: 330 },
      { name: "Eritritol", quantity: 100 },
      { name: "Esencia de panettone", quantity: 5 },
      { name: "Fruta abrillantada", quantity: 480 },
      { name: "Goma xantan", quantity: 16 },
      { name: "Harina de arroz", quantity: 330 },
      { name: "Huevo", quantity: 14 },
      { name: "IMO", quantity: 40 },
      { name: "Levadura seca", quantity: 20 },
      { name: "Maicena", quantity: 420 },
      { name: "Margarina", quantity: 200 },
      { name: "Miel", quantity: 40 },
      { name: "Pasa de uva", quantity: 60 },
      { name: "Psyllium", quantity: 5 },
      { name: "Stevia", quantity: 1.5 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002018',
    name: "Picnic",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003018',
    yieldQuantity: 24,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 120 },
      { name: "Agua", quantity: 125 },
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar", quantity: 200 },
      { name: "Bicarbonato", quantity: 6 },
      { name: "Café", quantity: 2 },
      { name: "Chocolate cobertura", quantity: 648 },
      { name: "Cocoa", quantity: 60 },
      { name: "Dulce de leche repostero", quantity: 312 },
      { name: "Goma xantan", quantity: 4 },
      { name: "Harina de arroz", quantity: 60 },
      { name: "Huevo", quantity: 2 },
      { name: "Leche fluida", quantity: 125 },
      { name: "Maicena", quantity: 80 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002019',
    name: "Pie de manzana",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003019',
    yieldQuantity: 10,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Almidón de yuca", quantity: 60 },
      { name: "Azúcar", quantity: 100 },
      { name: "Esencia de vainilla rubia", quantity: 2 },
      { name: "Goma xantan", quantity: 3 },
      { name: "Harina de arroz", quantity: 60 },
      { name: "Huevo", quantity: 2 },
      { name: "Maicena", quantity: 80 },
      { name: "Margarina", quantity: 100 },
      { name: "Polvo de hornear", quantity: 4 },
      { name: "Relleno de manzana", quantity: 600 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002020',
    name: "Pre-Empanadas",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003020',
    yieldQuantity: 20,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 100 },
      { name: "Almidón de yuca", quantity: 80 },
      { name: "Azúcar", quantity: 25 },
      { name: "Goma xantan", quantity: 5 },
      { name: "Harina de arroz", quantity: 80 },
      { name: "Huevo", quantity: 1 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 100 },
      { name: "Margarina", quantity: 35 },
      { name: "Queso", quantity: 480 },
      { name: "Sal", quantity: 2 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002021',
    name: "Rollo de queso",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003021',
    yieldQuantity: 8,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 120 },
      { name: "Almidón de yuca", quantity: 100 },
      { name: "Azúcar", quantity: 25 },
      { name: "Goma xantan", quantity: 6 },
      { name: "Harina de arroz", quantity: 75 },
      { name: "Huevo", quantity: 2 },
      { name: "Leche agria", quantity: 30 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 100 },
      { name: "Margarina", quantity: 30 },
      { name: "Mayonesa", quantity: 20 },
      { name: "Miel", quantity: 10 },
      { name: "Polvo de hornear", quantity: 6 },
      { name: "Queso", quantity: 320 },
      { name: "Sal", quantity: 3 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002022',
    name: "Rosca Navideña 20 cm",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003022',
    yieldQuantity: 2,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Agua", quantity: 120 },
      { name: "Almendra lluvia", quantity: 30 },
      { name: "Almidón de yuca", quantity: 80 },
      { name: "Canela Molida", quantity: 1 },
      { name: "Esencia de naranja", quantity: 0.1 },
      { name: "Esencia Vainilla negra", quantity: 5 },
      { name: "Fruta abrillantada", quantity: 140 },
      { name: "Goma xantan", quantity: 5 },
      { name: "Harina de arroz", quantity: 40 },
      { name: "Huevo", quantity: 1 },
      { name: "Leche en polvo", quantity: 40 },
      { name: "Levadura seca", quantity: 5 },
      { name: "Maicena", quantity: 80 },
      { name: "Margarina", quantity: 100 },
      { name: "Pasa de uva", quantity: 30 },
      { name: "Polvo de hornear", quantity: 5 },
      { name: "Stevia", quantity: 1.5 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002023',
    name: "Salty Jar de 250g",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003023',
    yieldQuantity: 13,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Almidón de yuca", quantity: 800 },
      { name: "Huevo", quantity: 3 },
      { name: "Leche fluida", quantity: 500 },
      { name: "Polvo de hornear", quantity: 5 },
      { name: "Queso", quantity: 1000 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002024',
    name: "Torta Matilda individual",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003024',
    yieldQuantity: 13,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Aceite", quantity: 125 },
      { name: "Agua", quantity: 700 },
      { name: "Agua", quantity: 125 },
      { name: "Azúcar", quantity: 200 },
      { name: "Azúcar", quantity: 200 },
      { name: "Chocolate cobertura", quantity: 330 },
      { name: "Cocoa", quantity: 75 },
      { name: "Cocoa", quantity: 85 },
      { name: "Huevo", quantity: 4 },
      { name: "Maicena", quantity: 120 },
      { name: "Maicena", quantity: 175 },
      { name: "Mantequilla sin sal", quantity: 100 },
      { name: "Polvo de hornear", quantity: 6 },
      { name: "Stevia", quantity: 4 }
    ])
  },
  {
    id: '01950000-0000-7000-8000-000000002025',
    name: "Torta Tiramisú Individual",
    type: 'base',
    sellableDirectly: true,
    storedStockId: '01950000-0000-7000-8000-000000003025',
    yieldQuantity: 34,
    yieldUnit: "unidades",
    ingredients: mapNamedIngredients([
      { name: "Azúcar", quantity: 400 },
      { name: "Azúcar", quantity: 600 },
      { name: "Café", quantity: 15 },
      { name: "Cocoa", quantity: 5 },
      { name: "Crema de leche", quantity: 1000 },
      { name: "Crema untable", quantity: 400 },
      { name: "Huevo", quantity: 16 },
      { name: "Maicena", quantity: 500 },
      { name: "Polvo de hornear", quantity: 12 },
      { name: "Yemas", quantity: 16 }
    ])
  }
];
