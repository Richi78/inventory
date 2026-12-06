import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router';
import type { UserPayload } from '../types/index.js';
import type { LoginFormData } from '../validators/schemas.js';
import { api, ApiError } from '../services/api.js';
import { clearClientSessionData } from '../utils/sessionCleanup.js';

interface AuthContextType {
  user: UserPayload | null;
  authLoading: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  hasPermission: (permission: string) => boolean;
  login: (data: LoginFormData) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  changePassword: (data: { newPassword: string; confirmPassword: string }) => Promise<void>;
  permissionNotice: string | null;
  dismissPermissionNotice: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const AUTH_CHANNEL_NAME = 'celiciosa_auth';

function getPermissionSignature(u: UserPayload | null): string {
  if (!u) return '';
  const sortedRoles = [...(u.roleIds || [])].sort().join(',');
  const sortedPerms = [...(u.permissions || [])].sort().join(',');
  return `${u.role}|${u.mustChangePassword}|${sortedRoles}|${sortedPerms}`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  // El usuario y sus permisos viven únicamente en memoria (nunca en localStorage)
  const [user, setUser] = useState<UserPayload | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);

  const userRef = useRef<UserPayload | null>(user);
  const authChannelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const dismissPermissionNotice = useCallback(() => {
    setPermissionNotice(null);
  }, []);

  const syncUserFromServer = useCallback(async (notifyOnChange: boolean) => {
    try {
      const updatedUser = await api.auth.me();
      const prevUser = userRef.current;
      const switchedAccount = Boolean(prevUser && prevUser.id !== updatedUser.id);
      const prevSig = getPermissionSignature(prevUser);
      const nextSig = getPermissionSignature(updatedUser);

      if (switchedAccount) {
        await clearClientSessionData();
      }

      if (prevSig !== nextSig || JSON.stringify(prevUser) !== JSON.stringify(updatedUser)) {
        setUser(updatedUser);
        if (notifyOnChange && !switchedAccount && prevSig && prevSig !== nextSig) {
          setPermissionNotice('Tus roles o permisos de acceso fueron actualizados por el Administrador.');
        }
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await clearClientSessionData();
        setUser(null);
        setPermissionNotice(null);
      } else {
        console.error('Error refreshing user profile:', e);
      }
    }
  }, []);

  const refreshUser = useCallback(async () => {
    await syncUserFromServer(false);
  }, [syncUserFromServer]);

  // Al iniciar la app: limpiar restos previos de localStorage y validar cookie HttpOnly con /api/auth/me
  useEffect(() => {
    try {
      localStorage.removeItem('inventory_token');
      localStorage.removeItem('inventory_user');
    } catch {
      // ignore storage access issues
    }

    let cancelled = false;
    api.auth
      .me()
      .then(freshUser => {
        if (cancelled) return;
        setUser(freshUser);
        setAuthLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setUser(null);
        setAuthLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sincronización entre pestañas con BroadcastChannel (sin usar localStorage) y cierre por 401
  useEffect(() => {
    const handleUnauthorized = () => {
      void clearClientSessionData();
      setUser(null);
      setPermissionNotice(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);

    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      authChannelRef.current = channel;
      channel.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data?.type === 'logout') {
          void clearClientSessionData();
          setUser(null);
          setPermissionNotice(null);
          navigate('/', { replace: true });
        } else if (event.data?.type === 'changed') {
          void syncUserFromServer(false);
        }
      };

      return () => {
        window.removeEventListener('auth:unauthorized', handleUnauthorized);
        channel.close();
        authChannelRef.current = null;
      };
    }

    return () => {
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, [syncUserFromServer, navigate]);

  // Auto-dismiss de la notificación tras 6 segundos
  useEffect(() => {
    if (!permissionNotice) return;
    const timer = setTimeout(() => setPermissionNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [permissionNotice]);

  // Sincronización automática en tiempo real de roles y permisos mientras haya sesión activa
  const activeUserId = user?.id;
  useEffect(() => {
    if (!activeUserId) return;

    const handleStale = () => {
      void syncUserFromServer(true);
    };
    const handleFocus = () => {
      void syncUserFromServer(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncUserFromServer(true);
      }
    };

    window.addEventListener('auth:permissions-stale', handleStale);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncUserFromServer(true);
      }
    }, 45000);

    return () => {
      window.removeEventListener('auth:permissions-stale', handleStale);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [activeUserId, syncUserFromServer]);

  const login = async (data: LoginFormData) => {
    const result = await api.auth.login(data);
    await clearClientSessionData();
    setUser(result.user);
    setPermissionNotice(null);
    authChannelRef.current?.postMessage({ type: 'changed' });
  };

  const logout = async () => {
    try {
      await api.auth.logout();
    } catch {
      // limpiar estado en memoria aunque falle la red
    }
    await clearClientSessionData();
    setUser(null);
    setPermissionNotice(null);
    navigate('/', { replace: true });
    authChannelRef.current?.postMessage({ type: 'logout' });
  };

  const changePassword = async (data: { newPassword: string; confirmPassword: string }) => {
    const result = await api.auth.changePassword(data);
    setUser(result.user);
    authChannelRef.current?.postMessage({ type: 'changed' });
  };

  const isAdmin = user?.role === 'admin';
  const isAuthenticated = Boolean(user);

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
