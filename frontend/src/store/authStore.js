import { create } from 'zustand';
import * as authService from '../services/auth.service';

let authCheckId = 0;

const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  setUser: (user) => set({ user, isAuthenticated: !!user }),

  establishSession: (user) => {
    authCheckId += 1;
    set({ user, isAuthenticated: true, isLoading: false });
  },

  clearSession: () => {
    authCheckId += 1;
    set({ user: null, isAuthenticated: false, isLoading: false });
    if (!window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  },

  logout: async () => {
    try {
      await authService.logout();
    } catch {
      // Clear local state even if the API call fails
    }
    authCheckId += 1;
    set({ user: null, isAuthenticated: false });
    window.location.href = '/login';
  },

  checkAuth: async () => {
    const id = ++authCheckId;
    set({ isLoading: true });
    try {
      const response = await authService.getMe();
      if (id !== authCheckId) return;
      if (response.success) {
        set({ user: response.data.user, isAuthenticated: true });
      } else {
        set({ user: null, isAuthenticated: false });
      }
    } catch {
      if (id !== authCheckId) return;
      set({ user: null, isAuthenticated: false });
    } finally {
      if (id === authCheckId) {
        set({ isLoading: false });
      }
    }
  },

  refreshAuth: async () => {
    try {
      const response = await authService.getMe();
      if (response.success) {
        set({ user: response.data.user, isAuthenticated: true });
      } else {
        set({ user: null, isAuthenticated: false });
      }
    } catch {
      // Keep existing session on transient network errors
    }
  },
}));

export default useAuthStore;
