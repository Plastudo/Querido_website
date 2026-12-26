import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Outlet, useParams } from 'react-router-dom';
import './i18n';
import Navbar from './components/Navbar';
import AuthModal from './components/auth/AuthModal';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute, { AdminLoading } from './components/Admin/AdminRoute';
import Home from './pages/Home';
import Questionnaire from './pages/Questionnaire';
import SupabaseQuestionnaire from './pages/SupabaseQuestionnaire';
import ProjectBudget from './pages/ProjectBudget';
import ClientArea from './pages/ClientArea';
import About from './pages/About';
import Contact from './pages/Contact';
import LegalPending from './pages/LegalPending';
import NotFound from './pages/NotFound';
import StyleGuide from './pages/StyleGuide';
import { useDivisions } from './hooks/useDivisions';
import FeedbackWidget from './components/FeedbackWidget';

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
  return <SupabaseQuestionnaire questionPrefix={prefix || undefined} categoryLabel={label} />;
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
  return (
    <BrowserRouter>
      <FeedbackWidget />
      <Routes>
        {/* ── Main app ──────────────────────────────────────────────────────── */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/questionario/:workType" element={<Questionnaire />} />
          <Route path="/questionario-v2/:prefix" element={<SupabaseQuestionnairePage />} />
          <Route path="/orcamento/obra" element={<ProjectBudget />} />
          <Route path="/area-cliente" element={<ProtectedRoute><ClientArea /></ProtectedRoute>} />
          <Route path="/sobre" element={<About />} />
          <Route path="/contacto" element={<Contact />} />
          <Route path="/termos" element={<LegalPending title="Termos e Condições" />} />
          <Route path="/privacidade" element={<LegalPending title="Política de Privacidade" />} />
          <Route path="/styleguide" element={<StyleGuide />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* ── Admin (standalone, sem Navbar) ────────────────────────────────── */}
        <Route
          path="/admin/*"
          element={
            <AdminRoute>
              <Suspense fallback={<AdminLoading text="A carregar…" />}>
                <AdminApp />
              </Suspense>
            </AdminRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
