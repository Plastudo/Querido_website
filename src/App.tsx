import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Outlet, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import './i18n';
import Navbar from './components/Navbar';
import AuthModal from './components/auth/AuthModal';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute, { AdminLoading } from './components/Admin/AdminRoute';
import Home from './pages/Home';
import SupabaseQuestionnaire from './pages/SupabaseQuestionnaire';
import ProjectBudget from './pages/ProjectBudget';
import ClientArea from './pages/ClientArea';
import About from './pages/About';
import Contact from './pages/Contact';
import LegalPending from './pages/LegalPending';
import ContractorQuotes from './pages/ContractorQuotes';
import QuoteRequestPage from './pages/QuoteRequestPage';
import NotFound from './pages/NotFound';
import { useDivisions } from './hooks/useDivisions';
import SavePendingQuote from './components/QuoteRequest/SavePendingQuote';
import FeedbackWidget from './components/FeedbackWidget';
import { t } from './i18n';

// Depois de uma publicação, o ficheiro antigo deixa de existir: recarrega a página uma vez.
const AdminApp = lazy(async () => {
  const key = 'admin-reloaded';
  try {
    const page = await import('./pages/Admin/AdminApp');
    sessionStorage.removeItem(key);
    return page;
  } catch (error) {
    if (sessionStorage.getItem(key)) throw error;
    sessionStorage.setItem(key, '1');
    window.location.reload();
    return new Promise<never>(() => {});
  }
});

function SupabaseQuestionnairePage() {
  const { prefix = '' } = useParams<{ prefix: string }>();
  const { divisions } = useDivisions();
  const label = divisions.find(d => d.prefix === prefix)?.label ?? 'Questionário';
  return <SupabaseQuestionnaire key={prefix} questionPrefix={prefix || undefined} categoryLabel={label} />;
}

function MainLayout() {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--color-bg-page)' }}>
      <Navbar />
      <Outlet />
      <AuthModal />
    </div>
  );
}

export default function App() {
  useTranslation(); // volta a desenhar tudo quando o idioma muda

  return (
    <BrowserRouter>
      <FeedbackWidget />
      <SavePendingQuote />
      <Routes>
        {/* ── Main app ──────────────────────────────────────────────────────── */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/questionario-v2/:prefix" element={<SupabaseQuestionnairePage />} />
          <Route path="/orcamento/obra" element={<ProjectBudget />} />
          <Route path="/area-cliente" element={<ProtectedRoute><ClientArea /></ProtectedRoute>} />
          <Route path="/propostas-enviadas" element={<ProtectedRoute><ContractorQuotes /></ProtectedRoute>} />
          <Route path="/sobre" element={<About />} />
          <Route path="/contacto" element={<Contact />} />
          <Route path="/termos" element={<LegalPending title={t('Termos e Condições')} />} />
          <Route path="/privacidade" element={<LegalPending title={t('Política de Privacidade')} />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* ── Página pública do empreiteiro (sem Navbar nem conta) ───────────── */}
        <Route path="/pedido/:token" element={<QuoteRequestPage />} />

        {/* ── Admin (standalone, sem Navbar) ────────────────────────────────── */}
        <Route
          path="/admin/*"
          element={
            <AdminRoute>
              <Suspense fallback={<AdminLoading text={t('A carregar…')} />}>
                <AdminApp />
              </Suspense>
            </AdminRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
