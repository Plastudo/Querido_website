import { createContext, useContext } from 'react';
import type { AuthUser } from '../services/authService';

export type AuthMode = 'login' | 'register' | 'forgot-password';

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isInitializing: boolean;

  isModalOpen: boolean;
  modalMode: AuthMode;
  openAuthModal: (mode?: AuthMode, pendingAction?: (() => void) | null) => void;
  closeAuthModal: () => void;
  setModalMode: (mode: AuthMode) => void;

  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  forgotPassword: (email: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return ctx;
}
