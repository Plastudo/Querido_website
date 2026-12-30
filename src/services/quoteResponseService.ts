import { supabase } from '../lib/supabase';
import { t } from '../i18n';
import type { QuoteAttachment, QuoteResponse, QuoteResponseInput } from '../types/quoteRequest';

const BUCKET = 'quote-files';
export const MAX_ATTACHMENT_MB = 10;

export type AttachmentError = 'type' | 'size';

/** O servidor volta a limitar o tipo e o tamanho; aqui evita-se enviar o que ele recusaria. */
export async function checkAttachment(file: File): Promise<AttachmentError | null> {
  if (file.size > MAX_ATTACHMENT_MB * 1024 * 1024) return 'size';
  return (await file.slice(0, 1024).text()).includes('%PDF-') ? null : 'type';
}

async function upload(path: string, file: File): Promise<QuoteAttachment> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf' });
  if (error) throw new Error(error.message);
  return { path, name: file.name };
}

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}

// ── Empreiteiro, pelo link ───────────────────────────────────────────────────

export type SubmitStatus = 'sent' | 'limit' | 'invalid' | 'disabled' | 'expired';

/** `attachment` é o ficheiro novo ou, ao corrigir, o que já tinha sido enviado. */
export async function submitQuoteResponse(
  token: string,
  response: QuoteResponseInput,
  attachment: File | QuoteAttachment | null,
): Promise<SubmitStatus> {
  let sent = attachment instanceof File ? null : attachment;
  if (attachment instanceof File) {
    const slot = await call<{ status: 'ready' | SubmitStatus; path: string }>('start_quote_upload', { p_token: token });
    if (slot.status !== 'ready') return slot.status;
    sent = await upload(slot.path, attachment);
  }
  const { status } = await call<{ status: SubmitStatus }>('submit_quote_response', {
    p_token: token, p_response: response, p_attachment: sent,
  });
  return status;
}

// ── Cliente ──────────────────────────────────────────────────────────────────

export async function fetchQuoteResponses(budgetId: string): Promise<QuoteResponse[]> {
  const { data, error } = await supabase
    .from('quote_responses')
    .select('id, link_id, version, content, attachment_path, attachment_name, created_at, link:quote_request_links ( thread_id ), request:quote_requests ( id, version, content )')
    .eq('budget_id', budgetId)
    .order('created_at');
  if (error) throw new Error(error.message);
  return data as unknown as QuoteResponse[];
}

export async function uploadOwnAttachment(file: File): Promise<QuoteAttachment> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error(t('Utilizador não autenticado.'));
  return upload(`${user.id}/${crypto.randomUUID()}.pdf`, file);
}

export async function importQuoteResponse(requestId: string, response: QuoteResponseInput, file: File): Promise<void> {
  const attachment = await uploadOwnAttachment(file);
  try {
    await call('import_quote_response', { p_request_id: requestId, p_response: response, p_attachment: attachment });
  } catch (e) {
    await removeAttachments([attachment.path]);
    throw e;
  }
}

/** Só nas propostas lidas de um PDF; pelo link, é o empreiteiro que indica o IVA. */
export const setQuoteResponseVat = (id: string, vatIncluded: boolean | null, vatRate: number | null): Promise<void> =>
  call('set_quote_response_vat', { p_response_id: id, p_vat_included: vatIncluded, p_vat_rate: vatRate });

/** Apaga a proposta com todas as suas versões. */
export async function deleteQuoteResponses(responses: QuoteResponse[]): Promise<void> {
  await removeAttachments(responses.flatMap(r => r.attachment_path ?? []));
  const { error } = await supabase.from('quote_responses').delete().in('id', responses.map(r => r.id));
  if (error) throw new Error(error.message);
}

export async function removeAttachments(paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths).catch(() => {});
}

/** Descarrega em vez de abrir: o ficheiro vem de fora e o tipo é o que quem o enviou declarou. */
export async function downloadAttachment({ path, name }: QuoteAttachment): Promise<void> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw new Error(error.message);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
