import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authService from '../services/auth.service';
import useAuthStore from '../store/authStore';
import useMessagesStore from '../store/messagesStore';

function LoginPanel() {
  const navigate = useNavigate();
  const setUser = useAuthStore((state) => state.setUser);
  const resetSession = useMessagesStore((state) => state.resetSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const response = await authService.login(email, password);
      if (response.success) {
        resetSession();
        setUser(response.data.user);
        navigate('/dashboard');
      } else {
        setError(response.error || 'Sign in failed');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Sign in failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-canvas px-4">
      <div className="w-full max-w-md rounded-xl bg-card-base p-8 shadow-premium-md">
        <h1 className="font-display text-2xl text-ink-primary">
          WorkSphere<span className="text-accent-warm">.</span>
        </h1>
        <p className="mt-1 text-sm text-ink-muted">Sign in to your workspace</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="email" className="sr-only">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              required
              autoComplete="email"
              className="h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm"
            />
          </div>

          <div>
            <label htmlFor="password" className="sr-only">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              required
              autoComplete="current-password"
              className="h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm"
            />
          </div>

          {error && <p className="text-sm text-semantic-error">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full rounded-lg bg-accent-warm text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default LoginPanel;
