export type UserRole = 'admin' | 'user';

export const APP_PERMISSIONS = [
  { id: 'inventory:view', label: 'Ver inventario actual', module: 'Inventario' },
  { id: 'inventory:adjust', label: 'Registrar compras y retiros de stock', module: 'Inventario' },
  { id: 'inventory:manage', label: 'Crear, editar y eliminar insumos', module: 'Inventario' },
  { id: 'products:view', label: 'Ver productos y recetas', module: 'Productos' },
  { id: 'products:manage', label: 'Crear, editar y eliminar recetas', module: 'Productos' },
  { id: 'orders:view', label: 'Ver orden del día y cálculo de necesidades', module: 'Orden del día' },
  { id: 'orders:create', label: 'Registrar producción y descontar stock', module: 'Orden del día' },
  { id: 'orders:undo', label: 'Anular órdenes y devolver insumos al inventario', module: 'Orden del día' },
  { id: 'dispatch:view', label: 'Ver historial de despachos y cálculo de stock almacenado', module: 'Despachos' },
  { id: 'dispatch:create', label: 'Registrar despachos y descontar stock almacenado e insumos', module: 'Despachos' },
  { id: 'dispatch:undo', label: 'Anular despachos y devolver stock almacenado e insumos', module: 'Despachos' },
  { id: 'production:view', label: 'Ver resumen de producción y merma entre fechas', module: 'Producción' },
  { id: 'admin:access', label: 'Acceso al panel de administración de usuarios', module: 'Administración' }
] as const;

export type PermissionId = typeof APP_PERMISSIONS[number]['id'];

export const DEFAULT_USER_PERMISSIONS: PermissionId[] = [
  'inventory:view',
  'inventory:adjust',
  'products:view',
  'orders:view',
  'orders:create'
];

export const ALL_ADMIN_PERMISSIONS: PermissionId[] = APP_PERMISSIONS.map(p => p.id);

export interface RoleDTO {
  id: string;
  name: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
  userCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoleFormData {
  name: string;
  description?: string;
  permissions: string[];
}

export interface UpdateRoleFormData {
  name?: string;
  description?: string;
  permissions?: string[];
}

export interface UserPayload {
  id: string;
  email: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
  role: UserRole;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
}

export interface UserDetail {
  id: string;
  name: string;
  email: string;
  username: string;
  mustChangePassword: boolean;
  role: UserRole;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AppPermission {
  id: string;
  label: string;
  module: string;
}

export interface CreateUserFormData {
  name: string;
  email: string;
  username: string;
  password?: string;
  role?: UserRole;
  roleIds: string[];
  permissions?: string[];
}

export interface UpdateUserFormData {
  name: string;
  email: string;
  username?: string;
  password?: string;
  mustChangePassword?: boolean;
  role?: UserRole;
  roleIds?: string[];
  permissions?: string[];
}

export interface ChangePasswordFormData {
  newPassword: string;
  confirmPassword: string;
}

export type InventoryCategory = 'Ingrediente' | 'Material' | 'Limpieza' | 'Otros';

export type StockStatus = 'urgente' | 'suficiente' | 'abastecido';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  minThreshold: number;
  maxThreshold: number;
  status: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StockAdjustmentPayload {
  type: 'in' | 'out' | 'set';
  amount: number;
  reason?: string;
}

// PRODUCTOS / RECETAS Y STOCK ALMACENADO
export type ProductType = 'base' | 'dispatch';
export type IngredientSource = 'item' | 'stored_stock';

export interface StoredStockItem {
  id: string;
  productId: string;
  productName: string;
  productType: ProductType;
  sellableDirectly: boolean;
  quantity: number;
  unit: string;
  updatedAt: string;
  createdAt: string;
}

export interface StoredStockAdjustmentPayload {
  type: 'in' | 'out' | 'set';
  amount: number;
  reason?: string;
}

export interface ProductIngredientDetail {
  id: string;
  source: IngredientSource;
  itemId?: string | null;
  storedStockId?: string | null;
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

export interface ProductFormData {
  name: string;
  type: ProductType;
  sellableDirectly: boolean;
  yieldQuantity: number;
  yieldUnit: string;
  ingredients: Array<{
    itemId?: string;
    storedStockId?: string;
    quantity: number;
  }>;
}

// ORDEN DEL DÍA / PRODUCCIÓN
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

export interface ProductionOrderFormData {
  date: string;
  notes?: string;
  outcome?: string;
  tags?: string[];
  force: boolean;
  items: Array<{
    productId: string;
    recipesCount: number;
    usableYield?: number;
    dispatchNowQuantity?: number;
  }>;
}

export interface DailyOrderSummary {
  date: string;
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

// DESPACHOS / PEDIDOS
export interface DispatchOrderFormData {
  date: string;
  reference?: string;
  notes?: string;
  force: boolean;
  items: Array<{ productId: string; quantity: number }>;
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
    source: IngredientSource;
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
    source: IngredientSource;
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
