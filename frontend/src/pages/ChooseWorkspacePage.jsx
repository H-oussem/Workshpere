import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import * as authService from '../services/auth.service';
import useAuthStore from '../store/authStore';

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent-warm';

// Reached after login when a session has zero or 2+ active workspace
// memberships — either picks one (switching re-signs the session cookie and
// does a full navigation into the app, see authStore.switchWorkspace) or
// creates a brand-new one from here. Sits outside ProtectedRoute (which
// redirects *to* this page when !hasActiveWorkspace), so it guards its own
// auth requirement inline, same pattern LandingPage.jsx uses.
function ChooseWorkspacePage() {
  const isAuthLoading = useAuthStore((state) => state.isLoading);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasActiveWorkspace = useAuthStore((state) => state.hasActiveWorkspace);
  const storeWorkspaces = useAuthStore((state) => state.workspaces);
  const switchWorkspace = useAuthStore((state) => state.switchWorkspace);
  const logout = useAuthStore((state) => state.logout);

  const [workspaces, setWorkspaces] = useState(storeWorkspaces);
  const [isLoading, setIsLoading] = useState(storeWorkspaces.length === 0);
  const [switchingId, setSwitchingId] = useState(null);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (storeWorkspaces.length > 0) return;

    let cancelled = false;
    authService
      .getMyWorkspaces()
      .then((response) => {
        if (cancelled) return;
        if (response.success) {
          setWorkspaces(response.data.workspaces || []);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [storeWorkspaces.length]);

  async function handleChoose(workspaceId) {
    setError('');
    setSwitchingId(workspaceId);
    try {
      await switchWorkspace(workspaceId);
    } catch (err) {
      setError(err.message || 'Failed to switch workspace');
      setSwitchingId(null);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setIsCreating(true);
    try {
      const response = await authService.createWorkspace(newWorkspaceName);
      if (!response.success) {
        setError(response.error || 'Failed to create workspace');
        return;
      }
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create workspace');
    } finally {
      setIsCreating(false);
    }
  }

  if (isAuthLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-warm-canvas">
        <span className="font-display text-2xl text-accent-warm">CentraSpace.</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (hasActiveWorkspace) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-warm-canvas px-4">
      <div className="w-full max-w-md rounded-xl bg-card-base p-8 shadow-premium-md">
        <h1 className="font-display text-2xl text-ink-primary">
          CentraSpace<span className="text-accent-warm">.</span>
        </h1>
        <p className="mt-1 text-sm text-ink-muted">Choose a workspace</p>

        {error && <p className="mt-4 text-sm text-semantic-error">{error}</p>}

        {isLoading ? (
          <p className="mt-6 text-sm text-ink-muted">Loading your workspaces…</p>
        ) : (
          <div className="mt-6 space-y-2">
            {workspaces.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => handleChoose(w.id)}
                disabled={switchingId !== null}
                className="flex w-full items-center justify-between rounded-lg border border-stone-200/60 bg-warm-surface px-4 py-3 text-left text-sm transition-colors hover:bg-card-base disabled:opacity-60"
              >
                <span className="font-medium text-ink-primary">{w.name}</span>
                <span className="text-xs text-ink-muted">
                  {switchingId === w.id ? 'Switching…' : w.role}
                </span>
              </button>
            ))}
            {workspaces.length === 0 && (
              <p className="text-sm text-ink-muted">
                You're not a member of any workspace yet — create one below.
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleCreate} className="mt-6 space-y-3 border-t border-stone-200/60 pt-6">
          <label htmlFor="newWorkspaceName" className="block text-sm text-ink-muted">
            Create a new workspace
          </label>
          <input
            id="newWorkspaceName"
            type="text"
            value={newWorkspaceName}
            onChange={(e) => setNewWorkspaceName(e.target.value)}
            placeholder="Workspace name"
            required
            className={INPUT_CLASS}
          />
          <button
            type="submit"
            disabled={isCreating}
            className="h-10 w-full rounded-lg bg-accent-warm text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isCreating ? 'Creating…' : 'Create workspace'}
          </button>
        </form>

        <button
          type="button"
          onClick={logout}
          className="mt-6 w-full text-center text-xs text-ink-muted hover:underline"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}

export default ChooseWorkspacePage;
