import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { C } from '../../pages/Admin/theme';

interface Props {
  backTo: string;
  backLabel: string;
  title: ReactNode;
  children?: ReactNode;
}

export default function AdminBar({ backTo, backLabel, title, children }: Props) {
  return (
    <div className="adm-bar" style={{
      background: 'var(--ink)', color: '#fff', borderTop: `4px solid ${C.primary}`,
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 16px',
      minHeight: 70, padding: '6px 24px', flexShrink: 0,
      position: 'sticky', top: 0, zIndex: 100,
    }}>
      <Link to={backTo} style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, textDecoration: 'none', whiteSpace: 'nowrap' }}>
        ← {backLabel}
      </Link>
      <span aria-hidden="true" style={{ color: 'rgba(255,255,255,0.2)' }}>|</span>
      <span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span>
      {children && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 14px', marginLeft: 'auto' }}>{children}</div>
      )}
    </div>
  );
}
