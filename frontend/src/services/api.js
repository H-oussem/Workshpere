import axios from 'axios';

// Production uses same-origin /api via Vercel rewrites so auth cookies stay first-party (Safari/mobile).
const apiBase = import.meta.env.DEV
  ? (import.meta.env.VITE_API_URL || 'http://localhost:3001')
  : '';

const api = axios.create({
  baseURL: apiBase,
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      import('../store/authStore').then(({ default: useAuthStore }) => {
        const { isAuthenticated, clearSession } = useAuthStore.getState();
        if (isAuthenticated) {
          clearSession();
        }
      });
    }
    return Promise.reject(error);
  }
);

export default api;
