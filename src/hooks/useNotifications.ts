import { createContext, useContext } from 'react';
import type { Notification } from '../types/notification';

export interface NotificationsValue {
  notifications: Notification[];
  refresh: () => void;
  markRead: (keys: string[]) => void;
}

export const NotificationsContext = createContext<NotificationsValue>({ notifications: [], refresh: () => {}, markRead: () => {} });

export const useNotifications = () => useContext(NotificationsContext);
