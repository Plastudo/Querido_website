import { supabase } from '../lib/supabase';
import type { Notification } from '../types/notification';

export async function fetchNotifications(): Promise<Notification[]> {
  const { data, error } = await supabase.rpc('list_notifications');
  if (error) throw new Error(error.message);
  return data as Notification[];
}

export async function markNotificationsRead(keys: string[]): Promise<void> {
  const { error } = await supabase.rpc('mark_notifications_read', { p_keys: keys });
  if (error) throw new Error(error.message);
}
