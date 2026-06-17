import { create } from 'zustand';
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from '../services/notifications.service';

const NOTIFICATION_LIMIT = 50;

function dedupeNotifications(notifications) {
  const seen = new Set();
  return notifications.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

const useNotificationsStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  isLoadingMore: false,
  hasMore: false,

  hydrate: (notifications, unreadCount) =>
    set({
      notifications,
      unreadCount,
      hasMore: notifications.length === NOTIFICATION_LIMIT,
    }),

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const { notifications, unreadCount } = await fetchNotifications({
        limit: NOTIFICATION_LIMIT,
      });
      get().hydrate(notifications, unreadCount);
      set({ isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  loadMoreNotifications: async () => {
    const { notifications, isLoadingMore, hasMore } = get();
    if (isLoadingMore || !hasMore || notifications.length === 0) return;

    const oldestId = notifications[notifications.length - 1]?.id;
    if (!oldestId) return;

    set({ isLoadingMore: true });
    try {
      const { notifications: older, unreadCount } = await fetchNotifications({
        limit: NOTIFICATION_LIMIT,
        beforeId: oldestId,
      });
      set((state) => ({
        notifications: dedupeNotifications([...state.notifications, ...older]),
        unreadCount,
        hasMore: older.length === NOTIFICATION_LIMIT,
        isLoadingMore: false,
      }));
    } catch {
      set({ isLoadingMore: false });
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

  clearNotifications: () =>
    set({ notifications: [], unreadCount: 0, hasMore: false, isLoadingMore: false }),
}));

export default useNotificationsStore;
