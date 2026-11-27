import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import type { UserPayload } from '../types/index.js';
import type { LoginFormData } from '../validators/schemas.js';
import { api } from '../services/api.js';

interface AuthContextType {
  user: UserPayload | null;
  token: string | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  hasPermission: (permission: string) => boolean;
  login: (data: LoginFormData) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  changePassword: (data: { newPassword: string; confirmPassword: string }) => Promise<void>;
  permissionNotice: string | null;
  dismissPermissionNotice: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function getPermissionSignature(u: UserPayload | null): string {
  if (!u) return '';
  const sortedRoles = [...(u.roleIds || [])].sort().join(',');
  const sortedPerms = [...(u.permissions || [])].sort().join(',');
  return `${u.role}|${u.mustChangePassword}|${sortedRoles}|${sortedPerms}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPayload | null>(() => {
    const saved = localStorage.getItem('inventory_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('inventory_token');
  });

  const [authLoading, setAuthLoading] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('inventory_token') && !localStorage.getItem('inventory_user'));
  });

  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const userRef = useRef<UserPayload | null>(user);
  userRef.current = user;

  const dismissPermissionNotice = useCallback(() => {
    setPermissionNotice(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setToken(null);
      setPermissionNotice(null);
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const syncUserFromServer = useCallback(async (notifyOnChange: boolean) => {
    if (!localStorage.getItem('inventory_token')) return;
    try {
      const updatedUser = await api.auth.me();
      const prevSig = getPermissionSignature(userRef.current);
      const nextSig = getPermissionSignature(updatedUser);

      if (prevSig !== nextSig || JSON.stringify(userRef.current) !== JSON.stringify(updatedUser)) {
        setUser(updatedUser);
        localStorage.setItem('inventory_user', JSON.stringify(updatedUser));

        if (notifyOnChange && prevSig && prevSig !== nextSig) {
          setPermissionNotice('Tus roles o permisos de acceso fueron actualizados por el Administrador.');
        }
      }
    } catch (e) {
      console.error('Error refreshing user profile:', e);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    await syncUserFromServer(false);
  }, [syncUserFromServer]);

  // Auto-dismiss de la notificación tras 6 segundos
  useEffect(() => {
    if (!permissionNotice) return;
    const timer = setTimeout(() => setPermissionNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [permissionNotice]);

  // Sincronización automática en tiempo real de roles y permisos mientras el usuario está logueado
  useEffect(() => {
    if (!token) return;

    // 1. Al cargar o recargar la página (F5), obtener permisos frescos inmediatamente
    syncUserFromServer(false);

    // 2. Si una acción falla con 403 porque cambiaron sus permisos, resincronizar la UI de inmediato
    const handleStale = () => syncUserFromServer(true);
    window.addEventListener('auth:permissions-stale', handleStale);

    // 3. Al volver a enfocar la ventana o pestaña del navegador
    const handleFocus = () => syncUserFromServer(true);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncUserFromServer(true);
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    // 4. Sincronización entre pestañas abiertas del mismo navegador
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'inventory_user') {
        setUser(e.newValue ? JSON.parse(e.newValue) : null);
      } else if (e.key === 'inventory_token') {
        setToken(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);

    // 5. Polling ligero cada 8 segundos mientras la pestaña esté visible
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncUserFromServer(true);
      }
    }, 8000);

    return () => {
      window.removeEventListener('auth:permissions-stale', handleStale);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('storage', handleStorage);
      clearInterval(interval);
    };
  }, [token, syncUserFromServer]);

  const login = async (data: LoginFormData) => {
    const result = await api.auth.login(data);
    setUser(result.user);
    setToken(result.token);
    setPermissionNotice(null);
    localStorage.setItem('inventory_token', result.token);
    localStorage.setItem('inventory_user', JSON.stringify(result.user));
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    setPermissionNotice(null);
    localStorage.removeItem('inventory_token');
    localStorage.removeItem('inventory_user');
  };

  const changePassword = async (data: { newPassword: string; confirmPassword: string }) => {
    const result = await api.auth.changePassword(data);
    setUser(result.user);
    setToken(result.token);
    localStorage.setItem('inventory_token', result.token);
    localStorage.setItem('inventory_user', JSON.stringify(result.user));
  };

  const isAdmin = user?.role === 'admin';
  const isAuthenticated = Boolean(user && token);

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false;
      if (user.role === 'admin') return true;
      return Array.isArray(user.permissions) && user.permissions.includes(permission);
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authLoading,
        isAuthenticated,
        isAdmin,
        hasPermission,
        login,
        logout,
        refreshUser,
        changePassword,
        permissionNotice,
        dismissPermissionNotice
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
