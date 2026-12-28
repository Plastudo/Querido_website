import { supabase } from '../lib/supabase';
import type { ContractorQuote } from '../types/quoteRequest';

/** `owner`: a conta é a do cliente que fez o pedido. `taken`: está guardada noutra conta. */
export type SavedStatus = 'saved' | 'available' | 'owner' | 'taken' | 'invalid';

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchSavedStatus = (token: string) =>
  call<SavedStatus>('contractor_quote_status', { p_token: token });

export async function saveContractorQuote(token: string): Promise<SavedStatus> {
  const status = await call<SavedStatus>('save_contractor_quote', { p_token: token });
  if (status === 'saved') await supabase.auth.updateUser({ data: { contractor: true } }).catch(() => {});
  return status;
}

export const fetchContractorQuotes = () => call<ContractorQuote[]>('list_contractor_quotes');
