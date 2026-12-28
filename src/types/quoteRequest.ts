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
  /** O mesmo em todas as versões do pedido enviadas a este empreiteiro */
  thread_id: string;
  contractor_name: string;
  token: string;
  created_at: string;
  expires_at: string;
  opened_at: string | null;
  disabled_at: string | null;
  responses: { created_at: string }[];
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
    /** A última resposta enviada por este link */
    response: SubmittedResponse | null;
    /** A proposta dele a uma versão anterior do pedido, com o que então se pedia */
    previous: { content: QuoteResponseContent; has_attachment: boolean; divisions: QuoteDivision[] } | null;
    /** O cliente enviou-lhe um link de uma versão mais recente */
    is_replaced: boolean;
  };

/** Resposta do empreiteiro, já validada no servidor. Os valores estão como ele os escreveu, com ou sem IVA. */
export interface QuoteResponseContent {
  /** `total` é um preço único para tudo o que está no pedido */
  mode: 'lines' | 'divisions' | 'total';
  name: string;
  contact?: string;
  /** Sem valor quando o cliente carregou um PDF e não sabe */
  vatIncluded?: boolean;
  /** Em percentagem */
  vatRate?: number;
  /** As alíneas e divisões que faltam são as que não estão incluídas */
  items?: { id: string; total: number; unitPrice?: number; quantity?: number; note?: string }[];
  /** Trabalhos que faltavam no pedido */
  extras?: { divisionId: string; name: string; total: number }[];
  divisions?: { id: string; total: number }[];
  total: number;
  duration?: string;
  start?: string;
  validity?: string;
  exclusions?: string;
  notes?: string;
}

/** O que se envia ao servidor, que calcula os totais das linhas */
export type QuoteResponseInput = Omit<QuoteResponseContent, 'items' | 'total'> & {
  items?: { id: string; total?: number; unitPrice?: number; quantity?: number; note?: string }[];
  total?: number;
};

export interface QuoteAttachment {
  path: string;
  name: string;
}

export interface QuoteResponse {
  id: string;
  /** Vazio quando foi o cliente a carregar o PDF preenchido */
  link_id: string | null;
  version: number;
  content: QuoteResponseContent;
  attachment_path: string | null;
  attachment_name: string | null;
  created_at: string;
  link: { thread_id: string } | null;
  request: Pick<QuoteRequest, 'id' | 'version' | 'content'>;
}

/** Uma proposta guardada na conta do empreiteiro */
export interface ContractorQuote {
  id: string;
  status: 'active' | 'expired' | 'disabled';
  /** Só enquanto o pedido está aberto */
  token: string | null;
  expires_at: string;
  /** O cliente enviou uma versão nova do pedido, ainda sem resposta */
  has_update: boolean;
  content: QuoteContent;
  response: SubmittedResponse;
}

export type SubmittedResponse = Pick<QuoteResponse, 'version' | 'content' | 'attachment_path' | 'attachment_name' | 'created_at'>;
