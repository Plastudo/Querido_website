import { emptyDraft, type ResponseDraft } from './quoteResponse';

const key = (token: string) => `querido_proposta_${token}`;

/** O rascunho fica só no dispositivo do empreiteiro, até a proposta ser enviada. */
export function loadDraft(token: string): ResponseDraft | null {
  try {
    const saved = localStorage.getItem(key(token));
    return saved && { ...emptyDraft(), ...JSON.parse(saved) };
  } catch {
    return null;
  }
}

export function saveDraft(token: string, draft: ResponseDraft | null): boolean {
  try {
    if (draft) localStorage.setItem(key(token), JSON.stringify(draft));
    else localStorage.removeItem(key(token));
    return true;
  } catch {
    return false;
  }
}
