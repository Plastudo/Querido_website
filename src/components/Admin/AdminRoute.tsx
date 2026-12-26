import { Navigate } from 'react-router-dom';
import { C } from '../../pages/Admin/theme';
import { useAdmin } from '../../hooks/useAdmin';

export function AdminLoading({ text }: { text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: C.bg }}>
      <span style={{ fontSize: 14, color: C.textTert }}>{text}</span>
    </div>
  );
}

export default function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAdmin, isChecking } = useAdmin();

  if (isChecking) {
    return <AdminLoading text="A verificar credenciais…" />;
  }

  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}
