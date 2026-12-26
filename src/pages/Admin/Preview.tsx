import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import ConsolidatedBudgetView from '../../components/Budget/ConsolidatedBudgetView';
import { ICON_PATHS } from '../../config/divisionIcons';
import { useDivisions } from '../../hooks/useDivisions';
import SupabaseQuestionnaire from '../SupabaseQuestionnaire';
import type { Project } from '../../types';

const useProject = () => (useLocation().state as { project?: Project } | null)?.project;

export function PreviewLayout() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-bg-page)' }}>
      <div className="navbar" style={{ background: 'var(--ink)', color: '#fff', gap: 16 }}>
        <span style={{ fontSize: 13.5, lineHeight: 1.35 }}>
          <strong>Pré-visualização do rascunho.</strong> Nada é guardado.
        </span>
        <Link to="/admin" style={{ color: '#fff', fontSize: 13.5, whiteSpace: 'nowrap' }}>Voltar ao admin</Link>
      </div>
      <Outlet />
    </div>
  );
}

export function PreviewHome() {
  const navigate = useNavigate();
  const project = useProject();
  const { divisions, isLoading } = useDivisions('draft');

  return (
    <main className="wrap" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <h1 style={{ fontSize: 26, marginBottom: 8 }}>
        {project ? 'Adicionar outra divisão' : 'Escolhe a divisão a testar'}
      </h1>
      <p style={{ color: 'var(--stone)', fontSize: 15, marginBottom: 28 }}>
        Aparecem as divisões ativas no rascunho, como vão ficar no site depois de publicares.
      </p>
      {isLoading && <p className="q-label">A carregar…</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 12 }}>
        {divisions.map(div => (
          <button
            key={div.id}
            disabled={!div.prefix}
            onClick={() => navigate(`/admin/preview/${div.prefix}?region=${project?.region ?? 'Norte'}`, {
              state: { project, categoryLabel: div.label },
            })}
            style={{
              display: 'flex', alignItems: 'center', gap: 14, padding: 16, textAlign: 'left',
              background: '#fff', border: '1px solid var(--line-2)', borderRadius: 10,
              fontFamily: 'inherit', cursor: div.prefix ? 'pointer' : 'default', opacity: div.prefix ? 1 : 0.55,
            }}
          >
            <span style={{ width: 40, height: 40, borderRadius: 9, flexShrink: 0, background: div.bg_color, display: 'grid', placeItems: 'center' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={div.icon_color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                {ICON_PATHS[div.icon_type] ?? ICON_PATHS['outros']}
              </svg>
            </span>
            <span>
              <strong style={{ display: 'block', fontSize: 15, color: 'var(--ink)' }}>{div.label}</strong>
              <span style={{ fontSize: 13, color: 'var(--stone)' }}>{div.prefix ? div.subtitle : 'Em breve'}</span>
            </span>
          </button>
        ))}
      </div>
    </main>
  );
}

export function PreviewQuestionnaire() {
  const { prefix } = useParams<{ prefix: string }>();
  return <SupabaseQuestionnaire key={prefix} preview questionPrefix={prefix} categoryLabel={`Divisão ${prefix}`} />;
}

export function PreviewBudget() {
  const navigate = useNavigate();
  const project = useProject();
  if (!project?.divisions.length) return <Navigate to="/admin/preview" replace />;

  const addDivision = (edited: Project) => navigate('/admin/preview', { state: { project: edited } });
  return (
    <ConsolidatedBudgetView
      preview
      project={project}
      onBack={addDivision}
      onAddDivision={addDivision}
      onPreview={data => navigate('/orcamento/preview', { state: data })}
    />
  );
}
