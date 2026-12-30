import { supabase } from '../lib/supabase';
import { t } from '../i18n';

// ─── Tipos públicos ────────────────────────────────────────────────────────────

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  /** Já guardou pelo menos uma proposta como empreiteiro */
  isContractor: boolean;
}

/** A conta foi criada, mas só abre depois de confirmar o email. */
export class ConfirmEmailError extends Error {}

// ─── API pública ──────────────────────────────────────────────────────────────

export async function login({ email, password }: LoginPayload): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(translateError(error.message));
  return toAuthUser(data.user);
}

export async function register({ name, email, password }: RegisterPayload): Promise<AuthUser> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  if (error) throw new Error(translateError(error.message));
  if (!data.session) throw new ConfirmEmailError(t('Confirme o seu email para ativar a conta.'));
  return toAuthUser(data.user);
}

export async function forgotPassword(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) throw new Error(translateError(error.message));
}

export async function logout(): Promise<void> {
  await supabase.auth.signOut();
}

// ─── Utilitários internos ─────────────────────────────────────────────────────

export function toAuthUser(user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null): AuthUser {
  if (!user) throw new Error(t('Utilizador não encontrado.'));
  return {
    id: user.id,
    name: (user.user_metadata?.['name'] as string | undefined) ?? user.email ?? '',
    email: user.email ?? '',
    isContractor: user.user_metadata?.['contractor'] === true,
  };
}

function translateError(msg: string): string {
  if (msg.includes('Invalid login credentials')) return t('Email ou palavra-passe incorretos.');
  if (msg.includes('User already registered'))   return t('Já existe uma conta com este email.');
  if (msg.includes('Password should be'))        return t('A palavra-passe deve ter pelo menos 8 caracteres.');
  if (msg.includes('Unable to validate email'))  return t('Email inválido.');
  return msg;
}
