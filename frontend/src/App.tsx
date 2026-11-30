import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.js';
import { Navbar, type ActiveTab } from './components/Navbar.js';
import { LoginView } from './components/LoginView.js';
import { ChangePasswordView } from './components/ChangePasswordView.js';
import { InventoryView } from './components/InventoryView.js';
import { ProductsView } from './components/ProductsView.js';
import { DailyOrderView } from './components/DailyOrderView.js';
import { ProductionReportView } from './components/ProductionReportView.js';
import { AdminUsersView } from './components/AdminUsersView.js';
import { ItemModal } from './components/ItemModal.js';
import { StockModal } from './components/StockModal.js';
import { PastryLoading } from './components/PastryLoading.js';
import { IconAdmin, IconClose } from './components/Icons.js';
import type { InventoryItem, StockAdjustmentPayload } from './types/index.js';
import type { ItemFormData } from './validators/schemas.js';
import { api } from './services/api.js';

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('inv');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);

  // Modales de Insumos
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [stockModalItem, setStockModalItem] = useState<InventoryItem | null>(null);
  const [stockModalType, setStockModalType] = useState<'in' | 'out'>('in');

  const canViewInventory = hasPermission('inventory:view');
  const canViewProducts = hasPermission('products:view');
  const canViewOrders = hasPermission('orders:view');
  const canViewProduction = hasPermission('production:view');

  const canViewTab = (tab: ActiveTab): boolean => {
    if (tab === 'inv') return canViewInventory;
    if (tab === 'prod') return canViewProducts;
    if (tab === 'ord') return canViewOrders;
    if (tab === 'rep') return canViewProduction;
    if (tab === 'admin') return isAdmin;
    return false;
  };

  const firstAllowedTab: ActiveTab | null = canViewInventory
    ? 'inv'
    : canViewProducts
    ? 'prod'
    : canViewOrders
    ? 'ord'
    : canViewProduction
    ? 'rep'
    : isAdmin
    ? 'admin'
    : null;

  const currentTab = canViewTab(activeTab) ? activeTab : firstAllowedTab;

  useEffect(() => {
    if (isAuthenticated && canViewInventory) {
      api.items.getAll().then(setInventoryItems).catch(console.error);
    }
  }, [isAuthenticated, refreshTrigger, canViewInventory]);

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

  const canManageInventory = hasPermission('inventory:manage');

  const handleOpenNewItem = () => {
    if (!canManageInventory) return;
    setEditingItem(null);
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    if (!canManageInventory) return;
    setEditingItem(item);
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (data: ItemFormData) => {
    if (editingItem) {
      await api.items.update(editingItem.id, data);
    } else {
      await api.items.create(data);
    }
    setRefreshTrigger(prev => prev + 1);
  };

  const handleOpenStockAdjust = (item: InventoryItem, type: 'in' | 'out') => {
    setStockModalItem(item);
    setStockModalType(type);
  };

  const handleConfirmStockAdjust = async (payload: StockAdjustmentPayload) => {
    if (!stockModalItem) return;
    await api.items.adjustStock(stockModalItem.id, payload);
    setRefreshTrigger(prev => prev + 1);
  };

  const handleOrderProcessed = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  return (
    <div className="app-shell">
      <Navbar activeTab={currentTab ?? 'inv'} onSelectTab={setActiveTab} />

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

        {currentTab === null ? (
          <div className="empty-state">
            <h3>Sin módulos habilitados</h3>
            <p className="m" style={{ marginTop: '0.45rem' }}>
              Tu cuenta no tiene permisos de visualización asignados en este momento. Solicita acceso al Administrador.
            </p>
          </div>
        ) : (
          <>
            {currentTab === 'inv' && canViewInventory && (
              <InventoryView
                onNewItem={handleOpenNewItem}
                onEditItem={handleOpenEditItem}
                onAdjustStock={handleOpenStockAdjust}
                refreshTrigger={refreshTrigger}
              />
            )}

            {currentTab === 'prod' && canViewProducts && (
              <ProductsView inventoryItems={inventoryItems} />
            )}

            {currentTab === 'ord' && canViewOrders && (
              <DailyOrderView onOrderProcessed={handleOrderProcessed} />
            )}

            {currentTab === 'rep' && canViewProduction && (
              <ProductionReportView />
            )}

            {currentTab === 'admin' && isAdmin && (
              <AdminUsersView />
            )}
          </>
        )}
      </main>

      {isItemModalOpen && canManageInventory && (
        <ItemModal
          item={editingItem}
          onClose={() => setIsItemModalOpen(false)}
          onSave={handleSaveItem}
        />
      )}

      {stockModalItem && (
        <StockModal
          item={stockModalItem}
          type={stockModalType}
          onClose={() => setStockModalItem(null)}
          onConfirm={handleConfirmStockAdjust}
        />
      )}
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
