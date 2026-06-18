import { useEffect, useState } from 'react';
import UserPicker from '../messages/UserPicker';
import useAuthStore from '../../store/authStore';
import useProjectsStore from '../../store/projectsStore';

function NewProjectModal() {
  const isOpen = useProjectsStore((state) => state.isNewProjectModalOpen);
  const closeNewProjectModal = useProjectsStore((state) => state.closeNewProjectModal);
  const createProject = useProjectsStore((state) => state.createProject);
  const currentUserId = useAuthStore((state) => state.user?.id);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') closeNewProjectModal();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeNewProjectModal]);

  useEffect(() => {
    if (!isOpen) {
      setName('');
      setDescription('');
      setSelectedMemberIds([]);
      setIsSubmitting(false);
      setSubmitError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function toggleMember(userId) {
    const id = Number(userId);
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await createProject({
        name: name.trim(),
        description: description.trim() || undefined,
        memberIds: selectedMemberIds.filter((id) => id !== currentUserId),
      });
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to create project');
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-primary/30 p-3 sm:p-4"
      onClick={closeNewProjectModal}
      role="presentation"
    >
      <div
        className="my-auto max-h-[min(90dvh,calc(100%-1.5rem))] w-full max-w-md overflow-y-auto animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-4 shadow-modal sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="New project"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">New Project</h2>
          <button
            type="button"
            onClick={closeNewProjectModal}
            className="text-ink-muted hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
              placeholder="Project name"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
              placeholder="Optional description"
              rows={3}
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-ink-muted">Members</label>
            <UserPicker
              selectedIds={selectedMemberIds}
              onToggle={toggleMember}
              onChangeSelectedIds={setSelectedMemberIds}
              multiSelect
              excludeIds={[currentUserId]}
            />
          </div>

          {submitError && (
            <p className="text-sm text-semantic-error">{submitError}</p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !name.trim()}
            className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Creating...' : 'Create Project'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default NewProjectModal;
