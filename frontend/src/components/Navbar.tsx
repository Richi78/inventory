import React, { useState, useEffect, useLayoutEffect, useRef, useId, useCallback } from 'react';
import { useAuth } from '../context/AuthContext.js';
import {
  IconInventory,
  IconRecipes,
  IconOrders,
  IconReport,
  IconAdmin,
  IconLogout,
  IconSun,
  IconMoon,
  IconMenu
} from './Icons.js';

export type ActiveTab = 'inv' | 'prod' | 'ord' | 'rep' | 'admin';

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
  const [isWide, setIsWide] = useState(true);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  const navMenuId = useId();
  const headerRef = useRef<HTMLElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const navMenuRef = useRef<HTMLDivElement>(null);
  const failedAtWidthRef = useRef<number>(0);

  const permissionsKey = (user?.permissions ?? []).join(',');

  const supportsPopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  const syncPopoverState = useCallback(
    (wide: boolean, wasOpen: boolean) => {
      const navEl = navMenuRef.current;
      if (!navEl) return;

      if (supportsPopover) {
        if (wide) {
          navEl.removeAttribute('popover');
        } else {
          navEl.setAttribute('popover', 'auto');
          if (wasOpen && typeof navEl.showPopover === 'function') {
            try {
              navEl.showPopover();
            } catch {
              // ignore if already open or detached
            }
          }
        }
      } else if (wide) {
        setFallbackOpen(false);
      }
    },
    [supportsPopover]
  );

  const measureLayout = useCallback(() => {
    const header = headerRef.current;
    const inner = innerRef.current;
    const navEl = navMenuRef.current;
    if (!header || !inner || !navEl) return;

    const wasOpen = supportsPopover && navEl.matches(':popover-open');

    header.classList.add('is-measuring', 'is-wide');
    if (supportsPopover) {
      navEl.removeAttribute('popover');
    }

    const fits = inner.scrollWidth <= inner.clientWidth;
    if (fits) {
      failedAtWidthRef.current = 0;
    } else {
      failedAtWidthRef.current = header.clientWidth;
      header.classList.remove('is-wide');
    }

    syncPopoverState(fits, wasOpen && !fits);
    setIsWide(fits);

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  }, [supportsPopover, syncPopoverState]);

  useLayoutEffect(() => {
    failedAtWidthRef.current = 0;
    measureLayout();
  }, [measureLayout, user?.id, user?.name, user?.role, isAdmin, permissionsKey]);

  useEffect(() => {
    const header = headerRef.current;
    const navEl = navMenuRef.current;
    if (!header) return;

    const observer = new ResizeObserver(() => {
      if (header.classList.contains('is-wide') || header.clientWidth > failedAtWidthRef.current) {
        measureLayout();
      }
    });

    observer.observe(header);
    if (navEl) {
      observer.observe(navEl);
    }
    document.fonts?.ready.then(() => {
      measureLayout();
    });

    return () => observer.disconnect();
  }, [measureLayout]);

  const handleSelectNavTab = (tab: ActiveTab) => {
    onSelectTab(tab);
    if (!isWide) {
      if (supportsPopover && typeof navMenuRef.current?.hidePopover === 'function') {
        try {
          navMenuRef.current.hidePopover();
        } catch {
          // ignore if closed
        }
      } else {
        setFallbackOpen(false);
      }
    }
  };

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
    <header
      ref={headerRef}
      className={`navbar site-header${isWide ? ' is-wide' : ''}`}
    >
      <div ref={innerRef} className="navbar-inner">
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
          <nav className="site-nav" aria-label="Navegación principal">
            <button
              type="button"
              className="sec nav-menu-btn"
              popoverTarget={supportsPopover ? navMenuId : undefined}
              popoverTargetAction={supportsPopover ? 'toggle' : undefined}
              aria-controls={navMenuId}
              aria-expanded={!supportsPopover ? fallbackOpen : undefined}
              onClick={!supportsPopover ? () => setFallbackOpen(prev => !prev) : undefined}
            >
              <IconMenu size={16} />
              <span>Menú</span>
            </button>

            <div
              ref={navMenuRef}
              id={navMenuId}
              className={`nav-pills${!isWide && !supportsPopover && fallbackOpen ? ' is-open-fallback' : ''}`}
            >
              {hasPermission('inventory:view') && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'inv' ? 'page' : undefined}
                  onClick={() => handleSelectNavTab('inv')}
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
                  onClick={() => handleSelectNavTab('prod')}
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
                  onClick={() => handleSelectNavTab('ord')}
                >
                  <IconOrders size={16} />
                  <span>Orden del día</span>
                </button>
              )}

              {hasPermission('production:view') && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'rep' ? 'page' : undefined}
                  onClick={() => handleSelectNavTab('rep')}
                >
                  <IconReport size={16} />
                  <span>Producción</span>
                </button>
              )}

              {isAdmin && (
                <button
                  type="button"
                  className="nav-tab"
                  aria-current={activeTab === 'admin' ? 'page' : undefined}
                  onClick={() => handleSelectNavTab('admin')}
                >
                  <IconAdmin size={16} />
                  <span>Panel de Control</span>
                </button>
              )}
            </div>
          </nav>
        )}

        {user && (
          <div className="navbar-user-group">
            <div className="user-pill">
              <div className={`avatar-circle ${isAdmin ? 'admin' : ''}`} aria-hidden="true">
                {getInitials(user.name)}
              </div>
              <div className="user-pill-info">
                <span className="user-pill-name">{user.name}</span>
                <span className="m user-pill-role">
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
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              style={{ fontSize: '0.85rem', padding: '0.45rem 0.7rem' }}
            >
              <IconLogout />
              <span className="logout-label">Salir</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
