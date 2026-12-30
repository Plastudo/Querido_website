import { supabase } from '../lib/supabase';
import type { PublicQuoteRequest, QuoteContext, QuoteDivision, QuoteRequest } from '../types/quoteRequest';

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export async function fetchQuoteRequests(budgetId: string): Promise<QuoteRequest[]> {
  const { data, error } = await supabase
    .from('quote_requests')
    .select('id, version, content, pdf_downloaded_at, created_at, links:quote_request_links ( *, responses:quote_responses ( created_at ) )')
    .eq('budget_id', budgetId)
    .order('version', { ascending: false })
    .order('created_at', { referencedTable: 'quote_request_links' })
    .order('contractor_name', { referencedTable: 'quote_request_links' });
  if (error) throw new Error(error.message);
  return data as QuoteRequest[];
}

/** O que o pedido levaria se fosse criado agora, a partir do que está gravado. */
export const previewQuoteRequest = (budgetId: string) =>
  call<QuoteDivision[]>('preview_quote_request', { p_budget_id: budgetId });

export const createQuoteRequest = (budgetId: string, title: string, context: QuoteContext) =>
  call<string>('create_quote_request', { p_budget_id: budgetId, p_title: title, p_context: context });

export const createQuoteLink = (requestId: string, contractorName: string) =>
  call<string>('create_quote_link', { p_request_id: requestId, p_contractor_name: contractorName });

/** Cria links da versão nova para empreiteiros a quem já se pediu. */
export const renewQuoteLinks = (requestId: string, threadIds: string[]) =>
  call<void>('renew_quote_links', { p_request_id: requestId, p_thread_ids: threadIds });

export const disableQuoteLink = (linkId: string) =>
  call<void>('disable_quote_link', { p_link_id: linkId });

export const markQuotePdfDownloaded = (requestId: string) =>
  call<void>('mark_quote_pdf_downloaded', { p_request_id: requestId });

export const fetchPublicQuoteRequest = (token: string) =>
  call<PublicQuoteRequest>('get_quote_request', { p_token: token });

export const markQuoteLinkOpened = (token: string) =>
  call<void>('mark_quote_link_opened', { p_token: token });
