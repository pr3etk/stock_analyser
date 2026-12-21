import { useAuthStore } from '@/store/authStore';
import { useNavigate } from 'react-router-dom';
import { login, register } from '@/api/auth';
import { useState } from 'react';
import { BarChart2, Mail, Lock, User, ArrowRight, Eye, EyeOff } from 'lucide-react';

const toErrorMessage = (err: unknown, fallback: string): string => {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;

  if (typeof detail === 'string') return detail;

  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0] as { msg?: unknown; loc?: unknown } | string;
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object') {
      const msg = typeof first.msg === 'string' ? first.msg : null;
      const loc = Array.isArray(first.loc) ? first.loc.join('.') : null;
      if (msg && loc) return `${msg} (${loc})`;
      if (msg) return msg;
    }
  }

  if (detail && typeof detail === 'object' && 'msg' in detail) {
    const msg = (detail as { msg?: unknown }).msg;
    if (typeof msg === 'string') return msg;
  }

  return fallback;
};

const demoEmail = 'demo@example.com';
const demoPassword = 'StockIQDemo!';

export function Login() {
  const { setTokens } = useAuthStore();
  const navigate = useNavigate();
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const email    = form.get('email') as string;
    const password = form.get('password') as string;

    try {
      if (isLogin && email.toLowerCase() === demoEmail && password === demoPassword) {
        setTokens('demo', '');
      } else {
        if (!isLogin) await register(email, form.get('username') as string, password);
        const data = await login(email, password);
        setTokens(data.access_token, data.refresh_token);
      }
      navigate('/');
    } catch (error) {
      setError(
        toErrorMessage(
          error,
          isLogin
            ? 'Could not sign in. Check the API connection and try again.'
            : 'Registration failed. Email may already be in use.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'var(--bg-primary)' }}
    >
      {/* Radial glow behind card */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse 700px 500px at 50% 50%, rgba(79,110,247,0.08) 0%, transparent 70%)',
        }}
      />

      <div
        className="relative w-full max-w-md rounded-2xl p-10 glow-blue"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border)',
        }}
      >
        {/* Logo */}
        <div className="flex flex-col items-center mb-8">
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center mb-3"
            style={{ background: 'var(--gradient-hero)' }}
          >
            <BarChart2 className="w-6 h-6 text-white" />
          </div>
          <h1 className="font-display font-bold text-2xl" style={{ color: 'var(--text-primary)' }}>
            StockIQ
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            {isLogin ? 'Sign in to your account' : 'Create your free account'}
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div className="relative">
              <User
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                name="username"
                type="text"
                placeholder="Username"
                required
                className="w-full pl-10 pr-4 py-3 text-sm"
                style={{ background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-primary)' }}
              />
            </div>
          )}

          <div className="relative">
            <Mail
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              name="email"
              type="email"
              placeholder="Email address"
              required
              className="w-full pl-10 pr-4 py-3 text-sm"
              style={{ background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="relative">
            <Lock
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              name="password"
              type={showPw ? 'text' : 'password'}
              placeholder="Password"
              required
              className="w-full pl-10 pr-10 py-3 text-sm"
              style={{ background: 'var(--bg-primary)', border: '1px solid var(--border)', borderRadius: '8px', color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <p className="text-sm rounded-lg px-3 py-2" style={{ background: 'rgba(239,68,68,0.08)', color: 'var(--accent-red)', border: '1px solid rgba(239,68,68,0.2)' }}>
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-gradient w-full py-3 rounded-lg text-sm flex items-center justify-center gap-2"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                {isLogin ? 'Sign In' : 'Create Account'}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {isLogin && (
          <div className="mt-5 rounded-xl bg-indigo-500/10 p-4 text-sm">
            <p className="font-semibold">Try StockIQ without signing up</p>
            <p className="my-2 break-words text-indigo-200">{demoEmail} · {demoPassword}</p>
            <button type="button" className="underline underline-offset-4"
              onClick={() => setTokens('demo', '')}>Open demo →</button>
          </div>
        )}

        {/* Toggle */}
        <div className="mt-6 text-center">
          <button
            onClick={() => { setIsLogin(!isLogin); setError(''); }}
            className="text-sm transition-colors hover:underline"
            style={{ color: 'var(--accent-blue)' }}
          >
            {isLogin ? "Don't have an account? Sign Up" : 'Already have an account? Sign In'}
          </button>
        </div>
      </div>
    </div>
  );
}
