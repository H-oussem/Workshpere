import { useEffect, useRef, useState } from 'react';
import useAuthStore from '../../store/authStore';
import * as authService from '../../services/auth.service';
import NavIcon from './NavIcon';

function WorkspaceSwitcher({ expanded }) {
  const workspaceName = useAuthStore((s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId)?.name);
  const workspaces = useAuthStore((s) => s.workspaces);
  const activeWorkspaceId = useAuthStore((s) => s.activeWorkspaceId);
  const switchWorkspace = useAuthStore((s) => s.switchWorkspace);
  const refreshWorkspaces = useAuthStore((s) => s.refreshWorkspaces);

  const [isOpen, setIsOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [isSubmittingCreate, setIsSubmittingCreate] = useState(false);
  const [error, setError] = useState('');
  const containerRef = useRef(null);

  const displayName = workspaceName || 'CentraSpace';

  useEffect(() => {
    if (!isOpen) return undefined;
    refreshWorkspaces();

    function handlePointerDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setIsCreating(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen, refreshWorkspaces]);

  async function handleSwitch(workspaceId) {
    if (workspaceId === activeWorkspaceId) {
      setIsOpen(false);
      return;
    }
    setSwitchingId(workspaceId);
    setError('');
    try {
      await switchWorkspace(workspaceId);
    } catch (err) {
      setError(err.message || 'Failed to switch workspace');
      setSwitchingId(null);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!newWorkspaceName.trim() || isSubmittingCreate) return;

    setIsSubmittingCreate(true);
    setError('');
    try {
      const response = await authService.createWorkspace(newWorkspaceName.trim());
      if (!response.success) {
        setError(response.error || 'Failed to create workspace');
        return;
      }
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create workspace');
    } finally {
      setIsSubmittingCreate(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        title={!expanded ? displayName : undefined}
        className={`flex items-center rounded-lg transition-colors hover:bg-warm-surface/60 active:scale-[0.98] ${
          expanded ? 'w-full justify-between gap-2 px-1 py-1' : 'h-10 w-10 justify-center'
        }`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label="Switch workspace"
      >
        {expanded ? (
          <>
            <span className="min-w-0 truncate font-display text-lg font-semibold text-ink-primary">
              {displayName}
              <span className="text-accent-warm">.</span>
            </span>
            <NavIcon name="chevronDown" className="h-4 w-4 shrink-0 text-ink-muted" />
          </>
        ) : (
          <span className="font-display text-xl font-bold text-accent-warm">
            {displayName.charAt(0).toUpperCase()}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="absolute left-0 top-full z-50 mt-1.5 w-72 animate-fade-in overflow-hidden rounded-xl border border-stone-200/60 bg-card-base py-1 shadow-premium-lg"
          role="listbox"
          aria-label="Workspaces"
        >
          <div className="max-h-64 overflow-y-auto">
            {workspaces.map((ws) => {
              const isCurrent = ws.id === activeWorkspaceId;
              const isSwitching = switchingId === ws.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  disabled={switchingId !== null}
                  onClick={() => handleSwitch(ws.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors hover:bg-warm-surface disabled:cursor-not-allowed ${
                    isCurrent ? 'bg-accent-warm/5' : ''
                  }`}
                >
                  <span className="min-w-0 truncate font-medium text-ink-primary">{ws.name}</span>
                  <span className="shrink-0 text-xs text-ink-muted">
                    {isSwitching ? 'Switching…' : isCurrent ? 'Current' : ws.role}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="my-1 border-t border-stone-200/60" />

          {isCreating ? (
            <form onSubmit={handleCreate} className="px-3 py-2.5">
              <input
                type="text"
                autoFocus
                value={newWorkspaceName}
                onChange={(e) => setNewWorkspaceName(e.target.value)}
                placeholder="Workspace name"
                className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-2.5 py-1.5 text-sm focus:border-accent-warm focus:outline-none"
              />
              <div className="mt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreating(false);
                    setNewWorkspaceName('');
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs text-ink-muted hover:bg-warm-surface"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingCreate || !newWorkspaceName.trim()}
                  className="rounded-lg bg-accent-warm px-2.5 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-60"
                >
                  {isSubmittingCreate ? 'Creating…' : 'Create'}
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-accent-warm hover:bg-warm-surface"
            >
              + Create workspace
            </button>
          )}

          {error && <p className="px-3 pb-2 text-xs text-semantic-error">{error}</p>}
        </div>
      )}
    </div>
  );
}

export default WorkspaceSwitcher;
