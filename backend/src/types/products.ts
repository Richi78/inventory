export interface ProductIngredientDTO {
  itemId: string;
  quantity: number;
}

export interface ProductIngredientDetail {
  id: string;
  itemId: string;
  itemName: string;
  itemUnit: string;
  quantity: number;
}

export interface ProductDetail {
  id: string;
  name: string;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: ProductIngredientDetail[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductDTO {
  name: string;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: ProductIngredientDTO[];
}

export interface UpdateProductDTO {
  name?: string;
  yieldQuantity?: number;
  yieldUnit?: string;
  ingredients?: ProductIngredientDTO[];
}

export interface OrderItemLineDTO {
  productId: string;
  recipesCount: number;
  usableYield?: number;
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
  itemId: string;
  itemName: string;
  itemUnit: string;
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
