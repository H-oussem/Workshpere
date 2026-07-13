import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as authService from '../services/auth.service';
import useAuthStore from '../store/authStore';
import useMessagesStore from '../store/messagesStore';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

function SignupPage() {
  const navigate = useNavigate();
  const establishSession = useAuthStore((state) => state.establishSession);
  const resetSession = useMessagesStore((state) => state.resetSession);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authService.signup({ name, email, password, workspaceName });
      if (!response.success) {
        setError(response.error || 'Sign up failed');
        return;
      }

      resetSession();
      establishSession(response.data.user, {
        workspaces: response.data.workspaces,
        activeWorkspaceId: response.data.activeWorkspaceId,
        hasActiveWorkspace: response.data.hasActiveWorkspace,
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Sign up failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-canvas px-4">
      <div className="w-full max-w-md rounded-xl bg-card-base p-8 shadow-premium-md">
        <h1 className="font-display text-2xl text-ink-primary">
          WorkSphere<span className="text-accent-warm">.</span>
        </h1>
        <p className="mt-1 text-sm text-ink-muted">Create your workspace</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="workspaceName" className="mb-1 block text-sm text-ink-muted">
              Workspace name
            </label>
            <input
              id="workspaceName"
              type="text"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
              placeholder="Acme Inc"
              required
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="name" className="mb-1 block text-sm text-ink-muted">
              Your name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full name"
              required
              autoComplete="name"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="email" className="mb-1 block text-sm text-ink-muted">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              autoComplete="email"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm text-ink-muted">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
              autoComplete="new-password"
              className={INPUT_CLASS}
            />
          </div>

          {error && <p className="text-sm text-semantic-error">{error}</p>}

          <button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full rounded-lg bg-accent-warm text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Creating your workspace…' : 'Create workspace'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link to="/login" className="text-accent-warm hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default SignupPage;
