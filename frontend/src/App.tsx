import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { Login } from '@/pages/Login';

const Tracker = lazy(() => import('./pages/Tracker'));
const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300000 } } });

export default function App() {
  const token = useAuthStore(s => s.token);
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Suspense fallback={<p className="p-8">Loading StockIQ…</p>}>
          <Routes>
            <Route path="/login" element={token ? <Navigate to="/" replace /> : <Login />} />
            <Route path="*" element={token ? <Tracker key={token} demo={token === 'demo'} /> : <Navigate to="/login" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
