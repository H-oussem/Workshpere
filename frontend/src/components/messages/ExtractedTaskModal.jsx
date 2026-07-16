import { useEffect, useMemo, useState } from 'react';
import useMessagesStore from '../../store/messagesStore';
import useProjectsStore from '../../store/projectsStore';
import { buildAssigneeOptions } from '../../utils/selectOptions';
import SelectMenu from '../shared/SelectMenu';

const PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

function fuzzyMatchAssignee(members, assigneeName) {
  const needle = (assigneeName || '').trim().toLowerCase();
  if (!needle) return '';

  const match = members.find((m) => {
    const name = (m.user?.name || '').toLowerCase();
    if (!name) return false;
    return name === needle || name.includes(needle) || needle.includes(name.split(' ')[0]);
  });

  return match ? String(match.userId) : '';
}

function ExtractedTaskModal({ isOpen, onClose }) {
  const isExtractingTask = useMessagesStore((s) => s.isExtractingTask);
  const extractedTask = useMessagesStore((s) => s.extractedTask);
  const clearExtractedTask = useMessagesStore((s) => s.clearExtractedTask);

  const projects = useProjectsStore((s) => s.projects);
  const isLoadingProjects = useProjectsStore((s) => s.isLoadingProjects);
  const hasFetchedProjects = useProjectsStore((s) => s.hasFetchedProjects);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const fetchProject = useProjectsStore((s) => s.fetchProject);
  const activeProject = useProjectsStore((s) => s.activeProject);
  const createTask = useProjectsStore((s) => s.createTask);

  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (isOpen && !hasFetchedProjects) fetchProjects();
  }, [isOpen, hasFetchedProjects, fetchProjects]);

  // Prefill the editable fields as soon as the AI extraction result arrives.
  useEffect(() => {
    if (!extractedTask) return;
    setTitle(extractedTask.title || '');
    setDescription(extractedTask.description || '');
    setDueDate(extractedTask.dueDate || '');
    setPriority(PRIORITY_OPTIONS.some((o) => o.value === extractedTask.priority) ? extractedTask.priority : 'MEDIUM');
  }, [extractedTask]);

  const membersLoaded = Number(activeProject?.id) === Number(selectedProjectId);
  const members = membersLoaded ? activeProject.members || [] : [];
  const assigneeOptions = useMemo(() => buildAssigneeOptions(members), [members]);

  // Once the picked project's members are actually loaded, try to match the
  // AI's free-text assignee name — never blocks, the dropdown stays editable.
  useEffect(() => {
    if (!membersLoaded || !extractedTask) return;
    setAssigneeId(fuzzyMatchAssignee(members, extractedTask.assigneeName));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [membersLoaded]);

  useEffect(() => {
    if (!isOpen) {
      setSelectedProjectId(null);
      setTitle('');
      setDescription('');
      setAssigneeId('');
      setDueDate('');
      setPriority('MEDIUM');
      setIsSubmitting(false);
      setSubmitError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') handleClose();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  function handleClose() {
    clearExtractedTask();
    onClose();
  }

  async function handleSelectProject(projectId) {
    setSelectedProjectId(projectId);
    setIsLoadingMembers(true);
    try {
      await fetchProject(projectId);
    } finally {
      setIsLoadingMembers(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || !selectedProjectId || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await createTask(selectedProjectId, {
        title: title.trim(),
        description: description.trim() || undefined,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        deadline: dueDate ? new Date(dueDate).toISOString() : null,
        priority,
        status: 'TODO',
      });
      handleClose();
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to create task');
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-primary/30 p-3 sm:p-4"
      onClick={handleClose}
      role="presentation"
    >
      <div
        className="my-auto max-h-[min(90dvh,calc(100%-1.5rem))] w-full max-w-lg overflow-y-auto animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-4 shadow-modal sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Extracted task"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">
            Suggested task
          </h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {isExtractingTask ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : !extractedTask ? (
          <p className="text-sm text-semantic-error">Couldn't extract a task from this message.</p>
        ) : !selectedProjectId ? (
          <div>
            <p className="mb-3 text-sm text-ink-muted">Which project should this go in?</p>
            {isLoadingProjects ? (
              <div className="flex flex-col gap-2">
                {Array.from({ length: 3 }, (_, i) => (
                  <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <p className="text-sm text-ink-muted">No projects available. Create a project first.</p>
            ) : (
              <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => handleSelectProject(project.id)}
                    className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
                  >
                    {project.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <p className="text-xs text-ink-muted">
              Project: <span className="font-medium text-ink-primary">{activeProject?.name}</span>
            </p>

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

            {isLoadingMembers ? (
              <div className="h-10 animate-pulse rounded-lg bg-stone-100" />
            ) : (
              <SelectMenu
                value={assigneeId}
                onChange={setAssigneeId}
                options={assigneeOptions}
                placeholder="Assign to..."
                ariaLabel="Task assignee"
              />
            )}

            <SelectMenu
              value={priority}
              onChange={setPriority}
              options={PRIORITY_OPTIONS}
              ariaLabel="Task priority"
            />

            <div>
              <label htmlFor="extracted-task-due-date" className="mb-1 block text-xs font-medium text-ink-muted">
                Due date (optional)
              </label>
              <input
                id="extracted-task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none focus:ring-2 focus:ring-accent-warm/20"
              />
            </div>

            {submitError && <p className="text-sm text-semantic-error">{submitError}</p>}

            <button
              type="submit"
              disabled={isSubmitting || !title.trim()}
              className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {isSubmitting ? 'Creating...' : 'Create Task'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default ExtractedTaskModal;
