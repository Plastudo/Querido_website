import type { Unit } from './index';

export interface QuoteItem {
  /** `divisão:alínea` — o mesmo em todas as versões do pedido */
  id: string;
  name: string;
  unit: Unit;
  quantity: number;
}

export interface QuoteDivision {
  id: string;
  label: string;
  name?: string;
  /** Só nas divisões repetidas: "Casa de banho 2" */
  number?: number;
  sections: { title: string; items: QuoteItem[] }[];
}

export interface QuoteContext {
  zone?: string;
  date?: string;
  floor?: string;
  elevator?: 'yes' | 'no';
  occupied?: 'yes' | 'no';
  materials?: 'client' | 'contractor' | 'discuss';
  notes?: string;
  name?: string;
  contact?: string;
  address?: string;
}

/** Tudo o que o empreiteiro vê, no link e no PDF. Não tem preços. */
export interface QuoteContent {
  title: string;
  context: QuoteContext;
  divisions: QuoteDivision[];
}

export interface QuoteLink {
  id: string;
  contractor_name: string;
  token: string;
  created_at: string;
  expires_at: string;
  opened_at: string | null;
  disabled_at: string | null;
}

export interface QuoteRequest {
  id: string;
  version: number;
  content: QuoteContent;
  pdf_downloaded_at: string | null;
  created_at: string;
  links: QuoteLink[];
}

export type PublicQuoteRequest =
  | { status: 'invalid' | 'disabled' | 'expired' }
  | {
    status: 'active';
    contractor_name: string;
    expires_at: string;
    version: number;
    created_at: string;
    content: QuoteContent;
  };
