import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { NotificationsContext } from '../hooks/useNotifications';
import { fetchNotifications, markNotificationsRead } from '../services/notificationService';
import type { Notification } from '../types/notification';

const REFRESH_MS = 2 * 60_000;
const NONE: Notification[] = [];

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const [loaded, setLoaded] = useState<{ userId: string; list: Notification[] } | null>(null);
  const notifications = loaded && loaded.userId === userId ? loaded.list : NONE;

  const refresh = useCallback(() => {
    if (!userId) return;
    // Sem ligação, ficam os avisos que já lá estavam
    fetchNotifications().then(list => setLoaded({ userId, list }), () => {});
  }, [userId]);

  const markRead = useCallback((keys: string[]) => {
    if (keys.length === 0) return;
    setLoaded(current => current && { ...current, list: current.list.map(n => (keys.includes(n.key) ? { ...n, is_read: true } : n)) });
    markNotificationsRead(keys).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const refreshIfVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(refreshIfVisible, REFRESH_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [refresh]);

  const value = useMemo(() => ({ notifications, refresh, markRead }), [notifications, refresh, markRead]);
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}
