import { useEffect, useMemo, useState } from 'react';
import useProjectsStore from '../../store/projectsStore';
import { checkDuplicateTask } from '../../services/ai.service';
import {
  PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  buildAssigneeOptions,
} from '../../utils/selectOptions';
import SelectMenu from '../shared/SelectMenu';

function NewTaskModal() {
  const isOpen = useProjectsStore((state) => state.isNewTaskModalOpen);
  const projectId = useProjectsStore((state) => state.newTaskModalProjectId);
  const activeProject = useProjectsStore((state) => state.activeProject);
  const closeNewTaskModal = useProjectsStore((state) => state.closeNewTaskModal);
  const createTask = useProjectsStore((state) => state.createTask);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [deadline, setDeadline] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [status, setStatus] = useState('TODO');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(null);

  const members = activeProject?.members || [];
  const assigneeOptions = useMemo(() => buildAssigneeOptions(members), [members]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') closeNewTaskModal();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeNewTaskModal]);

  useEffect(() => {
    if (!isOpen) {
      setTitle('');
      setDescription('');
      setAssigneeId('');
      setDeadline('');
      setPriority('MEDIUM');
      setStatus('TODO');
      setIsSubmitting(false);
      setSubmitError(null);
      setIsCheckingDuplicate(false);
      setDuplicateWarning(null);
    }
  }, [isOpen]);

  if (!isOpen || !projectId) return null;

  async function performCreate() {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await createTask(projectId, {
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        priority,
        status,
      });
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to create task');
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || isSubmitting || isCheckingDuplicate) return;

    setIsCheckingDuplicate(true);
    setSubmitError(null);
    try {
      const result = await checkDuplicateTask(projectId, title.trim());
      setIsCheckingDuplicate(false);
      if (result.isDuplicate) {
        setDuplicateWarning(result);
        return;
      }
    } catch {
      // Fail open: an AI hiccup (quota, network, etc.) must never block task creation.
      setIsCheckingDuplicate(false);
    }

    await performCreate();
  }

  function handleCreateAnyway() {
    setDuplicateWarning(null);
    performCreate();
  }

  function handleCancelDuplicate() {
    setDuplicateWarning(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-primary/30 p-3 sm:p-4"
      onClick={closeNewTaskModal}
      role="presentation"
    >
      <div
        className="my-auto max-h-[min(90dvh,calc(100%-1.5rem))] w-full max-w-lg overflow-y-auto animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-4 shadow-modal sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="New task"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">New Task</h2>
          <button
            type="button"
            onClick={closeNewTaskModal}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <p className="mb-4 text-xs text-ink-muted">
          Project: <span className="font-medium text-ink-primary">{activeProject?.name}</span>
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
            placeholder="Task title"
            required
          />

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
            placeholder="Description (optional)"
            rows={2}
          />

          <SelectMenu
            value={assigneeId}
            onChange={setAssigneeId}
            options={assigneeOptions}
            placeholder="Assign to..."
            ariaLabel="Task assignee"
          />

          <div>
            <label htmlFor="new-task-deadline" className="mb-1 block text-xs font-medium text-ink-muted">
              Deadline (optional)
            </label>
            <input
              id="new-task-deadline"
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
            />
            <p className="mt-1 text-xs text-ink-muted">Type the date directly, or click the calendar icon to pick one.</p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <SelectMenu
              value={priority}
              onChange={setPriority}
              options={PRIORITY_OPTIONS}
              ariaLabel="Task priority"
            />
            <SelectMenu
              value={status}
              onChange={setStatus}
              options={TASK_STATUS_OPTIONS}
              ariaLabel="Task status"
            />
          </div>

          {submitError && <p className="text-sm text-semantic-error">{submitError}</p>}

          {duplicateWarning && (
            <div className="rounded-lg border border-semantic-warning/30 bg-semantic-warning/5 px-3 py-2.5">
              <p className="text-sm text-ink-primary">
                This looks similar to <span className="font-medium">"{duplicateWarning.matchedTitle}"</span> — create anyway?
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleCreateAnyway}
                  disabled={isSubmitting}
                  className="rounded-lg bg-accent-warm px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
                >
                  {isSubmitting ? 'Creating...' : 'Create anyway'}
                </button>
                <button
                  type="button"
                  onClick={handleCancelDuplicate}
                  className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-warm-surface"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {!duplicateWarning && (
            <button
              type="submit"
              disabled={isSubmitting || isCheckingDuplicate || !title.trim()}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {isSubmitting ? 'Creating...' : isCheckingDuplicate ? 'Checking...' : 'Create Task'}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

export default NewTaskModal;
