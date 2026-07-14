import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as authService from '../services/auth.service';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setIsSubmitting(true);

    try {
      const response = await authService.forgotPassword(email.trim());
      if (response.success) {
        setSuccessMessage(
          response.data?.message ||
            'If an account exists for that email, a reset link has been sent.'
        );
      } else {
        setError(response.error || 'Request failed');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Request failed');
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
        <p className="mt-1 text-sm text-ink-muted">Reset your password</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="forgot-email" className="mb-1 block text-sm text-ink-muted">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className={INPUT_CLASS}
            />
          </div>

          {error && <p className="text-sm text-semantic-error">{error}</p>}
          {successMessage && (
            <p className="text-sm text-ink-primary">{successMessage}</p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="h-10 w-full rounded-lg bg-accent-warm text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Sending…' : 'Send reset link'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-ink-muted">
          <Link to="/login" className="text-accent-warm hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default ForgotPasswordPage;
