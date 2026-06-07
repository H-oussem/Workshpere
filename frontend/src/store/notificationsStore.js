import { create } from 'zustand';

const useNotificationsStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,

  pushNotification: (notification) => {
    set((state) => ({
      notifications: [notification, ...state.notifications],
      unreadCount: state.unreadCount + 1,
    }));
  },

  markRead: () => set({ unreadCount: 0 }),

  markAllRead: () => set({ unreadCount: 0 }),

  clearNotifications: () => set({ notifications: [], unreadCount: 0 }),
}));

export default useNotificationsStore;
