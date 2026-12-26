import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

/** Quem é admin decide-se na base de dados (tabela `admins`), a mesma regra que
 *  protege os rascunhos. */
export function useAdmin(): { isAdmin: boolean; isChecking: boolean } {
  const { user, isInitializing } = useAuth();
  const email = user?.email;
  const [result, setResult] = useState<{ email: string; isAdmin: boolean } | null>(null);

  useEffect(() => {
    if (!email) return;
    let cancelled = false;
    supabase.rpc('am_i_admin').then(({ data, error }) => {
      if (!cancelled) setResult({ email, isAdmin: !error && data === true });
    });
    return () => { cancelled = true; };
  }, [email]);

  const known = !!email && result?.email === email;
  return { isAdmin: known && result.isAdmin, isChecking: isInitializing || (!!email && !known) };
}
