import { supabase } from '../lib/supabase';
import type { QuoteResponse, QuoteResponseInput } from '../types/quoteRequest';

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ── Empreiteiro, pelo link ───────────────────────────────────────────────────

export type SubmitStatus = 'sent' | 'limit' | 'invalid' | 'disabled' | 'expired';

export async function submitQuoteResponse(token: string, response: QuoteResponseInput): Promise<SubmitStatus> {
  const { status } = await call<{ status: SubmitStatus }>('submit_quote_response', { p_token: token, p_response: response });
  return status;
}

// ── Cliente ──────────────────────────────────────────────────────────────────

export async function fetchQuoteResponses(budgetId: string): Promise<QuoteResponse[]> {
  const { data, error } = await supabase
    .from('quote_responses')
    .select('id, link_id, version, content, created_at, link:quote_request_links ( thread_id ), request:quote_requests ( id, version, content )')
    .eq('budget_id', budgetId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return data as unknown as QuoteResponse[];
}

export const importQuoteResponse = (requestId: string, response: QuoteResponseInput): Promise<void> =>
  call('import_quote_response', { p_request_id: requestId, p_response: response });

/** Só nas propostas lidas de um PDF; pelo link, é o empreiteiro que indica o IVA. */
export const setQuoteResponseVat = (id: string, vatIncluded: boolean | null, vatRate: number | null): Promise<void> =>
  call('set_quote_response_vat', { p_response_id: id, p_vat_included: vatIncluded, p_vat_rate: vatRate });

/** Apaga a proposta com todas as suas versões. */
export async function deleteQuoteResponses(responses: QuoteResponse[]): Promise<void> {
  const { error } = await supabase.from('quote_responses').delete().in('id', responses.map(r => r.id));
  if (error) throw new Error(error.message);
}
