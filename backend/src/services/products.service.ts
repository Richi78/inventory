import type {
  StoredStockDetail,
  StoredStockAdjustmentDTO,
  ProductDetail,
  CreateProductDTO,
  UpdateProductDTO,
  CreateProductionOrderDTO,
  OrderCalculationResult,
  ProductionOrderDetail,
  PaginatedDailyOrdersResult,
  ProductionReportResult,
  CreateDispatchOrderDTO,
  DispatchOrderDetail,
  PaginatedDailyDispatchesResult,
  DispatchReportResult
} from '../types/products.js';
import { storedStockService } from './storedStock.service.js';
import { recipesService } from './recipes.service.js';
import { ordersService } from './orders.service.js';
import { dispatchesService } from './dispatches.service.js';

export { storedStockService, recipesService, ordersService, dispatchesService };

class ProductsService {
  // --- STOCK ALMACENADO ---
  public getAllStoredStock(): Promise<StoredStockDetail[]> {
    return storedStockService.getAllStoredStock();
  }

  public adjustStoredStock(
    id: string,
    dto: StoredStockAdjustmentDTO
  ): Promise<StoredStockDetail | undefined> {
    return storedStockService.adjustStoredStock(id, dto);
  }

  // --- RECETAS / PRODUCTOS ---
  public getAllProducts(): Promise<ProductDetail[]> {
    return recipesService.getAllProducts();
  }

  public getProductById(id: string): Promise<ProductDetail | undefined> {
    return recipesService.getProductById(id);
  }

  public createProduct(dto: CreateProductDTO): Promise<ProductDetail> {
    return recipesService.createProduct(dto);
  }

  public updateProduct(id: string, dto: UpdateProductDTO): Promise<ProductDetail | undefined> {
    return recipesService.updateProduct(id, dto);
  }

  public deleteProduct(id: string): Promise<boolean> {
    return recipesService.deleteProduct(id);
  }

  // --- ORDEN DEL DÍA / PRODUCCIÓN ---
  public calculateNeeds(
    items: Array<{ productId: string; recipesCount: number }>
  ): Promise<OrderCalculationResult> {
    return ordersService.calculateNeeds(items);
  }

  public createOrder(
    dto: CreateProductionOrderDTO,
    options?: { canDispatch?: boolean }
  ): Promise<ProductionOrderDetail> {
    return ordersService.createOrder(dto, options);
  }

  public getAllOrders(): Promise<ProductionOrderDetail[]> {
    return ordersService.getAllOrders();
  }

  public getDailyOrdersSummary(options?: {
    page?: number;
    limit?: number;
    date?: string;
    fromDate?: string;
    toDate?: string;
    outcome?: string;
  }): Promise<PaginatedDailyOrdersResult> {
    return ordersService.getDailyOrdersSummary(options);
  }

  public getProductionReport(options?: {
    fromDate?: string;
    toDate?: string;
    outcome?: string;
  }): Promise<ProductionReportResult> {
    return ordersService.getProductionReport(options);
  }

  public getOrderById(id: string): Promise<ProductionOrderDetail | undefined> {
    return ordersService.getOrderById(id);
  }

  public undoOrder(orderId: string, options?: { canUndoDispatch?: boolean }): Promise<boolean> {
    return ordersService.undoOrder(orderId, options);
  }

  // --- DESPACHOS / PEDIDOS ---
  public calculateDispatchNeeds(
    items: Array<{ productId: string; quantity: number }>
  ): Promise<OrderCalculationResult> {
    return dispatchesService.calculateDispatchNeeds(items);
  }

  public createDispatch(dto: CreateDispatchOrderDTO): Promise<DispatchOrderDetail> {
    return dispatchesService.createDispatch(dto);
  }

  public getDailyDispatchesSummary(options?: {
    page?: number;
    limit?: number;
    date?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<PaginatedDailyDispatchesResult> {
    return dispatchesService.getDailyDispatchesSummary(options);
  }

  public undoDispatch(dispatchId: string): Promise<boolean> {
    return dispatchesService.undoDispatch(dispatchId);
  }

  public getDispatchReport(options?: {
    fromDate?: string;
    toDate?: string;
  }): Promise<DispatchReportResult> {
    return dispatchesService.getDispatchReport(options);
  }
}

export const productsService = new ProductsService();
