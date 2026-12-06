import { createContext, useContext } from 'react';
import type { UserPayload } from '../types/index.js';
import type { LoginFormData } from '../validators/schemas.js';

export interface AuthContextType {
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

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser utilizado dentro de un AuthProvider');
  }
  return context;
};
