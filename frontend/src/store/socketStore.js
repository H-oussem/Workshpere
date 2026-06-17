import { create } from 'zustand';

const useSocketStore = create((set) => ({
  status: 'idle',
  error: null,

  setConnecting: () => set({ status: 'connecting', error: null }),
  setConnected: () => set({ status: 'connected', error: null }),
  setDisconnected: () => set({ status: 'disconnected', error: null }),
  setError: (error) => set({ status: 'error', error: error || 'Connection failed' }),
  reset: () => set({ status: 'idle', error: null }),
}));

export default useSocketStore;
