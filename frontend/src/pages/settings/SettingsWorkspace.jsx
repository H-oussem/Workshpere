import { useEffect, useState } from 'react';
import { getDepartmentMemberCount } from '../../services/workspace.service';
import useWorkspaceStore from '../../store/workspaceStore';
import ConfirmDialog from '../../components/shared/ConfirmDialog';

const INPUT_CLASS =
  'w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/30';

const CARD_CLASS =
  'mb-6 rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

function SettingsWorkspace() {
  const workspace = useWorkspaceStore((s) => s.workspace);
  const isLoading = useWorkspaceStore((s) => s.isLoading);
  const fetchWorkspace = useWorkspaceStore((s) => s.fetchWorkspace);
  const updateWorkspace = useWorkspaceStore((s) => s.updateWorkspace);

  const [name, setName] = useState('');
  const [departments, setDepartments] = useState([]);
  const [newDepartment, setNewDepartment] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [removeWarning, setRemoveWarning] = useState('');
  const [pendingRemoval, setPendingRemoval] = useState(null);

  useEffect(() => {
    if (!workspace) {
      fetchWorkspace();
    }
  }, [workspace, fetchWorkspace]);

  useEffect(() => {
    if (workspace) {
      setName(workspace.name || '');
      setDepartments(workspace.departments || []);
    }
  }, [workspace]);

  async function handleRemoveDepartment(dept) {
    setRemoveWarning('');
    try {
      const count = await getDepartmentMemberCount(dept);
      if (count > 0) {
        setPendingRemoval({ dept, count });
        return;
      }
      setDepartments((prev) => prev.filter((d) => d !== dept));
    } catch {
      setRemoveWarning(`Could not verify member count for "${dept}".`);
    }
  }

  function handleConfirmRemoveDepartment() {
    if (!pendingRemoval) return;
    setDepartments((prev) => prev.filter((d) => d !== pendingRemoval.dept));
    setPendingRemoval(null);
  }

  function handleAddDepartment() {
    const trimmed = newDepartment.trim();
    if (!trimmed) return;
    if (departments.some((d) => d.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMessage('Department already exists.');
      return;
    }
    setDepartments((prev) => [...prev, trimmed]);
    setNewDepartment('');
    setErrorMessage('');
  }

  async function handleSave(e) {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      await updateWorkspace({ name: name.trim(), departments });
      setSuccessMessage('Workspace settings saved.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setErrorMessage(err.response?.data?.error || err.message || 'Failed to save workspace');
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading && !workspace) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-8">
        <div className={CARD_CLASS}>
          <div className="space-y-4">
            <div className="h-6 w-48 animate-pulse rounded bg-stone-100" />
            <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
            <div className="h-24 animate-pulse rounded-lg bg-stone-100" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-8">
      <form onSubmit={handleSave}>
        <div className={CARD_CLASS}>
          <h2 className="font-display text-lg font-semibold text-ink-primary">Workspace</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Company name and departments used across the directory and member invites.
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="workspace-name" className="mb-1 block text-sm text-ink-muted">
                Company name
              </label>
              <input
                id="workspace-name"
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm text-ink-muted">Departments</label>
              <div className="flex flex-wrap gap-2">
                {departments.map((dept) => (
                  <span
                    key={dept}
                    className="inline-flex items-center gap-1 rounded-full border border-stone-200/60 bg-warm-surface px-3 py-1 text-sm text-ink-primary"
                  >
                    {dept}
                    <button
                      type="button"
                      onClick={() => handleRemoveDepartment(dept)}
                      className="text-ink-muted hover:text-semantic-error"
                      aria-label={`Remove ${dept}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              {removeWarning && (
                <p className="mt-2 text-xs text-semantic-warning">{removeWarning}</p>
              )}
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  placeholder="Add department..."
                  className={INPUT_CLASS}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDepartment();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleAddDepartment}
                  className="shrink-0 rounded-lg border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary hover:bg-warm-surface"
                >
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSaving || departments.length < 1}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
            {successMessage && (
              <span className="text-sm text-semantic-success">{successMessage}</span>
            )}
            {errorMessage && (
              <span className="text-sm text-semantic-error">{errorMessage}</span>
            )}
          </div>
        </div>
      </form>

      <ConfirmDialog
        isOpen={Boolean(pendingRemoval)}
        title="Remove department?"
        message={
          pendingRemoval
            ? `${pendingRemoval.count} member${pendingRemoval.count === 1 ? '' : 's'} still ha${
                pendingRemoval.count === 1 ? 's' : 've'
              } "${pendingRemoval.dept}" as their department. Remove anyway?`
            : ''
        }
        confirmLabel="Remove"
        cancelLabel="Cancel"
        isDestructive
        onConfirm={handleConfirmRemoveDepartment}
        onCancel={() => setPendingRemoval(null)}
      />
    </div>
  );
}

export default SettingsWorkspace;
