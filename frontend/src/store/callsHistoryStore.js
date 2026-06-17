import { create } from 'zustand';
import { getRecentCalls } from '../services/calls.service';

const useCallsHistoryStore = create((set, get) => ({
  calls: [],
  isLoading: false,

  fetchRecentCalls: async () => {
    set({ isLoading: true });
    try {
      const calls = await getRecentCalls(10);
      set({ calls, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  refreshRecentCalls: () => {
    get().fetchRecentCalls();
  },
}));

export default useCallsHistoryStore;
