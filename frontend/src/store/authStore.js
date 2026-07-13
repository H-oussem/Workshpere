import { create } from 'zustand';
import * as authService from '../services/auth.service';

let authCheckId = 0;

const useAuthStore = create((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  workspaces: [],
  activeWorkspaceId: null,
  hasActiveWorkspace: false,

  setUser: (user) => set({ user, isAuthenticated: !!user }),

  establishSession: (user, { workspaces = [], activeWorkspaceId = null, hasActiveWorkspace = false } = {}) => {
    authCheckId += 1;
    set({
      user,
      isAuthenticated: true,
      isLoading: false,
      workspaces,
      activeWorkspaceId,
      hasActiveWorkspace,
    });
  },

  clearSession: () => {
    authCheckId += 1;
    set({
      user: null,
      isAuthenticated: false,
      isLoading: false,
      workspaces: [],
      activeWorkspaceId: null,
      hasActiveWorkspace: false,
    });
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
        set({
          user: response.data.user,
          isAuthenticated: true,
          workspaces: response.data.workspaces || [],
          activeWorkspaceId: response.data.activeWorkspaceId ?? null,
          hasActiveWorkspace: !!response.data.hasActiveWorkspace,
        });
      } else {
        set({ user: null, isAuthenticated: false, workspaces: [], activeWorkspaceId: null, hasActiveWorkspace: false });
      }
    } catch {
      if (id !== authCheckId) return;
      set({ user: null, isAuthenticated: false, workspaces: [], activeWorkspaceId: null, hasActiveWorkspace: false });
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
        set({
          user: response.data.user,
          isAuthenticated: true,
          workspaces: response.data.workspaces || [],
          activeWorkspaceId: response.data.activeWorkspaceId ?? null,
          hasActiveWorkspace: !!response.data.hasActiveWorkspace,
        });
      } else {
        set({ user: null, isAuthenticated: false });
      }
    } catch {
      // Keep existing session on transient network errors
    }
  },

  // Switches the session's active workspace, then does a full page
  // navigation into the app rather than trying to hot-swap every store's
  // data in place — the socket reconnects with a fresh token as part of the
  // normal app-mount flow, and every store refetches from scratch. A
  // seamless no-reload switch is a Phase 4 nice-to-have, not required here.
  switchWorkspace: async (workspaceId) => {
    const response = await authService.switchWorkspace(workspaceId);
    if (!response.success) {
      throw new Error(response.error || 'Failed to switch workspace');
    }
    window.location.href = '/dashboard';
    return response.data;
  },

  refreshWorkspaces: async () => {
    try {
      const response = await authService.getMyWorkspaces();
      if (response.success) {
        set({ workspaces: response.data.workspaces || [] });
      }
    } catch {
      // Non-fatal — leave existing list as-is
    }
  },
}));

export default useAuthStore;
