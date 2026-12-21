import { create } from 'zustand';

interface AuthState {
  token: string | null;
  refreshToken: string | null;
  setTokens: (access: string, refresh: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: sessionStorage.getItem('stockiq-demo') || localStorage.getItem('access_token'),
  refreshToken: localStorage.getItem('refresh_token'),
  setTokens: (access, refresh) => {
    if (access === 'demo') {
      sessionStorage.setItem('stockiq-demo', access);
      set({ token: access, refreshToken: null });
      return;
    }
    localStorage.setItem('access_token', access);
    localStorage.setItem('refresh_token', refresh);
    set({ token: access, refreshToken: refresh });
  },
  logout: () => {
    sessionStorage.removeItem('stockiq-demo');
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    set({ token: null, refreshToken: null });
  },
}));
