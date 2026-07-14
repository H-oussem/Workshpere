import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import UserPicker from '../messages/UserPicker';
import useAuthStore from '../../store/authStore';
import useCalendarStore from '../../store/calendarStore';
import useDashboardStore from '../../store/dashboardStore';
import {
  EVENT_TYPE_META,
  canEditEvent,
  cloneEventForEdit,
  formatEventTime,
  getEventProjectId,
  getParticipantUserIds,
  toLocalInputString,
  toUTCISOString,
} from '../../utils/eventDisplay';

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  const sortedA = [...a].map(Number).sort((x, y) => x - y);
  const sortedB = [...b].map(Number).sort((x, y) => x - y);
  return sortedA.every((val, i) => val === sortedB[i]);
}

function EventDetailModal() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const selectedEventId = useCalendarStore((s) => s.selectedEventId);
  const events = useCalendarStore((s) => s.events);
  const clearSelectedEvent = useCalendarStore((s) => s.clearSelectedEvent);
  const updateEvent = useCalendarStore((s) => s.updateEvent);
  const deleteEvent = useCalendarStore((s) => s.deleteEvent);
  const isSaving = useCalendarStore((s) => s.isSaving);

  const event = useMemo(
    () => events.find((e) => Number(e.id) === Number(selectedEventId)) || null,
    [events, selectedEventId]
  );

  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [hasParticipantChanges, setHasParticipantChanges] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const isDeadline = Boolean(event?.taskId);
  const meta = event ? EVENT_TYPE_META[event.type] || EVENT_TYPE_META.MEETING : null;
  const canEdit = event && !isDeadline && canEditEvent(event, user?.id, user?.role);
  const projectId = event ? getEventProjectId(event) : null;

  function refreshDashboardIfNeeded() {
    if (location.pathname.startsWith('/dashboard')) {
      useDashboardStore.getState().fetchUpcomingEvents();
    }
  }

  useEffect(() => {
    if (!selectedEventId) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') {
        if (isEditing) {
          setIsEditing(false);
          setEditDraft(null);
          setHasParticipantChanges(false);
          setSubmitError(null);
        } else {
          clearSelectedEvent();
        }
      }
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [selectedEventId, isEditing, clearSelectedEvent]);

  useEffect(() => {
    setIsEditing(false);
    setEditDraft(null);
    setHasParticipantChanges(false);
    setSubmitError(null);
    setShowDeleteConfirm(false);
  }, [selectedEventId]);

  if (!selectedEventId || !event) return null;

  function handleClose() {
    clearSelectedEvent();
  }

  function handleStartEdit() {
    setEditDraft(cloneEventForEdit(event));
    setHasParticipantChanges(false);
    setSubmitError(null);
    setIsEditing(true);
  }

  function handleCancelEdit() {
    setIsEditing(false);
    setEditDraft(null);
    setHasParticipantChanges(false);
    setSubmitError(null);
  }

  function updateDraft(field, value) {
    setEditDraft((prev) => ({ ...prev, [field]: value }));
  }

  function setParticipantIds(ids) {
    const nextIds = ids.map(Number);
    const initialIds = getParticipantUserIds(event);
    setHasParticipantChanges(!arraysEqual(nextIds, initialIds));
    setEditDraft((prev) => ({ ...prev, participantIds: nextIds }));
  }

  function toggleParticipant(userId) {
    const id = Number(userId);
    setEditDraft((prev) => {
      const nextIds = prev.participantIds.includes(id)
        ? prev.participantIds.filter((p) => p !== id)
        : [...prev.participantIds, id];
      const initialIds = getParticipantUserIds(event);
      setHasParticipantChanges(!arraysEqual(nextIds, initialIds));
      return { ...prev, participantIds: nextIds };
    });
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!editDraft || isSaving) return;

    const patch = {
      title: editDraft.title.trim(),
      startTime: editDraft.startTime,
      endTime: editDraft.endTime,
    };

    if (event.type === 'MEETING') {
      if (hasParticipantChanges) {
        if (editDraft.participantIds.length < 1) {
          setSubmitError('Meetings require at least one participant');
          return;
        }
        patch.participantIds = editDraft.participantIds.map(Number);
      }
    }

    setSubmitError(null);
    try {
      await updateEvent(event.id, patch);
      setIsEditing(false);
      setEditDraft(null);
      setHasParticipantChanges(false);
      refreshDashboardIfNeeded();
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to update event');
    }
  }

  async function handleDelete() {
    if (isSaving) return;
    try {
      await deleteEvent(event.id);
      refreshDashboardIfNeeded();
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to delete event');
      setShowDeleteConfirm(false);
    }
  }

  function handleOpenInProject() {
    if (!projectId || !event.taskId) return;
    clearSelectedEvent();
    navigate(`/projects/${projectId}?activeTask=${event.taskId}`);
  }

  const participantNames =
    event.participants
      ?.map((p) => p.user?.name)
      .filter(Boolean)
      .join(', ') || 'None';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/30 p-4"
      onClick={handleClose}
      role="presentation"
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Event details"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-ink-primary">
              {isEditing ? 'Edit Event' : 'Event Details'}
            </h2>
            {meta && (
              <span
                className={`rounded px-2 py-0.5 text-xs font-medium ${meta.chipClass}`}
              >
                {meta.label}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-ink-muted hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {isDeadline && (
          <div className="mb-4 rounded-lg border border-semantic-warning/30 bg-semantic-warning/5 px-3 py-2">
            <p className="text-sm text-ink-primary">
              Task deadline — managed via Projects
            </p>
            {projectId && (
              <button
                type="button"
                onClick={handleOpenInProject}
                className="mt-2 text-sm font-medium text-accent-warm hover:text-accent-hover"
              >
                Open in Project →
              </button>
            )}
          </div>
        )}

        {isEditing && editDraft ? (
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Title</label>
              <input
                value={editDraft.title}
                onChange={(e) => updateDraft('title', e.target.value)}
                className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-muted">Start</label>
                <input
                  type="datetime-local"
                  value={toLocalInputString(editDraft.startTime)}
                  onChange={(e) =>
                    updateDraft('startTime', toUTCISOString(e.target.value))
                  }
                  className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-muted">End</label>
                <input
                  type="datetime-local"
                  value={toLocalInputString(editDraft.endTime)}
                  onChange={(e) =>
                    updateDraft(
                      'endTime',
                      e.target.value ? toUTCISOString(e.target.value) : null
                    )
                  }
                  className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
                />
              </div>
            </div>
            <p className="-mt-2 text-xs text-ink-muted">Type the date directly, or click the calendar icon to pick one.</p>

            {event.type === 'MEETING' && (
              <div>
                <label className="mb-2 block text-xs font-medium text-ink-muted">
                  Participants
                </label>
                <UserPicker
                  selectedIds={editDraft.participantIds}
                  onToggle={toggleParticipant}
                  onChangeSelectedIds={setParticipantIds}
                  multiSelect
                  excludeIds={user?.id ? [user.id] : []}
                />
              </div>
            )}

            {submitError && <p className="text-sm text-semantic-error">{submitError}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCancelEdit}
                className="flex-1 rounded-lg border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving || !editDraft.title.trim()}
                className="flex-1 rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <div>
              <h3 className="font-medium text-ink-primary">{event.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">
                {formatEventTime(event.startTime, event.endTime)}
              </p>
            </div>

            {event.type === 'MEETING' && (
              <div>
                <p className="text-xs font-medium text-ink-muted">Participants</p>
                <p className="text-sm text-ink-primary">{participantNames}</p>
              </div>
            )}

            {event.creator?.name && (
              <div>
                <p className="text-xs font-medium text-ink-muted">Created by</p>
                <p className="text-sm text-ink-primary">{event.creator.name}</p>
              </div>
            )}

            {submitError && <p className="text-sm text-semantic-error">{submitError}</p>}

            {!isDeadline && canEdit && (
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleStartEdit}
                  className="flex-1 rounded-lg border border-stone-200/60 px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
                >
                  Edit
                </button>
                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="flex-1 rounded-lg border border-semantic-error/30 px-4 py-2 text-sm font-medium text-semantic-error transition-colors hover:bg-semantic-error/5"
                  >
                    Delete
                  </button>
                ) : (
                  <div className="flex flex-1 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="flex-1 rounded-lg border border-stone-200/60 px-3 py-2 text-sm text-ink-primary hover:bg-warm-surface"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={isSaving}
                      className="flex-1 rounded-lg bg-semantic-error px-3 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
                    >
                      {isSaving ? 'Deleting...' : 'Confirm'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default EventDetailModal;
