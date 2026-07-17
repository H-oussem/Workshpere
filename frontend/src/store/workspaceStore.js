import { create } from 'zustand';
import { getWorkspace, updateWorkspace as updateWorkspaceApi } from '../services/workspace.service';

export const WORKSPACE_FALLBACK = {
  name: 'CentraSpace',
  departments: ['Engineering', 'Product', 'Operations', 'Growth'],
};

const useWorkspaceStore = create((set, get) => ({
  workspace: null,
  isLoading: false,
  error: null,

  fetchWorkspace: async () => {
    set({ isLoading: true, error: null });
    try {
      const workspace = await getWorkspace();
      set({ workspace, isLoading: false });
      return workspace;
    } catch (err) {
      console.error('[workspaceStore] fetchWorkspace failed', err);
      set({
        workspace: WORKSPACE_FALLBACK,
        isLoading: false,
        error: err.response?.data?.error || err.message || 'Failed to load workspace',
      });
      return WORKSPACE_FALLBACK;
    }
  },

  updateWorkspace: async (payload) => {
    const previous = get().workspace;
    try {
      const workspace = await updateWorkspaceApi(payload);
      set({ workspace, error: null });
      return workspace;
    } catch (err) {
      set({ workspace: previous });
      throw err;
    }
  },

  dismissOnboarding: async () => {
    return get().updateWorkspace({ dismissOnboarding: true });
  },

  getDisplayName: () => get().workspace?.name || WORKSPACE_FALLBACK.name,

  getDepartments: () => {
    const departments = get().workspace?.departments;
    return departments?.length ? departments : WORKSPACE_FALLBACK.departments;
  },
}));

/** Reactive selector — subscribe to workspace.departments, not getDepartments(). */
export function selectWorkspaceDepartments(state) {
  const departments = state.workspace?.departments;
  return departments?.length ? departments : WORKSPACE_FALLBACK.departments;
}

export function selectWorkspaceName(state) {
  return state.workspace?.name || WORKSPACE_FALLBACK.name;
}

export default useWorkspaceStore;
