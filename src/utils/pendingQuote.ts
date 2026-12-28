const KEY = 'querido_guardar_proposta';

/** A proposta a guardar assim que houver conta: confirmar o email pode abrir outra página. */
export function setPendingQuote(token: string | null) {
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch { /* sem armazenamento, guarda-se no link */ }
}

export function getPendingQuote(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
