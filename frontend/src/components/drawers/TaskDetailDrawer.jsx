import { useEffect, useMemo, useState } from 'react';
import MessageStream from '../shared/MessageStream';
import ConfirmDialog from '../shared/ConfirmDialog';
import SelectMenu from '../shared/SelectMenu';
import TaskPriorityBadge from '../projects/TaskPriorityBadge';
import TaskSubtasksSection from '../projects/TaskSubtasksSection';
import TaskBlockersSection from '../projects/TaskBlockersSection';
import { formatDeadline, getUnfinishedBlockers } from '../../utils/taskDisplay';
import { canManageTasks, isBoardLocked } from '../../utils/projectPermissions';
import {
  PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  buildAssigneeOptions,
} from '../../utils/selectOptions';
import useAuthStore from '../../store/authStore';
import useProjectsStore from '../../store/projectsStore';

const EMPTY_TASKS = [];
const EMPTY_COMMENTS = [];

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function TaskDetailDrawer({ projectId, projectStatus }) {
  const user = useAuthStore((state) => state.user);
  const activeTaskId = useProjectsStore((state) => state.activeTaskId);
  const tasks = useProjectsStore(
    (state) => state.tasksByProjectId[projectId] ?? EMPTY_TASKS
  );
  const activeProject = useProjectsStore((state) => state.activeProject);
  const commentsByTaskId = useProjectsStore((state) => state.commentsByTaskId);
  const isLoadingComments = useProjectsStore((state) => state.isLoadingComments);
  const isSendingComment = useProjectsStore((state) => state.isSendingComment);
  const isSavingTask = useProjectsStore((state) => state.isSavingTask);
  const closeTaskDrawer = useProjectsStore((state) => state.closeTaskDrawer);
  const setError = useProjectsStore((state) => state.setError);
  const updateTask = useProjectsStore((state) => state.updateTask);
  const deleteTask = useProjectsStore((state) => state.deleteTask);
  const fetchTaskComments = useProjectsStore((state) => state.fetchTaskComments);
  const addTaskComment = useProjectsStore((state) => state.addTaskComment);

  const task = tasks.find((t) => Number(t.id) === Number(activeTaskId));
  const comments = commentsByTaskId[activeTaskId] ?? EMPTY_COMMENTS;
  const canManage = canManageTasks(user?.role);
  const locked = isBoardLocked(projectStatus);
  const members = activeProject?.members || [];
  const assigneeOptions = useMemo(() => buildAssigneeOptions(members), [members]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [pendingDelete, setPendingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (activeTaskId && projectId) {
      fetchTaskComments(projectId, activeTaskId);
    }
  }, [activeTaskId, projectId, fetchTaskComments]);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
    }
  }, [task]);

  if (!activeTaskId || !task) return null;

  const assignee = task.assignee;
  const statusColor = STATUS_COLORS[assignee?.status] || STATUS_COLORS.OFFLINE;

  // Mirrors the board's guard: the status dropdown is a second way out of TODO, so
  // it needs the same client-side refusal. The server still 409s as the backstop.
  async function handleStatusChange(status) {
    if (locked) return;
    const blockers = getUnfinishedBlockers(task);
    if (status !== 'TODO' && blockers.length > 0) {
      setError(`Blocked by ${blockers.length} unfinished task${blockers.length === 1 ? '' : 's'}`);
      return;
    }
    try {
      await updateTask(projectId, task.id, { status });
    } catch {
      // Store surfaces the error through the banner.
    }
  }

  async function handleFieldSave(field, value) {
    if (!canManage || locked) return;
    try {
      await updateTask(projectId, task.id, { [field]: value });
    } catch {
      // Store surfaces the error through the banner.
    }
  }

  function handleDeleteClick() {
    if (!canManage) return;
    setPendingDelete(true);
  }

  async function handleConfirmDelete() {
    setIsDeleting(true);
    try {
      await deleteTask(projectId, task.id);
      closeTaskDrawer();
    } finally {
      setIsDeleting(false);
      setPendingDelete(false);
    }
  }

  async function handleSendComment(content) {
    await addTaskComment(projectId, task.id, content);
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="presentation">
      <div className="absolute inset-0 bg-ink-primary/20" onClick={closeTaskDrawer} />

      <aside className="relative z-10 flex h-full w-full max-w-md animate-slide-up flex-col border-l border-stone-200/60 bg-card-base shadow-modal">
        <header className="flex items-center justify-between border-b border-stone-200/60 px-4 py-3">
          <h2 className="font-display text-base font-semibold text-ink-primary">Task Details</h2>
          <button
            type="button"
            onClick={closeTaskDrawer}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-4 border-b border-stone-200/60 p-4">
            {canManage ? (
              <>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  onBlur={() => title !== task.title && handleFieldSave('title', title)}
                  disabled={locked || isSavingTask}
                  className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm font-semibold focus:border-accent-warm focus:outline-none disabled:opacity-60"
                />
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onBlur={() =>
                    description !== (task.description || '') &&
                    handleFieldSave('description', description)
                  }
                  disabled={locked || isSavingTask}
                  rows={3}
                  className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none disabled:opacity-60"
                  placeholder="Description"
                />
              </>
            ) : (
              <>
                <h3 className="text-sm font-semibold text-ink-primary">{task.title}</h3>
                {task.description && (
                  <p className="text-sm text-ink-muted">{task.description}</p>
                )}
              </>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-ink-muted">Status</label>
              <SelectMenu
                value={task.status}
                onChange={handleStatusChange}
                options={TASK_STATUS_OPTIONS}
                disabled={locked || isSavingTask}
                size="sm"
                className="min-w-[8.5rem]"
                ariaLabel="Task status"
              />

              <TaskPriorityBadge priority={task.priority} />
            </div>

            {canManage && (
              <div className="flex flex-col gap-3">
                <SelectMenu
                  value={task.assigneeId || ''}
                  onChange={(val) =>
                    handleFieldSave('assigneeId', val ? Number(val) : null)
                  }
                  options={assigneeOptions}
                  disabled={locked || isSavingTask}
                  size="sm"
                  ariaLabel="Task assignee"
                />

                <SelectMenu
                  value={task.priority}
                  onChange={(val) => handleFieldSave('priority', val)}
                  options={PRIORITY_OPTIONS}
                  disabled={locked || isSavingTask}
                  size="sm"
                  ariaLabel="Task priority"
                />

                <input
                  type="datetime-local"
                  value={task.deadline ? new Date(task.deadline).toISOString().slice(0, 16) : ''}
                  onChange={(e) =>
                    handleFieldSave(
                      'deadline',
                      e.target.value ? new Date(e.target.value).toISOString() : null
                    )
                  }
                  disabled={locked || isSavingTask}
                  title="Type the date directly, or click the calendar icon to pick one."
                  className="rounded-lg border border-stone-200/60 bg-warm-surface px-2 py-1 text-xs focus:border-accent-warm focus:outline-none disabled:opacity-60"
                />
              </div>
            )}

            {assignee && (
              <div className="flex items-center gap-2">
                <div className="relative">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-warm-surface text-xs font-semibold">
                    {assignee.avatar ? (
                      <img src={assignee.avatar} alt={assignee.name} className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      getInitials(assignee.name)
                    )}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
                  />
                </div>
                <span className="text-sm text-ink-primary">{assignee.name}</span>
                {task.deadline && !canManage && (
                  <span className="text-xs text-ink-muted">{formatDeadline(task.deadline)}</span>
                )}
              </div>
            )}

            {canManage && (
              <button
                type="button"
                onClick={handleDeleteClick}
                disabled={locked}
                className="text-sm text-semantic-error hover:underline disabled:opacity-60"
              >
                Delete task
              </button>
            )}
          </div>

          <TaskSubtasksSection
            projectId={projectId}
            task={task}
            canManage={canManage}
            locked={locked}
            isSavingTask={isSavingTask}
          />

          <TaskBlockersSection
            projectId={projectId}
            task={task}
            tasks={tasks}
            canManage={canManage}
            locked={locked}
            isSavingTask={isSavingTask}
          />

          <div className="flex min-h-[280px] flex-col">
            <p className="border-b border-stone-200/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
              Comments
            </p>
            <MessageStream
              items={comments}
              currentUserId={user?.id}
              onSend={handleSendComment}
              isLoading={isLoadingComments}
              isSending={isSendingComment}
              layoutVariant="standard"
              showReadReceipts={false}
              showAttachments={false}
              emptyMessage="No comments yet."
            />
          </div>
        </div>
      </aside>

      <ConfirmDialog
        isOpen={pendingDelete}
        title="Delete task?"
        message="This task will be permanently removed. This action cannot be undone."
        confirmLabel="Delete task"
        cancelLabel="Cancel"
        isDestructive
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !isDeleting && setPendingDelete(false)}
      />
    </div>
  );
}

export default TaskDetailDrawer;
