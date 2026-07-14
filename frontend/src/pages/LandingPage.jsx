import { Link, Navigate } from 'react-router-dom';
import NavIcon from '../components/layout/NavIcon';
import useAuthStore from '../store/authStore';

const FEATURES = [
  { icon: 'messages', title: 'Messaging', description: 'DMs & channels' },
  { icon: 'projects', title: 'Projects', description: 'Kanban boards' },
  { icon: 'calendar', title: 'Calendar', description: 'Events & sync' },
  { icon: 'calls', title: 'Calls', description: 'Voice calls' },
  { icon: 'directory', title: 'Directory', description: 'Live presence' },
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

function LandingPage() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-canvas">
        <span className="font-display text-2xl text-accent-warm">CentraSpace.</span>
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-warm-canvas">
      {/* Soft decorative glow — breaks up the flat canvas without adding visual noise. */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-48 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-accent-warm/10 blur-3xl" />
        <div className="absolute top-1/3 -right-32 h-80 w-80 rounded-full bg-accent-warm/10 blur-3xl" />
        <div className="absolute bottom-0 -left-32 h-72 w-72 rounded-full bg-accent-warm/5 blur-3xl" />
      </div>

      <div className="relative">
        <header className="motion-safe:animate-fade-in mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-warm text-white">
              <NavIcon name="dashboard" className="h-5 w-5" />
            </span>
            <span className="font-display text-lg text-ink-primary">CentraSpace</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg border border-stone-200/60 bg-card-base px-5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg bg-accent-warm px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
            >
              Create workspace
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-6 pb-24 pt-12 text-center sm:pt-20">
          <h1
            className="motion-safe:animate-slide-up font-display text-4xl leading-tight text-ink-primary sm:text-5xl"
            style={{ animationDelay: '0ms', animationFillMode: 'backwards' }}
          >
            A connected workspace, built for your team
          </h1>
          <p
            className="motion-safe:animate-slide-up mx-auto mt-4 max-w-xl text-base text-ink-muted sm:text-lg"
            style={{ animationDelay: '80ms', animationFillMode: 'backwards' }}
          >
            Messaging, projects, calendar, and calls in one place, with everyone&apos;s presence
            visible in real time.
          </p>

          <div
            className="motion-safe:animate-slide-up mt-6 flex justify-center"
            style={{ animationDelay: '120ms', animationFillMode: 'backwards' }}
            role="img"
            aria-label="Illustration of team members with real-time online status indicators"
          >
            <div className="flex -space-x-2">
              {TEAM_PRESENCE.map((member, index) => (
                <div key={member.initials} className="relative" aria-hidden="true">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ring-2 ring-warm-canvas ${AVATAR_VARIANTS[index % AVATAR_VARIANTS.length]}`}
                  >
                    {member.initials}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card-base ${
                      member.status === 'available' ? 'bg-status-available' : 'bg-status-offline'
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div
            className="motion-safe:animate-slide-up mt-8 flex justify-center"
            style={{ animationDelay: '160ms', animationFillMode: 'backwards' }}
          >
            {/* Not wired up yet — disabled until a real demo video/walkthrough link exists. */}
            <button
              type="button"
              disabled
              className="inline-flex h-11 min-h-[44px] cursor-not-allowed items-center justify-center rounded-lg bg-accent-warm px-5 text-sm font-medium text-white opacity-60"
            >
              View live demo
            </button>
          </div>

          <div className="mt-16 grid grid-cols-2 gap-10 sm:grid-cols-3 md:grid-cols-5">
            {FEATURES.map((feature, index) => (
              <div
                key={feature.icon}
                className="motion-safe:animate-slide-up flex flex-col items-center gap-3 rounded-2xl p-2 transition-all duration-200 [@media(hover:hover)]:hover:scale-[1.01] [@media(hover:hover)]:hover:shadow-card-hover"
                style={{ animationDelay: `${index * 50}ms`, animationFillMode: 'backwards' }}
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent-warm/10 text-accent-warm">
                  <NavIcon name={feature.icon} className="h-8 w-8" />
                </span>
                <span className="font-display text-base font-semibold text-ink-primary sm:text-lg">
                  {feature.title}
                </span>
                <span className="text-sm text-ink-muted">{feature.description}</span>
              </div>
            ))}
          </div>
        </main>

        <footer className="border-t border-stone-200/60 py-6 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} CentraSpace.
        </footer>
      </div>
    </div>
  );
}

export default LandingPage;
