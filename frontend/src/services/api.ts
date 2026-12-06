import type {
  InventoryItem,
  StockAdjustmentPayload,
  UserPayload,
  UserDetail,
  RoleDTO,
  CreateRoleFormData,
  UpdateRoleFormData,
  AppPermission,
  CreateUserFormData,
  UpdateUserFormData,
  ProductDetail,
  ProductFormData,
  ProductionOrderDetail,
  ProductionOrderFormData,
  OrderCalculationResult,
  PaginatedDailyOrdersResult,
  ProductionReportResult,
  DispatchOrderDetail,
  DispatchOrderFormData,
  PaginatedDailyDispatchesResult,
  DispatchReportResult,
  StoredStockItem,
  StoredStockAdjustmentPayload
} from '../types/index.js';
import type { LoginFormData, ItemFormData } from '../validators/schemas.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

export class ApiError extends Error {
  public status: number;
  public details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    cache: 'no-store',
    ...options,
    credentials: 'include',
    headers
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (
      response.status === 401 &&
      !endpoint.includes('/auth/login') &&
      !endpoint.includes('/auth/logout') &&
      !endpoint.includes('/auth/me')
    ) {
      window.dispatchEvent(new Event('auth:unauthorized'));
    }

    if (response.status === 403 && !endpoint.includes('/auth/me')) {
      window.dispatchEvent(new Event('auth:permissions-stale'));
    }

    const message = data?.error || data?.message || `Error ${response.status}: ${response.statusText}`;
    throw new ApiError(message, response.status, data?.details);
  }

  return data;
}

export const api = {
  auth: {
    async login(data: LoginFormData): Promise<{ user: UserPayload }> {
      const idValue = (data as Record<string, unknown>).identifier || (data as Record<string, unknown>).email || (data as Record<string, unknown>).username;
      const res = await request<{ success: boolean; data: { user: UserPayload } }>(
        '/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({
            ...data,
            identifier: idValue,
            email: idValue
          })
        }
      );
      return res.data;
    },

    async logout(): Promise<void> {
      await request<{ success: boolean }>('/auth/logout', {
        method: 'POST'
      });
    },

    async me(): Promise<UserPayload> {
      const res = await request<{ success: boolean; data: UserPayload }>('/auth/me');
      return res.data;
    },

    async changePassword(data: { newPassword: string; confirmPassword: string }): Promise<{ user: UserPayload }> {
      const res = await request<{ success: boolean; data: { user: UserPayload } }>(
        '/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify(data)
        }
      );
      return res.data;
    }
  },

  items: {
    async getAll(filters?: { search?: string; category?: string; status?: string }): Promise<InventoryItem[]> {
      const params = new URLSearchParams();
      if (filters?.search) params.append('search', filters.search);
      if (filters?.category) params.append('category', filters.category);
      if (filters?.status) params.append('status', filters.status);

      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await request<{ success: boolean; data: InventoryItem[] }>(`/items${query}`);
      return res.data;
    },

    async getById(id: string): Promise<InventoryItem> {
      const res = await request<{ success: boolean; data: InventoryItem }>(`/items/${id}`);
      return res.data;
    },

    async create(item: ItemFormData): Promise<InventoryItem> {
      const res = await request<{ success: boolean; data: InventoryItem }>('/items', {
        method: 'POST',
        body: JSON.stringify(item)
      });
      return res.data;
    },

    async update(id: string, item: Partial<ItemFormData>): Promise<InventoryItem> {
      const res = await request<{ success: boolean; data: InventoryItem }>(`/items/${id}`, {
        method: 'PUT',
        body: JSON.stringify(item)
      });
      return res.data;
    },

    async adjustStock(id: string, payload: StockAdjustmentPayload): Promise<InventoryItem> {
      const res = await request<{ success: boolean; data: InventoryItem }>(`/items/${id}/adjust`, {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      return res.data;
    },

    async delete(id: string): Promise<void> {
      await request<{ success: boolean }>(`/items/${id}`, {
        method: 'DELETE'
      });
    }
  },

  products: {
    async getAll(): Promise<ProductDetail[]> {
      const res = await request<{ success: boolean; data: ProductDetail[] }>('/products');
      return res.data;
    },

    async getById(id: string): Promise<ProductDetail> {
      const res = await request<{ success: boolean; data: ProductDetail }>(`/products/${id}`);
      return res.data;
    },

    async create(data: ProductFormData): Promise<ProductDetail> {
      const res = await request<{ success: boolean; data: ProductDetail }>('/products', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async update(id: string, data: Partial<ProductFormData>): Promise<ProductDetail> {
      const res = await request<{ success: boolean; data: ProductDetail }>(`/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async delete(id: string): Promise<void> {
      await request<{ success: boolean }>(`/products/${id}`, {
        method: 'DELETE'
      });
    }
  },

  orders: {
    async getAll(): Promise<ProductionOrderDetail[]> {
      const res = await request<{ success: boolean; data: ProductionOrderDetail[] }>('/orders');
      return res.data;
    },

    async getDailySummary(params?: {
      page?: number;
      limit?: number;
      date?: string;
      fromDate?: string;
      toDate?: string;
      outcome?: string;
    }): Promise<PaginatedDailyOrdersResult> {
      const qs = new URLSearchParams();
      if (params?.page) qs.append('page', String(params.page));
      if (params?.limit) qs.append('limit', String(params.limit));
      if (params?.date) qs.append('date', params.date);
      if (params?.fromDate) qs.append('fromDate', params.fromDate);
      if (params?.toDate) qs.append('toDate', params.toDate);
      if (params?.outcome) qs.append('outcome', params.outcome);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request<{ success: boolean; data: PaginatedDailyOrdersResult }>(
        `/orders/daily${query}`
      );
      return res.data;
    },

    async getReport(params?: {
      fromDate?: string;
      toDate?: string;
      outcome?: string;
    }): Promise<ProductionReportResult> {
      const qs = new URLSearchParams();
      if (params?.fromDate) qs.append('fromDate', params.fromDate);
      if (params?.toDate) qs.append('toDate', params.toDate);
      if (params?.outcome) qs.append('outcome', params.outcome);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request<{ success: boolean; data: ProductionReportResult }>(
        `/orders/report${query}`
      );
      return res.data;
    },

    async calculate(items: Array<{ productId: string; recipesCount: number }>): Promise<OrderCalculationResult> {
      const res = await request<{ success: boolean; data: OrderCalculationResult }>('/orders/calculate', {
        method: 'POST',
        body: JSON.stringify({ items })
      });
      return res.data;
    },

    async create(data: ProductionOrderFormData): Promise<ProductionOrderDetail> {
      const res = await request<{ success: boolean; data: ProductionOrderDetail }>('/orders', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async undo(id: string): Promise<void> {
      await request<{ success: boolean }>(`/orders/${id}/undo`, {
        method: 'DELETE'
      });
    }
  },

  dispatches: {
    async calculate(items: Array<{ productId: string; quantity: number }>): Promise<OrderCalculationResult> {
      const res = await request<{ success: boolean; data: OrderCalculationResult }>('/dispatches/calculate', {
        method: 'POST',
        body: JSON.stringify({ items })
      });
      return res.data;
    },

    async create(data: DispatchOrderFormData): Promise<DispatchOrderDetail> {
      const res = await request<{ success: boolean; data: DispatchOrderDetail }>('/dispatches', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async getDailySummary(params?: {
      page?: number;
      limit?: number;
      date?: string;
      fromDate?: string;
      toDate?: string;
    }): Promise<PaginatedDailyDispatchesResult> {
      const qs = new URLSearchParams();
      if (params?.page) qs.append('page', String(params.page));
      if (params?.limit) qs.append('limit', String(params.limit));
      if (params?.date) qs.append('date', params.date);
      if (params?.fromDate) qs.append('fromDate', params.fromDate);
      if (params?.toDate) qs.append('toDate', params.toDate);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request<{ success: boolean; data: PaginatedDailyDispatchesResult }>(
        `/dispatches/daily${query}`
      );
      return res.data;
    },

    async getReport(params?: { fromDate?: string; toDate?: string }): Promise<DispatchReportResult> {
      const qs = new URLSearchParams();
      if (params?.fromDate) qs.append('fromDate', params.fromDate);
      if (params?.toDate) qs.append('toDate', params.toDate);
      const query = qs.toString() ? `?${qs.toString()}` : '';
      const res = await request<{ success: boolean; data: DispatchReportResult }>(
        `/dispatches/report${query}`
      );
      return res.data;
    },

    async undo(id: string): Promise<void> {
      await request<{ success: boolean }>(`/dispatches/${id}/undo`, {
        method: 'DELETE'
      });
    }
  },

  storedStock: {
    async getAll(): Promise<StoredStockItem[]> {
      const res = await request<{ success: boolean; data: StoredStockItem[] }>('/stored-stock');
      return res.data;
    },

    async adjust(id: string, payload: StoredStockAdjustmentPayload): Promise<StoredStockItem> {
      const res = await request<{ success: boolean; data: StoredStockItem }>(
        `/stored-stock/${id}/adjust`,
        {
          method: 'POST',
          body: JSON.stringify(payload)
        }
      );
      return res.data;
    }
  },

  users: {
    async getAll(): Promise<UserDetail[]> {
      const res = await request<{ success: boolean; data: UserDetail[] }>('/auth/users');
      return res.data;
    },

    async getPermissions(): Promise<AppPermission[]> {
      const res = await request<{ success: boolean; data: AppPermission[] }>('/auth/permissions');
      return res.data;
    },

    async create(data: CreateUserFormData): Promise<UserDetail> {
      const res = await request<{ success: boolean; data: UserDetail }>('/auth/users', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async update(id: string, data: UpdateUserFormData): Promise<UserDetail> {
      const res = await request<{ success: boolean; data: UserDetail }>(`/auth/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async delete(id: string): Promise<void> {
      await request<{ success: boolean }>(`/auth/users/${id}`, {
        method: 'DELETE'
      });
    },

    async resetPassword(id: string): Promise<UserDetail> {
      const res = await request<{ success: boolean; message: string; data: UserDetail }>(
        `/auth/users/${id}/reset-password`,
        {
          method: 'POST'
        }
      );
      return res.data;
    }
  },

  roles: {
    async getAll(): Promise<RoleDTO[]> {
      const res = await request<{ success: boolean; data: RoleDTO[] }>('/auth/roles');
      return res.data;
    },

    async create(data: CreateRoleFormData): Promise<RoleDTO> {
      const res = await request<{ success: boolean; data: RoleDTO }>('/auth/roles', {
        method: 'POST',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async update(id: string, data: UpdateRoleFormData): Promise<RoleDTO> {
      const res = await request<{ success: boolean; data: RoleDTO }>(`/auth/roles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      return res.data;
    },

    async delete(id: string): Promise<void> {
      await request<{ success: boolean }>(`/auth/roles/${id}`, {
        method: 'DELETE'
      });
    }
  }
};
