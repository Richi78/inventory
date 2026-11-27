import { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.js';
import { Navbar, type ActiveTab } from './components/Navbar.js';
import { LoginView } from './components/LoginView.js';
import { ChangePasswordView } from './components/ChangePasswordView.js';
import { InventoryView } from './components/InventoryView.js';
import { ProductsView } from './components/ProductsView.js';
import { DailyOrderView } from './components/DailyOrderView.js';
import { AdminUsersView } from './components/AdminUsersView.js';
import { ItemModal } from './components/ItemModal.js';
import { StockModal } from './components/StockModal.js';
import type { InventoryItem, StockAdjustmentPayload } from './types/index.js';
import type { ItemFormData } from './validators/schemas.js';
import { api } from './services/api.js';

function MainApp() {
  const { isAuthenticated, isAdmin, hasPermission, user } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>('inv');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);

  // Modales de Insumos
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  const [stockModalItem, setStockModalItem] = useState<InventoryItem | null>(null);
  const [stockModalType, setStockModalType] = useState<'in' | 'out'>('in');

  // Ajustar la pestaña por defecto si el usuario no tiene permiso sobre 'inv'
  useEffect(() => {
    if (isAuthenticated) {
      if (activeTab === 'inv' && !hasPermission('inventory:view')) {
        if (hasPermission('products:view')) {
          setActiveTab('prod');
        } else if (hasPermission('orders:view')) {
          setActiveTab('ord');
        } else if (isAdmin) {
          setActiveTab('admin');
        }
      }
    }
  }, [isAuthenticated, user, activeTab, hasPermission, isAdmin]);

  useEffect(() => {
    if (isAuthenticated && hasPermission('inventory:view')) {
      api.items.getAll().then(setInventoryItems).catch(console.error);
    }
  }, [isAuthenticated, refreshTrigger, hasPermission]);

  if (!isAuthenticated) {
    return <LoginView />;
  }

  if (user?.mustChangePassword) {
    return <ChangePasswordView />;
  }

  const canManageInventory = hasPermission('inventory:manage');

  // Handlers para Insumos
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

  // Handlers para Stock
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
      <Navbar activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="main-content">
        {activeTab === 'inv' && hasPermission('inventory:view') && (
          <InventoryView
            onNewItem={handleOpenNewItem}
            onEditItem={handleOpenEditItem}
            onAdjustStock={handleOpenStockAdjust}
            refreshTrigger={refreshTrigger}
          />
        )}

        {activeTab === 'prod' && hasPermission('products:view') && (
          <ProductsView inventoryItems={inventoryItems} />
        )}

        {activeTab === 'ord' && hasPermission('orders:view') && (
          <DailyOrderView onOrderProcessed={handleOrderProcessed} />
        )}

        {activeTab === 'admin' && isAdmin && (
          <AdminUsersView />
        )}
      </main>

      {/* Modal de Crear / Editar Ítem */}
      {isItemModalOpen && canManageInventory && (
        <ItemModal
          item={editingItem}
          onClose={() => setIsItemModalOpen(false)}
          onSave={handleSaveItem}
        />
      )}

      {/* Modal de Compra / Retiro */}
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
