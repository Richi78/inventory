import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.js';
import {
  IconInventory,
  IconRecipes,
  IconOrders,
  IconAdmin,
  IconLogout,
  IconSun,
  IconMoon
} from './Icons.js';

export type ActiveTab = 'inv' | 'prod' | 'ord' | 'admin';

interface NavbarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getEffectiveScheme(): 'light' | 'dark' {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const content = meta?.getAttribute('content');
  if (content === 'dark') return 'dark';
  if (content === 'light') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onSelectTab }) => {
  const { user, isAdmin, hasPermission, logout } = useAuth();
  const [renderedScheme, setRenderedScheme] = useState<'light' | 'dark'>(() => getEffectiveScheme());

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const syncScheme = () => setRenderedScheme(getEffectiveScheme());

    mq.addEventListener('change', syncScheme);
    window.addEventListener('storage', (e) => {
      if (e.key === 'color-scheme') {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) {
          meta.setAttribute('content', e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark');
        }
        syncScheme();
      }
    });

    return () => mq.removeEventListener('change', syncScheme);
  }, []);

  // Two-state theme toggle per dark-mode-toggle guide:
  // Target = opposite of currently rendered scheme; remove override if returning to system default
  const handleToggleTheme = () => {
    const current = getEffectiveScheme();
    const target: 'light' | 'dark' = current === 'dark' ? 'light' : 'dark';
    const system: 'light' | 'dark' = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="color-scheme"]');

    try {
      if (target === system) {
        localStorage.removeItem('color-scheme');
        meta?.setAttribute('content', 'light dark');
      } else {
        localStorage.setItem('color-scheme', target);
        meta?.setAttribute('content', target);
      }
    } catch {
      meta?.setAttribute('content', target);
    }

    setRenderedScheme(target);
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
          <div className="brand-lockup">
            <div className="brand-emblem" aria-hidden="true">
              🧁
            </div>
            <div>
              <div className="brand-title">Celiciosa</div>
              <div className="brand-subtitle">Gestión del Taller</div>
            </div>
          </div>

          {user && (
            <nav className="nav-pills" aria-label="Navegación principal">
              {hasPermission('inventory:view') && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'inv' ? 'page' : undefined}
                  onClick={() => onSelectTab('inv')}
                >
                  <IconInventory size={16} />
                  <span>Inventario</span>
                </button>
              )}

              {hasPermission('products:view') && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'prod' ? 'page' : undefined}
                  onClick={() => onSelectTab('prod')}
                >
                  <IconRecipes size={16} />
                  <span>Recetas</span>
                </button>
              )}

              {hasPermission('orders:view') && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'ord' ? 'page' : undefined}
                  onClick={() => onSelectTab('ord')}
                >
                  <IconOrders size={16} />
                  <span>Orden del día</span>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'admin' ? 'page' : undefined}
                  onClick={() => onSelectTab('admin')}
                >
                  <IconAdmin size={16} />
                  <span>Panel de Control</span>
                </button>
              )}
            </nav>
          )}
        </div>

        {user && (
          <div className="navbar-user-group">
            <div className="user-pill">
              <div className={`avatar-circle ${isAdmin ? 'admin' : ''}`} aria-hidden="true">
                {getInitials(user.name)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 600 }}>{user.name}</span>
                <span className="m" style={{ fontSize: '0.7rem' }}>
                  @{user.username} · {isAdmin ? 'Admin' : user.roleNames?.[0] || 'Operador'}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="sec icon-only"
              onClick={handleToggleTheme}
              aria-label={renderedScheme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              title={renderedScheme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
            >
              {renderedScheme === 'dark' ? <IconSun /> : <IconMoon />}
            </button>

            <button
              type="button"
              className="sec"
              onClick={logout}
              title="Cerrar sesión"
              style={{ fontSize: '0.85rem', padding: '0.45rem 0.75rem' }}
            >
              <IconLogout />
              <span>Salir</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
