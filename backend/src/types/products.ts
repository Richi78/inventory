export type ProductType = 'base' | 'dispatch';
export type IngredientSource = 'item' | 'stored_stock';

export interface StoredStockDetail {
  id: string;
  productId: string;
  productName: string;
  sellableDirectly: boolean;
  quantity: number;
  unit: string;
  createdAt: string;
  updatedAt: string;
}

export interface StoredStockAdjustmentDTO {
  type: 'in' | 'out' | 'set';
  amount: number;
  reason?: string;
}

export interface ProductIngredientDTO {
  itemId?: string;
  storedStockId?: string;
  quantity: number;
}

export interface ProductIngredientDetail {
  id: string;
  source: IngredientSource;
  itemId?: string;
  storedStockId?: string;
  itemName: string;
  itemUnit: string;
  itemCategory?: string;
  quantity: number;
}

export interface ProductDetail {
  id: string;
  name: string;
  type: ProductType;
  sellableDirectly: boolean;
  storedStockId?: string | null;
  storedStock?: number;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: ProductIngredientDetail[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductDTO {
  name: string;
  type?: ProductType;
  sellableDirectly?: boolean;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: ProductIngredientDTO[];
}

export interface UpdateProductDTO {
  name?: string;
  type?: ProductType;
  sellableDirectly?: boolean;
  yieldQuantity?: number;
  yieldUnit?: string;
  ingredients?: ProductIngredientDTO[];
}

export interface OrderItemLineDTO {
  productId: string;
  recipesCount: number;
  usableYield?: number;
  dispatchNowQuantity?: number;
}

export interface CreateProductionOrderDTO {
  date: string;
  notes?: string;
  outcome?: string;
  tags?: string[];
  createdById?: string;
  createdByName?: string;
  force?: boolean;
  items: OrderItemLineDTO[];
}

export interface InventoryRequirement {
  source: IngredientSource;
  itemId: string;
  itemName: string;
  itemUnit: string;
  itemCategory?: string;
  needed: number;
  available: number;
  remaining: number;
  shortage: number;
  isShort: boolean;
}

export interface OrderCalculationResult {
  requirements: InventoryRequirement[];
  hasShortage: boolean;
  shortageCount: number;
}

export interface ProductionOrderDetail {
  id: string;
  date: string;
  notes?: string;
  outcome: string;
  tags: string[];
  createdById?: string;
  createdByName?: string;
  createdByUsername?: string;
  createdAt: string;
  items: Array<{
    productId: string;
    productName: string;
    recipesCount: number;
    yieldTotal: number;
    usableYield: number;
    storedQuantity: number;
    dispatchedQuantity: number;
    yieldUnit: string;
  }>;
  consumptions: Array<{
    itemId: string;
    itemName: string;
    itemUnit: string;
    quantity: number;
  }>;
}

export interface DailyOrderSummary {
  date: string; // YYYY-MM-DD
  ordersCount: number;
  okOrdersCount: number;
  issueOrdersCount: number;
  totalRecipesBaked: number;
  productsSummary: Array<{
    productId: string;
    productName: string;
    totalRecipes: number;
    totalYield: number;
    totalUsableYield: number;
    yieldUnit: string;
  }>;
  consumptionsSummary: Array<{
    itemId: string;
    itemName: string;
    itemUnit: string;
    totalConsumed: number;
  }>;
  orders: ProductionOrderDetail[];
}

export interface PaginatedDailyOrdersResult {
  days: DailyOrderSummary[];
  pagination: {
    page: number;
    limit: number;
    totalDays: number;
    totalPages: number;
    totalOrders: number;
  };
}

export interface ProductionReportProductRow {
  productId: string;
  productName: string;
  yieldUnit: string;
  batchesCount: number;
  totalRecipes: number;
  totalExpectedYield: number;
  totalUsableYield: number;
  directDispatched: number;
  assemblyConsumed: number;
  totalDispatched: number;
  currentStoredStock: number | null;
  totalLoss: number;
  totalExtra: number;
  efficiencyPct: number;
}

export interface ProductionReportUnitTotal {
  unit: string;
  expected: number;
  usable: number;
  loss: number;
  extra: number;
  efficiencyPct: number;
}

export interface ProductionReportBatch {
  id: string;
  date: string;
  outcome: string;
  notes?: string;
  tags: string[];
  createdByName?: string;
  createdByUsername?: string;
  createdAt: string;
  items: Array<{
    productId: string;
    productName: string;
    recipesCount: number;
    yieldTotal: number;
    usableYield: number;
    loss: number;
    extra: number;
    yieldUnit: string;
  }>;
}

export interface ProductionReportResult {
  range: {
    fromDate?: string;
    toDate?: string;
    outcome?: string;
  };
  totals: {
    daysCount: number;
    ordersCount: number;
    okOrdersCount: number;
    issueOrdersCount: number;
    totalRecipesBaked: number;
    overallEfficiencyPct: number;
    unitTotals: ProductionReportUnitTotal[];
  };
  products: ProductionReportProductRow[];
  batches: ProductionReportBatch[];
}

export interface DispatchItemLineDTO {
  productId: string;
  quantity: number;
}

export interface CreateDispatchOrderDTO {
  date: string;
  reference?: string;
  notes?: string;
  createdById?: string;
  createdByName?: string;
  force?: boolean;
  items: DispatchItemLineDTO[];
}

export interface DispatchOrderDetail {
  id: string;
  date: string;
  reference?: string;
  notes?: string;
  sourceProductionOrderId?: string;
  createdById?: string;
  createdByName?: string;
  createdByUsername?: string;
  createdAt: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unit: string;
  }>;
  consumptions: Array<{
    source?: IngredientSource;
    purpose?: 'direct' | 'assembly';
    itemId: string;
    itemName: string;
    itemUnit: string;
    itemCategory?: string;
    quantity: number;
  }>;
}

export interface DailyDispatchSummary {
  date: string;
  dispatchesCount: number;
  productsSummary: Array<{
    productId: string;
    productName: string;
    totalQuantity: number;
    unit: string;
  }>;
  consumptionsSummary: Array<{
    source?: IngredientSource;
    itemId: string;
    itemName: string;
    itemUnit: string;
    itemCategory?: string;
    totalConsumed: number;
  }>;
  dispatches: DispatchOrderDetail[];
}

export interface PaginatedDailyDispatchesResult {
  days: DailyDispatchSummary[];
  pagination: {
    page: number;
    limit: number;
    totalDays: number;
    totalPages: number;
    totalDispatches: number;
  };
}

export interface DispatchReportProductRow {
  productId: string;
  productName: string;
  productType: ProductType;
  dispatchesCount: number;
  totalQuantity: number;
  unit: string;
}

export interface DispatchReportUnitTotal {
  unit: string;
  totalQuantity: number;
}

export interface DispatchReportConsumptionRow {
  source: IngredientSource;
  itemId: string;
  itemName: string;
  itemUnit: string;
  itemCategory?: string;
  totalConsumed: number;
}

export interface DispatchReportResult {
  range: {
    fromDate?: string;
    toDate?: string;
  };
  totals: {
    daysCount: number;
    dispatchesCount: number;
    distinctProductsCount: number;
    unitTotals: DispatchReportUnitTotal[];
  };
  products: DispatchReportProductRow[];
  consumptions: DispatchReportConsumptionRow[];
  dispatches: DispatchOrderDetail[];
}
