import { create } from 'zustand';
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/notifications.service';

const useNotificationsStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,

  hydrate: (notifications, unreadCount) => set({ notifications, unreadCount }),

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const { notifications, unreadCount } = await fetchNotifications();
      get().hydrate(notifications, unreadCount);
      set({ isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  pushNotification: (notification) => {
    set((state) => {
      if (state.notifications.some((item) => item.id === notification.id)) {
        return state;
      }
      return {
        notifications: [notification, ...state.notifications],
        unreadCount: state.unreadCount + (notification.readAt ? 0 : 1),
      };
    });
  },

  markRead: async (id) => {
    const prev = get();
    const target = prev.notifications.find((n) => n.id === id);
    if (!target || target.readAt) return;

    set({
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, readAt: new Date().toISOString() } : n
      ),
      unreadCount: Math.max(0, prev.unreadCount - 1),
    });
    try {
      const { unreadCount } = await markNotificationRead(id);
      set({ unreadCount });
    } catch {
      set({ unreadCount: prev.unreadCount, notifications: prev.notifications });
    }
  },

  markAllRead: async () => {
    const prev = get();
    const now = new Date().toISOString();
    set({
      unreadCount: 0,
      notifications: prev.notifications.map((n) => ({
        ...n,
        readAt: n.readAt || now,
      })),
    });
    try {
      await markAllNotificationsRead();
    } catch {
      set({ unreadCount: prev.unreadCount, notifications: prev.notifications });
    }
  },

  clearNotifications: () => set({ notifications: [], unreadCount: 0 }),
}));

export default useNotificationsStore;
