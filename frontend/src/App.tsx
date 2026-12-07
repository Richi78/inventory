import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router';
import { AuthProvider } from './context/AuthContext.js';
import { useAuth } from './context/useAuth.js';
import { Navbar } from './components/Navbar.js';
import { LoginView } from './components/LoginView.js';
import { ChangePasswordView } from './components/ChangePasswordView.js';
import { PastryLoading } from './components/PastryLoading.js';
const InventoryView = lazy(() =>
  import('./components/InventoryView.js').then(m => ({ default: m.InventoryView }))
);
const StoredStockView = lazy(() =>
  import('./components/StoredStockView.js').then(m => ({ default: m.StoredStockView }))
);
const ProductsView = lazy(() =>
  import('./components/ProductsView.js').then(m => ({ default: m.ProductsView }))
);
const ProductDetailView = lazy(() =>
  import('./components/ProductDetailView.js').then(m => ({ default: m.ProductDetailView }))
);
const DailyOrderView = lazy(() =>
  import('./components/DailyOrderView.js').then(m => ({ default: m.DailyOrderView }))
);
const DispatchView = lazy(() =>
  import('./components/DispatchView.js').then(m => ({ default: m.DispatchView }))
);
const ProductionReportView = lazy(() =>
  import('./components/ProductionReportView.js').then(m => ({ default: m.ProductionReportView }))
);
const AdminUsersView = lazy(() =>
  import('./components/AdminUsersView.js').then(m => ({ default: m.AdminUsersView }))
);
import { IconAdmin, IconClose } from './components/Icons.js';
import { useInventoryStore } from './stores/inventoryStore.js';
import { useStoredStockStore } from './stores/storedStockStore.js';
import { useProductsStore } from './stores/productsStore.js';
import { useOrderDraftStore } from './stores/orderDraftStore.js';
import { useDispatchDraftStore } from './stores/dispatchDraftStore.js';

interface PermissionRouteProps {
  allowed: boolean;
  fallbackPath: string;
  children: ReactNode;
}

function PermissionRoute({ allowed, fallbackPath, children }: PermissionRouteProps) {
  if (!allowed) {
    return <Navigate to={fallbackPath} replace />;
  }
  return <>{children}</>;
}

function MainApp() {
  const {
    authLoading,
    isAuthenticated,
    isAdmin,
    hasPermission,
    user,
    permissionNotice,
    dismissPermissionNotice
  } = useAuth();

  const canViewInventory = hasPermission('inventory:view');
  const canViewProducts = hasPermission('products:view');
  const canManageProducts = hasPermission('products:manage');
  const canViewOrders = hasPermission('orders:view');
  const canViewDispatches = hasPermission('dispatch:view');
  const canViewProduction = hasPermission('production:view');

  const firstAllowedPath: string | null = canViewInventory
    ? '/inventario'
    : canViewProducts
    ? '/productos'
    : canViewOrders
    ? '/orden-del-dia'
    : canViewDispatches
    ? '/despachos'
    : canViewProduction
    ? '/produccion'
    : isAdmin
    ? '/admin'
    : null;

  // Limpiar stores en memoria al cerrar sesión o cambiar de usuario
  const activeUserId = user?.id ?? null;
  useEffect(() => {
    if (!isAuthenticated) {
      useInventoryStore.getState().reset();
      useStoredStockStore.getState().reset();
      useProductsStore.getState().reset();
      useOrderDraftStore.getState().resetAll();
      useDispatchDraftStore.getState().resetAll();
    }
  }, [isAuthenticated, activeUserId]);

  // Precargar inventario y stock almacenado una sola vez por sesión según permisos
  const mustChangePassword = Boolean(user?.mustChangePassword);
  useEffect(() => {
    if (!isAuthenticated || mustChangePassword) return;
    if (canViewInventory || canManageProducts) {
      void useInventoryStore.getState().fetchItems();
    }
    if (canViewInventory || canViewProducts || canManageProducts) {
      void useStoredStockStore.getState().fetchStoredStock();
    }
  }, [isAuthenticated, mustChangePassword, canViewInventory, canViewProducts, canManageProducts, activeUserId]);

  if (authLoading) {
    return (
      <div className="login-container">
        <div style={{ inlineSize: '100%', maxInlineSize: '430px' }}>
          <PastryLoading
            message="Verificando sesión del taller..."
            subtitle="Preparando tu espacio de trabajo"
          />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginView />;
  }

  if (user?.mustChangePassword) {
    return <ChangePasswordView />;
  }

  return (
    <div className="app-shell">
      <Navbar homePath={firstAllowedPath ?? '/'} />

      <main className="main-content">
        {permissionNotice && (
          <div className="info-banner" role="status" style={{ marginBottom: '1rem', alignItems: 'center' }}>
            <IconAdmin size={17} />
            <span style={{ flex: 1, fontWeight: 500 }}>{permissionNotice}</span>
            <button
              type="button"
              className="sec icon-only"
              style={{ border: 'none', background: 'transparent', minBlockSize: '24px', padding: '0.15rem' }}
              onClick={dismissPermissionNotice}
              aria-label="Cerrar aviso de permisos"
            >
              <IconClose size={14} />
            </button>
          </div>
        )}

        {firstAllowedPath === null ? (
          <div className="empty-state">
            <h3>Sin módulos habilitados</h3>
            <p className="m" style={{ marginTop: '0.45rem' }}>
              Tu cuenta no tiene permisos de visualización asignados en este momento. Solicita acceso al Administrador.
            </p>
          </div>
        ) : (
          <Suspense fallback={<PastryLoading message="Cargando vista..." />}>
            <Routes>
            <Route path="/" element={<Navigate to={firstAllowedPath} replace />} />

            <Route
              path="/inventario"
              element={
                <PermissionRoute allowed={canViewInventory} fallbackPath={firstAllowedPath}>
                  <InventoryView />
                </PermissionRoute>
              }
            />

            <Route
              path="/stock-almacenado"
              element={
                <PermissionRoute allowed={canViewInventory} fallbackPath={firstAllowedPath}>
                  <StoredStockView />
                </PermissionRoute>
              }
            />

            <Route
              path="/productos"
              element={
                <PermissionRoute allowed={canViewProducts} fallbackPath={firstAllowedPath}>
                  <ProductsView />
                </PermissionRoute>
              }
            />

            <Route
              path="/productos/:id"
              element={
                <PermissionRoute allowed={canViewProducts} fallbackPath={firstAllowedPath}>
                  <ProductDetailView />
                </PermissionRoute>
              }
            />

            <Route
              path="/orden-del-dia"
              element={
                <PermissionRoute allowed={canViewOrders} fallbackPath={firstAllowedPath}>
                  <DailyOrderView />
                </PermissionRoute>
              }
            />

            <Route
              path="/despachos"
              element={
                <PermissionRoute allowed={canViewDispatches} fallbackPath={firstAllowedPath}>
                  <DispatchView />
                </PermissionRoute>
              }
            />

            <Route
              path="/produccion"
              element={
                <PermissionRoute allowed={canViewProduction} fallbackPath={firstAllowedPath}>
                  <ProductionReportView />
                </PermissionRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <PermissionRoute allowed={isAdmin} fallbackPath={firstAllowedPath}>
                  <AdminUsersView />
                </PermissionRoute>
              }
            />

            <Route path="*" element={<Navigate to={firstAllowedPath} replace />} />
            </Routes>
          </Suspense>
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
