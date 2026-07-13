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

function LandingPage() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLoading = useAuthStore((state) => state.isLoading);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-canvas">
        <span className="font-display text-2xl text-accent-warm">WorkSphere.</span>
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
        <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-warm text-white">
              <NavIcon name="dashboard" className="h-5 w-5" />
            </span>
            <span className="font-display text-lg text-ink-primary">WorkSphere</span>
          </div>
          <Link
            to="/login"
            className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg border border-stone-200/60 bg-card-base px-5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
          >
            Sign in
          </Link>
        </header>

        <main className="mx-auto max-w-3xl px-6 pb-24 pt-12 text-center sm:pt-20">
          <h1 className="font-display text-4xl leading-tight text-ink-primary sm:text-5xl">
            A connected workspace, built for your team
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-ink-muted sm:text-lg">
            Messaging, projects, calendar, and calls in one place, with everyone&apos;s presence
            visible in real time.
          </p>

          <div className="mt-8 flex justify-center">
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
            {FEATURES.map((feature) => (
              <div key={feature.icon} className="flex flex-col items-center gap-3">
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
      </div>
    </div>
  );
}

export default LandingPage;
