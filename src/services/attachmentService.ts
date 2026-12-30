import { supabase } from '../lib/supabase';
import { t } from '../i18n';
import type { Attachment } from '../types/questionnaire';

const BUCKET = 'quote-files';
export const MAX_ATTACHMENT_MB = 10;

export type AttachmentError = 'type' | 'size';

/** O servidor volta a limitar o tipo e o tamanho; aqui evita-se enviar o que ele recusaria. */
export async function checkAttachment(file: File): Promise<AttachmentError | null> {
  if (file.size > MAX_ATTACHMENT_MB * 1024 * 1024) return 'size';
  return (await file.slice(0, 1024).text()).includes('%PDF-') ? null : 'type';
}

export async function uploadAttachment(path: string, file: File): Promise<Attachment> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf' });
  if (error) throw new Error(error.message);
  return { path, name: file.name };
}

export async function uploadOwnAttachment(file: File): Promise<Attachment> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error(t('Utilizador não autenticado.'));
  return uploadAttachment(`${user.id}/${crypto.randomUUID()}.pdf`, file);
}

export async function removeAttachments(paths: string[]): Promise<void> {
  if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths).catch(() => {});
}

/** Descarrega em vez de abrir: o ficheiro vem de fora e o tipo é o que quem o enviou declarou. */
export async function downloadAttachment({ path, name }: Attachment): Promise<void> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw new Error(error.message);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
