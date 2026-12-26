import { Navigate } from 'react-router-dom';
import { useAdmin } from '../../hooks/useAdmin';

export function AdminLoading({ text }: { text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'rgb(248,247,245)' }}>
      <span style={{ fontSize: 14, color: 'rgba(29,29,31,0.45)' }}>{text}</span>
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
