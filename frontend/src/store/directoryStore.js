import { create } from 'zustand';
import { getUsers } from '../services/users.service';

let searchDebounceTimer = null;

const useDirectoryStore = create((set, get) => ({
  users: [],
  isLoading: false,
  error: null,
  searchQuery: '',
  departmentFilter: '',
  viewMode: 'grid',

  fetchUsers: async () => {
    set({ isLoading: true, error: null });
    try {
      const { searchQuery, departmentFilter } = get();
      const users = await getUsers({
        ...(searchQuery && { search: searchQuery }),
        ...(departmentFilter && { department: departmentFilter }),
      });
      set({ users, isLoading: false });
    } catch {
      set({ isLoading: false, error: 'Failed to load employee directory' });
    }
  },

  setSearchQuery: (searchQuery) => {
    set({ searchQuery });
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      get().fetchUsers();
    }, 300);
  },

  setDepartmentFilter: (departmentFilter) => {
    set({ departmentFilter });
    get().fetchUsers();
  },

  setViewMode: (viewMode) => {
    set({ viewMode });
  },

  updateUser: (updatedUser) => {
    set((state) => ({
      users: state.users.map((u) =>
        Number(u.id) === Number(updatedUser.id) ? { ...u, ...updatedUser } : u
      ),
    }));
  },
}));

export default useDirectoryStore;
