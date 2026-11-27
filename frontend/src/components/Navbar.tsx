import React from 'react';
import { useAuth } from '../context/AuthContext.js';

export type ActiveTab = 'inv' | 'prod' | 'ord' | 'admin';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onSelectTab }) => {
  const { user, isAdmin, hasPermission, logout } = useAuth();

  return (
    <header className="navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <h1>🧁 Inventario del taller <small>· Celiciosa</small></h1>

        {user && (
          <nav style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {hasPermission('inventory:view') && (
              <button
                type="button"
                className={activeTab === 'inv' ? 'pri' : 'sec'}
                onClick={() => onSelectTab('inv')}
              >
                Inventario actual
              </button>
            )}

            {hasPermission('products:view') && (
              <button
                type="button"
                className={activeTab === 'prod' ? 'pri' : 'sec'}
                onClick={() => onSelectTab('prod')}
              >
                Productos (Recetas)
              </button>
            )}

            {hasPermission('orders:view') && (
              <button
                type="button"
                className={activeTab === 'ord' ? 'pri' : 'sec'}
                onClick={() => onSelectTab('ord')}
              >
                Orden del día
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                className={activeTab === 'admin' ? 'pri' : 'sec'}
                onClick={() => onSelectTab('admin')}
                style={{ fontWeight: 600 }}
              >
                👑 Panel de Control
              </button>
            )}
          </nav>
        )}
      </div>

      {user && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span className={`user-badge ${isAdmin ? 'admin' : 'user'}`}>
            {isAdmin ? '👑 Administrador' : '👤 Operador'}
          </span>
          <span className="m" style={{ fontSize: '13px' }}>
            {user.name}
          </span>
          <button className="sec" onClick={logout} title="Cerrar sesión">
            Salir
          </button>
        </div>
      )}
    </header>
  );
};
