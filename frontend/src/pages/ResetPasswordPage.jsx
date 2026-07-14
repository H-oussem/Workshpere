import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import * as authService from '../services/auth.service';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

// Handles password-RESET links only. Admin-invite links now go through
// /accept-invite (AcceptInvitePage.jsx) — invites moved off the shared
// EmailToken/reset-password flow to WorkspaceInvite as part of the
// multi-tenant pivot, since an invite targets a (email, workspace, role)
// triple, not a global user account.
function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [userEmail, setUserEmail] = useState('');
  const [isValidating, setIsValidating] = useState(true);
  const [validationError, setValidationError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!token) {
      setIsValidating(false);
      setValidationError('This link has expired or is invalid.');
      return undefined;
    }

    let cancelled = false;

    async function validate() {
      setIsValidating(true);
      setValidationError('');
      try {
        const response = await authService.validateResetToken(token);
        if (cancelled) return;
        if (response.success) {
          setUserEmail(response.data.email || '');
        } else {
          setValidationError('This link has expired or is invalid.');
        }
      } catch {
        if (!cancelled) {
          setValidationError('This link has expired or is invalid.');
        }
      } finally {
        if (!cancelled) setIsValidating(false);
      }
    }

    validate();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authService.resetPassword(token, password);
      if (!response.success) {
        setError(response.error || 'Reset failed');
        return;
      }

      navigate('/login', {
        replace: true,
        state: { message: 'Password updated — please sign in.' },
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Reset failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-canvas px-4">
      <div className="w-full max-w-md rounded-xl bg-card-base p-8 shadow-premium-md">
        <h1 className="font-display text-2xl text-ink-primary">
          CentraSpace<span className="text-accent-warm">.</span>
        </h1>

        {isValidating && (
          <p className="mt-4 text-sm text-ink-muted">Validating link…</p>
        )}

        {!isValidating && validationError && (
          <>
            <p className="mt-4 text-sm text-semantic-error">{validationError}</p>
            <p className="mt-6 text-center text-sm text-ink-muted">
              <Link to="/login" className="text-accent-warm hover:underline">
                Back to sign in
              </Link>
            </p>
          </>
        )}

        {!isValidating && !validationError && (
          <>
            <p className="mt-1 text-sm text-ink-muted">Choose a new password</p>
            {userEmail && (
              <p className="mt-1 text-xs text-ink-muted">{userEmail}</p>
            )}

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <div>
                <label htmlFor="new-password" className="mb-1 block text-sm text-ink-muted">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label htmlFor="confirm-password" className="mb-1 block text-sm text-ink-muted">
                  Confirm password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
                {isSubmitting ? 'Saving…' : 'Update password'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export default ResetPasswordPage;
