import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as authService from '../services/auth.service';
import NavIcon from '../components/layout/NavIcon';
import useAuthStore from '../store/authStore';
import useMessagesStore from '../store/messagesStore';

const FEATURES = [
  { icon: 'messages', title: 'Messaging' },
  { icon: 'projects', title: 'Projects' },
  { icon: 'calendar', title: 'Calendar' },
  { icon: 'calls', title: 'Calls' },
  { icon: 'directory', title: 'Directory' },
];

const AVATAR_VARIANTS = [
  'bg-accent-warm/10 text-accent-warm',
  'bg-stone-200 text-ink-primary',
  'bg-stone-300 text-ink-muted',
  'bg-warm-surface text-ink-primary border border-stone-300',
];

// Illustrative only — not real seeded users or a live presence pull.
const TEAM_PRESENCE = [
  { initials: 'HS', status: 'available' },
  { initials: 'KL', status: 'available' },
  { initials: 'AM', status: 'available' },
  { initials: 'JR', status: 'offline' },
];

// Mirrors LoginPanel.jsx's local icon components (same viewBox/stroke
// conventions) — update both if this style changes.
function BuildingIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 21V5a1 1 0 011-1h6a1 1 0 011 1v16M4 21h16M12 21v-6a1 1 0 011-1h4a1 1 0 011 1v6M7 7h1m-1 4h1m-1 4h1m4-8h1m-1 4h1"
      />
    </svg>
  );
}

function UserIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21a8 8 0 0116 0"
      />
    </svg>
  );
}

function MailIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3 7l9 6 9-6M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z"
      />
    </svg>
  );
}

function LockIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} {...props}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zM8 11V7a4 4 0 118 0v4"
      />
    </svg>
  );
}

const FIELD_INPUT_CLASS =
  'h-12 w-full rounded-lg border border-stone-200/60 bg-warm-surface pl-12 pr-4 text-base text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

const TEMPLATE_OPTIONS = [
  {
    value: 'software',
    title: 'Software team',
    description: '"general" & "random" channels, a starter project',
  },
  {
    value: 'marketing',
    title: 'Marketing team',
    description: '"general" channel, a campaign project',
  },
  {
    value: 'solo',
    title: 'Just us',
    description: 'Start with a blank workspace',
  },
];

function SignupPage() {
  const navigate = useNavigate();
  const establishSession = useAuthStore((state) => state.establishSession);
  const resetSession = useMessagesStore((state) => state.resetSession);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [template, setTemplate] = useState('solo');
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
      const response = await authService.signup({ name, email, password, workspaceName, template });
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-warm-canvas px-4 py-12">
      {/* Mirrors the glow treatment in LandingPage.jsx/LoginPanel.jsx — update all three if this changes. */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-48 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-accent-warm/10 blur-3xl" />
        <div className="absolute top-1/3 -right-32 h-80 w-80 rounded-full bg-accent-warm/10 blur-3xl" />
        <div className="absolute bottom-0 -left-32 h-72 w-72 rounded-full bg-accent-warm/5 blur-3xl" />
      </div>

      <div className="motion-safe:animate-slide-up relative flex w-full max-w-lg overflow-hidden rounded-2xl bg-card-base shadow-premium-md md:max-w-4xl lg:max-w-5xl">
        {/* Brand panel — hidden on mobile so signup stays fast and simple there. */}
        <div className="hidden w-1/2 flex-col justify-center gap-8 border-r border-stone-200/60 bg-warm-surface p-12 md:flex">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-warm text-white">
              <NavIcon name="dashboard" className="h-6 w-6" />
            </span>
            <span className="font-display text-xl text-ink-primary">CentraSpace</span>
          </div>

          <p className="font-display text-2xl leading-snug text-ink-primary">
            Bring your whole team into one connected workspace.
          </p>

          <div className="grid grid-cols-2 gap-5">
            {FEATURES.map((feature) => (
              <div key={feature.icon} className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-warm/10 text-accent-warm">
                  <NavIcon name={feature.icon} className="h-5 w-5" />
                </span>
                <span className="text-base font-medium text-ink-primary">{feature.title}</span>
              </div>
            ))}
          </div>

          {/* Mirrors the presence-dot cluster in LandingPage.jsx/LoginPanel.jsx — update all three if this changes. */}
          <div
            className="flex"
            role="img"
            aria-label="Illustration of team members with real-time online status indicators"
          >
            <div className="flex -space-x-3">
              {TEAM_PRESENCE.map((member, index) => (
                <div key={member.initials} className="relative" aria-hidden="true">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold ring-2 ring-warm-surface ${AVATAR_VARIANTS[index % AVATAR_VARIANTS.length]}`}
                  >
                    {member.initials}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-warm-surface ${
                      member.status === 'available' ? 'bg-status-available' : 'bg-status-offline'
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Form panel */}
        <div className="w-full p-10 md:w-1/2">
          <div className="mx-auto max-w-md">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-warm text-white">
                <NavIcon name="dashboard" className="h-6 w-6" />
              </span>
              <span className="font-display text-xl text-ink-primary">CentraSpace</span>
            </div>
            <h1 className="mt-8 font-display text-3xl text-ink-primary">Create your workspace</h1>

            <form onSubmit={handleSubmit} className="mt-10 space-y-6">
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Workspace
                </p>
                <div className="relative">
                  <label htmlFor="workspaceName" className="sr-only">
                    Workspace name
                  </label>
                  <BuildingIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
                  />
                  <input
                    id="workspaceName"
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder="Acme Inc"
                    required
                    className={FIELD_INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="border-t border-stone-200/60 pt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Starting point
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {TEMPLATE_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTemplate(option.value)}
                      aria-pressed={template === option.value}
                      className={`flex min-h-11 flex-col items-start gap-0.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        template === option.value
                          ? 'border-accent-warm bg-accent-warm/10'
                          : 'border-stone-200/60 hover:bg-warm-surface'
                      }`}
                    >
                      <span className="text-sm font-medium text-ink-primary">{option.title}</span>
                      <span className="text-xs text-ink-muted">{option.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-stone-200/60 pt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Your account
                </p>
                <div className="space-y-4">
                  <div className="relative">
                    <label htmlFor="name" className="sr-only">
                      Your name
                    </label>
                    <UserIcon
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
                    />
                    <input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full name"
                      required
                      autoComplete="name"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>

                  <div className="relative">
                    <label htmlFor="email" className="sr-only">
                      Email
                    </label>
                    <MailIcon
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
                    />
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      autoComplete="email"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>

                  <div className="relative">
                    <label htmlFor="password" className="sr-only">
                      Password
                    </label>
                    <LockIcon
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted"
                    />
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              {error && <p className="text-sm text-semantic-error">{error}</p>}

              <button
                type="submit"
                disabled={isSubmitting}
                className="h-12 w-full rounded-lg bg-accent-warm text-base font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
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
      </div>
    </div>
  );
}

export default SignupPage;
