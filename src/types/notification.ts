type Price = { total: number; vatIncluded?: boolean | null; vatRate?: number | null };

type Details =
  | { kind: 'response'; budget_id: string; name: string; price: Price; previous: Price | null }
  | { kind: 'opened'; budget_id: string; name: string }
  | { kind: 'reminder'; budget_id: string; via: 'link' | 'pdf' }
  | { kind: 'version'; token: string }
  | { kind: 'closing'; token: string; expires_at: string }
  | { kind: 'closed' };

/** Os três primeiros são para o cliente; os outros, para o empreiteiro com conta. */
export type Notification = Details & { key: string; title: string; at: string; is_read: boolean };
