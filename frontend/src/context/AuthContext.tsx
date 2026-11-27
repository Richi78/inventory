import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserPayload } from '../types/index.js';
import type { LoginFormData } from '../validators/schemas.js';
import { api } from '../services/api.js';

interface AuthContextType {
  user: UserPayload | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  hasPermission: (permission: string) => boolean;
  login: (data: LoginFormData) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  changePassword: (data: { newPassword: string; confirmPassword: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPayload | null>(() => {
    const saved = localStorage.getItem('inventory_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('inventory_token');
  });

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      setToken(null);
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async (data: LoginFormData) => {
    const result = await api.auth.login(data);
    setUser(result.user);
    setToken(result.token);
    localStorage.setItem('inventory_token', result.token);
    localStorage.setItem('inventory_user', JSON.stringify(result.user));
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('inventory_token');
    localStorage.removeItem('inventory_user');
  };

  const refreshUser = async () => {
    try {
      const updatedUser = await api.auth.me();
      setUser(updatedUser);
      localStorage.setItem('inventory_user', JSON.stringify(updatedUser));
    } catch (e) {
      console.error('Error refreshing user profile:', e);
    }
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

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    return Array.isArray(user.permissions) && user.permissions.includes(permission);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isAdmin,
        hasPermission,
        login,
        logout,
        refreshUser,
        changePassword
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
