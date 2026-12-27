import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  discardDrafts, fetchContent, fetchVersions, publishDrafts, restoreVersion, type ContentVersion,
} from '../../services/publishService';
import AdminBar from '../../components/Admin/AdminBar';
import { C, RADIUS, RADIUS_SM } from './theme';
import { brokenLinks, diffContent, type BrokenLink, type ContentChange } from '../../utils/contentDiff';

const KIND = {
  novo: { color: C.success, background: C.successBg },
  alterado: { color: C.primary, background: C.primaryBg },
  removido: { color: C.danger, background: C.dangerBg },
};

const plural = (n: number) => `${n} ${n === 1 ? 'alteração' : 'alterações'}`;
const dateFmt = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'long', timeStyle: 'short' });

const card: React.CSSProperties = { background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: RADIUS, padding: '16px 18px' };
const secondary: React.CSSProperties = {
  fontFamily: 'inherit', fontSize: 13.5, fontWeight: 600, background: C.bgCard, color: C.text,
  border: `1px solid ${C.borderMid}`, borderRadius: RADIUS, padding: '10px 16px', cursor: 'pointer',
};

const fetchAll = () => Promise.all([fetchContent('live'), fetchContent('draft'), fetchVersions()]);

export default function Publish() {
  const [changes, setChanges] = useState<ContentChange[] | null>(null);
  const [broken, setBroken] = useState<BrokenLink[]>([]);
  const [versions, setVersions] = useState<ContentVersion[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const show = useCallback(([live, draft, history]: Awaited<ReturnType<typeof fetchAll>>) => {
    setChanges(diffContent(live, draft));
    setBroken(brokenLinks(draft.questions));
    setVersions(history);
  }, []);

  useEffect(() => {
    fetchAll().then(show)
      .catch(e => setError(`Não foi possível carregar as alterações. ${e instanceof Error ? e.message : ''}`));
  }, [show]);

  const run = async (question: string, action: () => Promise<void>, success: string) => {
    if (!confirm(question)) return;
    setIsBusy(true);
    setMessage('');
    setError('');
    try {
      await action();
      setMessage(success);
      show(await fetchAll());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ocorreu um erro.');
    } finally {
      setIsBusy(false);
    }
  };

  const count = changes?.length ?? 0;
  const pending = count ? ` ${count === 1 ? 'A alteração em rascunho perde-se' : `As ${count} alterações em rascunho perdem-se`}.` : '';
  const areas = [...new Set(changes?.map(c => c.area))];

  return (
    <div style={{ minHeight: '100vh', background: C.bg, color: C.text, fontFamily: 'var(--font-family)' }}>
      <AdminBar backTo="/admin" backLabel="Voltar ao admin" title="Publicar" />

      <main style={{ maxWidth: 800, margin: '0 auto', padding: '36px 20px 90px' }}>
        <h1 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 700 }}>Publicar no site</h1>
        <p style={{ margin: '0 0 22px', fontSize: 14, color: C.textSec }}>
          {changes === null ? (error ? '' : 'A carregar…')
            : count ? `${plural(count)} por publicar. Os orçamentos já guardados pelos clientes não mudam.`
            : 'O rascunho está igual ao site. Não há nada para publicar.'}
        </p>

        {message && <p role="status" style={{ ...card, ...KIND.novo, fontSize: 14 }}>{message}</p>}
        {error && <p role="alert" style={{ ...card, ...KIND.removido, fontSize: 14 }}>{error}</p>}

        {broken.length > 0 && (
          <div style={{ ...card, background: 'rgb(255, 248, 230)', fontSize: 13.5, lineHeight: 1.5, marginBottom: 18 }}>
            <strong>Perguntas ligadas a outra que não existe:</strong> {broken.map(l => `${l.from} → ${l.to}`).join(', ')}.
            {' '}Pode publicar na mesma: o questionário salta para a pergunta seguinte.
          </div>
        )}

        {areas.map(area => (
          <section key={area} style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>{area}</h2>
            <div style={{ display: 'grid', gap: 8 }}>
              {changes!.filter(c => c.area === area).map((c, i) => (
                <div key={i} style={card}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
                    <span style={{ ...KIND[c.kind], fontSize: 11.5, fontWeight: 600, padding: '2px 8px', borderRadius: RADIUS_SM, flexShrink: 0 }}>{c.kind}</span>
                    <span style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{c.title}</span>
                  </div>
                  {c.details.length > 0 && (
                    <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13.5, lineHeight: 1.6, listStyle: 'disc', overflowWrap: 'anywhere' }}>
                      {c.details.map((d, j) => <li key={j}>{d}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}

        {count > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              disabled={isBusy}
              onClick={() => run(
                `Publicar ${plural(count)}? Os clientes passam a ver já.`,
                publishDrafts, 'Publicado. O site já está atualizado.',
              )}
              style={{ ...secondary, background: C.primary, color: '#fff', borderColor: 'transparent', opacity: isBusy ? 0.6 : 1 }}
            >
              {isBusy ? 'Um momento…' : `Publicar ${plural(count)}`}
            </button>
            <Link to="/admin/preview" style={{ ...secondary, textDecoration: 'none' }}>Pré-visualizar</Link>
            <button
              disabled={isBusy}
              onClick={() => run(`Descartar o rascunho e voltar ao que está no site?${pending}`, discardDrafts, 'Rascunho descartado.')}
              style={{ ...secondary, color: C.danger }}
            >
              Descartar rascunho
            </button>
          </div>
        )}

        <h2 style={{ fontSize: 17, margin: '44px 0 6px' }}>Versões anteriores</h2>
        <p style={{ margin: '0 0 12px', fontSize: 13.5, color: C.textSec }}>
          {versions.length ? 'Se algo correr mal, pode repor o que estava no site antes.' : 'A primeira cópia é guardada quando publicar.'}
        </p>
        <div style={{ display: 'grid', gap: 8 }}>
          {versions.map(v => {
            const until = dateFmt.format(new Date(v.replaced_at));
            return (
              <div key={v.id} style={{ ...card, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: '1 1 260px', fontSize: 14 }}>
                  No site até {until}
                  <div style={{ fontSize: 12.5, color: C.textTert, overflowWrap: 'anywhere' }}>
                    Substituída por uma {v.reason === 'publish' ? 'publicação' : 'reposição'}{v.replaced_by ? ` de ${v.replaced_by}` : ''}
                  </div>
                </div>
                <button
                  disabled={isBusy}
                  onClick={() => run(
                    `Repor a versão que esteve no site até ${until}? Os clientes passam a ver já.${pending}`,
                    () => restoreVersion(v.id), 'Versão reposta. O site já está atualizado.',
                  )}
                  style={secondary}
                >
                  Repor
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
