import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as authService from '../services/auth.service';
import useAuthStore from '../store/authStore';
import useMessagesStore from '../store/messagesStore';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

// Strict server-side contract this page reflects (see users.service.js's
// acceptInvite): a new email needs name+password to create an account; an
// existing email must be authenticated as that exact address — never lets
// an arbitrary logged-in session attach itself to the invited workspace.
function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const navigate = useNavigate();
  const establishSession = useAuthStore((state) => state.establishSession);
  const resetSession = useMessagesStore((state) => state.resetSession);

  const [phase, setPhase] = useState('checking'); // checking | needsAccount | error
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function attempt(overrides) {
    if (!token) {
      setPhase('error');
      setError('This invite link is missing a token.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const response = await authService.acceptInvite({ token, ...overrides });

      if (response.requiresLogin) {
        navigate(`/login?redirectTo=${encodeURIComponent(`/accept-invite?token=${token}`)}`, {
          replace: true,
          state: { message: `Log in as ${response.email} to accept this invite.` },
        });
        return;
      }

      if (response.needsAccount) {
        setPhase('needsAccount');
        return;
      }

      if (response.success) {
        resetSession();
        establishSession(response.data.user, {
          activeWorkspaceId: response.data.activeWorkspaceId,
          hasActiveWorkspace: true,
          workspaces: [],
        });
        navigate('/dashboard', { replace: true });
        return;
      }

      setPhase('error');
      setError(response.error || 'This invite is invalid or has expired.');
    } catch (err) {
      setPhase('error');
      setError(err.response?.data?.error || 'This invite is invalid or has expired.');
    } finally {
      setIsSubmitting(false);
    }
  }

  useEffect(() => {
    attempt();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  function handleCreateAccount(e) {
    e.preventDefault();
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    attempt({ name, password });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-canvas px-4">
      <div className="w-full max-w-md rounded-xl bg-card-base p-8 shadow-premium-md">
        <h1 className="font-display text-2xl text-ink-primary">
          CentraSpace<span className="text-accent-warm">.</span>
        </h1>

        {phase === 'checking' && (
          <p className="mt-4 text-sm text-ink-muted">Checking your invite…</p>
        )}

        {phase === 'error' && (
          <>
            <p className="mt-4 text-sm text-semantic-error">{error}</p>
            <p className="mt-6 text-center text-sm text-ink-muted">
              <Link to="/login" className="text-accent-warm hover:underline">
                Back to sign in
              </Link>
            </p>
          </>
        )}

        {phase === 'needsAccount' && (
          <>
            <p className="mt-1 text-sm text-ink-muted">
              Set your name and password to activate your account
            </p>

            <form onSubmit={handleCreateAccount} className="mt-8 space-y-4">
              <div>
                <label htmlFor="name" className="mb-1 block text-sm text-ink-muted">
                  Your name
                </label>
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoComplete="name"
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
                {isSubmitting ? 'Activating…' : 'Activate account'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default AcceptInvitePage;
