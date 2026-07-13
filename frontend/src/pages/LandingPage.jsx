import { Link, Navigate } from 'react-router-dom';
import NavIcon from '../components/layout/NavIcon';
import useAuthStore from '../store/authStore';

// TODO: replace with a real demo video/walkthrough link before this goes live.
const DEMO_VIDEO_URL = 'https://www.youtube.com';

const FEATURES = [
  { icon: 'messages', title: 'Messaging', description: 'DMs & channels' },
  { icon: 'projects', title: 'Projects', description: 'Kanban boards' },
  { icon: 'calendar', title: 'Calendar', description: 'Events & sync' },
  { icon: 'calls', title: 'Calls', description: 'Voice calls' },
  { icon: 'directory', title: 'Directory', description: 'Live presence' },
];

const signInButtonClass =
  'inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg border border-stone-200/60 bg-card-base px-5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface';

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
    <div className="min-h-screen bg-warm-canvas">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-warm text-white">
            <NavIcon name="dashboard" className="h-5 w-5" />
          </span>
          <span className="font-display text-lg text-ink-primary">WorkSphere</span>
        </div>
        <Link to="/login" className={signInButtonClass}>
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

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link to="/login" className={signInButtonClass}>
            Sign in
          </Link>
          <a
            href={DEMO_VIDEO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 min-h-[44px] items-center justify-center rounded-lg bg-accent-warm px-5 text-sm font-medium text-white transition-colors hover:bg-accent-hover"
          >
            View live demo
          </a>
        </div>

        <div className="mt-16 grid grid-cols-2 gap-8 sm:grid-cols-3 md:grid-cols-5">
          {FEATURES.map((feature) => (
            <div key={feature.icon} className="flex flex-col items-center gap-2">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-warm/10 text-accent-warm">
                <NavIcon name={feature.icon} className="h-6 w-6" />
              </span>
              <span className="font-display text-sm font-semibold text-ink-primary">
                {feature.title}
              </span>
              <span className="text-xs text-ink-muted">{feature.description}</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default LandingPage;
