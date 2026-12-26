// Só para o branch de demonstração: não passar para o main.
// Guarda tudo no separador do navegador; da base de dados real só lê o questionário publicado.
const API = import.meta.env.VITE_SUPABASE_URL as string;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const USER = {
  id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated',
  email: 'demonstracao@example.com', app_metadata: {}, user_metadata: { name: 'Demonstração' }, created_at: '2026-01-01T00:00:00Z',
};
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const EXPIRES = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
const SESSION = {
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, exp: EXPIRES, role: 'authenticated' })}.ZGVtbw`,
  refresh_token: 'demo', token_type: 'bearer', expires_in: 7 * 24 * 3600, expires_at: EXPIRES, user: USER,
};

const item = (id: number, name: string, unit: string, quantity: number, unitPrice: number) => ({
  id: String(id), category: 'material', name, unit, quantity, unitPrice, totalPrice: quantity * unitPrice,
  editableFields: ['quantity'], materialCost: unitPrice * 0.6, laborCost: unitPrice * 0.3, overheadCost: unitPrice * 0.1,
});
const division = (workType: string, label: string, sections: Row[]) => {
  const total = sections.flatMap(s => s.items).reduce((sum, i) => sum + i.totalPrice, 0);
  return {
    workType, label, answers: {}, overrides: {},
    budget: { sections, totalPrice: total, breakdown: { material: total * 0.6, labor: total * 0.3, overhead: total * 0.1 } },
  };
};

const DIVISIONS = [
  division('1', 'Sala', [
    { title: 'Pavimento', items: [item(9101, 'Pavimento flutuante em carvalho', 'm2', 28, 62.5), item(9102, 'Rodapé lacado a branco', 'ml', 22, 14)] },
    { title: 'Paredes e teto', items: [item(9103, 'Pintura de paredes', 'm2', 64, 18), item(9104, 'Teto falso em pladur', 'm2', 28, 45)] },
  ]),
  division('2', 'Cozinha', [
    { title: 'Demolições', items: [item(9201, 'Remoção de móveis e bancada', 'vb', 1, 420), item(9202, 'Remoção de revestimentos', 'm2', 26, 15)] },
    { title: 'Pavimento', items: [item(9203, 'Porcelânico 60 × 60', 'm2', 14, 52)] },
    { title: 'Móveis e bancada', items: [item(9204, 'Móveis inferiores', 'ml', 4.2, 390), item(9205, 'Móveis superiores', 'ml', 3.6, 280), item(9206, 'Bancada em quartzo', 'ml', 4.2, 310)] },
    { title: 'Eletricidade', items: [item(9207, 'Pontos de tomada', 'un', 9, 48), item(9208, 'Iluminação embutida', 'un', 8, 55)] },
  ]),
  division('3', 'Casa de banho', [
    { title: 'Pavimento e paredes', items: [item(9301, 'Porcelânico antiderrapante', 'm2', 6, 58), item(9302, 'Revestimento de paredes', 'm2', 24, 49)] },
    { title: 'Louças', items: [item(9303, 'Base de duche e resguardo', 'un', 1, 780), item(9304, 'Sanita suspensa', 'un', 1, 490), item(9305, 'Móvel com lavatório', 'un', 1, 540)] },
  ]),
];

const BUDGET_ID = 'demo-obra';
const NAME = 'Apartamento das Flores';
const TARGET = 18000;

const proposal = (id: string, divisionId: number, name: string, date: string, totals: Record<number, number>): Row => ({
  id, budget_id: BUDGET_ID, division_id: divisionId, contractor_name: name, created_at: `${date}T10:00:00Z`,
  contractor_budget_items: Object.entries(totals).map(([option, total]) =>
    ({ id: `${id}-${option}`, contractor_budget_id: id, option_id: Number(option), quantity: null, unit_price: null, total_price: total })),
});

const seed = (): Record<string, Row[]> => ({
  client_budgets: [{ id: BUDGET_ID, user_id: USER.id, name: NAME, region: 'Norte', target_budget: TARGET, created_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-20T10:00:00Z' }],
  client_budget_divisions: DIVISIONS.map(d => ({
    id: `demo-${d.workType}`, budget_id: BUDGET_ID, division_id: Number(d.workType), answers: {}, overrides: {},
    snapshot: { label: d.label, budget: d.budget }, divisions: { prefix: d.workType, label: d.label },
  })),
  contractor_budgets: [
    proposal('p1', 1, 'Obras Silva', '2026-12-12', { 9101: 1590, 9102: 330, 9103: 1020, 9104: 1180 }),
    proposal('p2', 1, 'Remodela Lda', '2026-12-18', { 9101: 1820, 9102: 290, 9103: 1240, 9104: 1340 }),
    proposal('p3', 1, 'Construções e Remodelações Ferreira & Filhos', '2026-12-19', { 9101: 1700, 9103: 1100 }),
    proposal('p4', 2, 'Obras Silva', '2026-12-12', { 9201: 480, 9202: 410, 9203: 790, 9204: 1750, 9205: 1090, 9206: 1260, 9207: 460, 9208: 470 }),
    proposal('p5', 2, 'Construções Norte', '2026-12-20', { 9201: 350, 9202: 360, 9203: 700, 9204: 1590, 9205: 960, 9206: 1380, 9207: 410, 9208: 400 }),
  ],
});

const STORE = 'demo-dados';
const db: Record<string, Row[]> = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') ?? seed();
const persist = () => sessionStorage.setItem(STORE, JSON.stringify(db));

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const labels = new Map(DIVISIONS.map(d => [d.workType, d.label]));
const divisionId = (prefix: string) => Number(prefix.replace(/\D/g, '')) || 1;

function answer(table: string, method: string, url: URL, headers: Headers, body: any): Response {
  const single = (headers.get('accept') ?? '').includes('pgrst.object');
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith('eq.')).map(([k, v]) => [k, v.slice(3)] as const);
  const matches = (row: Row) => filters.every(([k, v]) => String(row[k]) === v);

  if (table === 'divisions') {
    const prefixes = (url.searchParams.get('prefix') ?? '').replace(/^in\.\(|\)$/g, '').split(',').map(p => p.replace(/"/g, ''));
    return json(prefixes.map(prefix => ({ id: divisionId(prefix), prefix, label: labels.get(prefix) ?? prefix })));
  }

  const isItems = table === 'contractor_budget_items';
  if (method === 'POST') {
    const rows = ([] as Row[]).concat(body).map((row): Row => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...row }));
    if (isItems) {
      rows.forEach(row => db.contractor_budgets.find(b => b.id === row.contractor_budget_id)?.contractor_budget_items.push(row));
    } else if (db[table]) {
      rows.forEach((row: Row) => {
        if (table === 'contractor_budgets') row.contractor_budget_items = [];
        if (table === 'client_budget_divisions') {
          row.divisions = { prefix: String(row.division_id), label: row.snapshot?.label };
          db[table] = db[table].filter(r => r.budget_id !== row.budget_id || r.division_id !== row.division_id);
        }
        db[table].push(row);
      });
    }
    persist();
    return json(single ? rows[0] : rows, 201);
  }
  if (method === 'DELETE') {
    if (isItems) {
      const owner = db.contractor_budgets.find(b => b.id === filters.find(([k]) => k === 'contractor_budget_id')?.[1]);
      if (owner) owner.contractor_budget_items = [];
    } else if (db[table] && filters.length > 0) {
      db[table] = db[table].filter(row => !matches(row));
    }
    persist();
    return json(null, 204);
  }
  if (method === 'PATCH') {
    db[table]?.filter(matches).forEach(row => Object.assign(row, body));
    persist();
    return json(null, 204);
  }

  let rows = (db[table] ?? []).filter(matches);
  if (table === 'client_budgets') {
    rows = rows.map(b => ({
      ...b,
      client_budget_divisions: db.client_budget_divisions.filter(d => d.budget_id === b.id).map(d => ({ ...d, label: d.snapshot?.label })),
    }));
  }
  return single && !rows[0] ? json({ message: 'não encontrado' }, 406) : json(single ? rows[0] : rows);
}

const realFetch = window.fetch.bind(window);
const PUBLIC = ['questions', 'divisions'];

window.fetch = async (input, init) => {
  const request = new Request(input, init);
  if (!request.url.startsWith(API)) return realFetch(input, init);

  const url = new URL(request.url);
  const table = url.pathname.split('/').pop() ?? '';

  if (url.pathname.includes('/auth/')) {
    if (table === 'user') return json(USER);
    if (table === 'token' || table === 'signup') return json(SESSION);
    return json({});
  }
  if (table === 'am_i_admin') return json(false);
  if (request.method === 'GET' && PUBLIC.includes(table) && !url.searchParams.has('prefix')) {
    const headers = new Headers(request.headers);
    headers.set('authorization', `Bearer ${ANON}`);
    return realFetch(request.url, { headers });
  }
  const text = await request.text();
  return answer(table, request.method, url, request.headers, text ? JSON.parse(text) : null);
};

localStorage.setItem(`sb-${new URL(API).hostname.split('.')[0]}-auth-token`, JSON.stringify(SESSION));

if (!history.state && ['/', '/orcamento/obra'].includes(location.pathname)) {
  const project = { region: 'Norte', name: NAME, targetBudget: TARGET, divisions: DIVISIONS };
  history.replaceState({ usr: { project, savedBudgetId: BUDGET_ID }, key: 'demo', idx: 0 }, '', '/orcamento/obra');
}
