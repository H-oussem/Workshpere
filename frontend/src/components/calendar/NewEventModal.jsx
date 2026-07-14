import { useEffect, useState } from 'react';
import UserPicker from '../messages/UserPicker';
import useAuthStore from '../../store/authStore';
import useCalendarStore from '../../store/calendarStore';
import { toLocalInputString, toUTCISOString } from '../../utils/eventDisplay';

const EVENT_TYPES = [
  { value: 'MEETING', label: 'Meeting' },
  { value: 'COMPANY_EVENT', label: 'Company Event' },
];

function defaultStartEnd() {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start);
  end.setHours(end.getHours() + 1);
  return {
    start: toLocalInputString(start.toISOString()),
    end: toLocalInputString(end.toISOString()),
  };
}

function NewEventModal() {
  const isOpen = useCalendarStore((s) => s.isNewEventModalOpen);
  const closeNewEventModal = useCalendarStore((s) => s.closeNewEventModal);
  const createEvent = useCalendarStore((s) => s.createEvent);
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [title, setTitle] = useState('');
  const [type, setType] = useState('MEETING');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [participantIds, setParticipantIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') closeNewEventModal();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, closeNewEventModal]);

  useEffect(() => {
    if (!isOpen) {
      setTitle('');
      setType('MEETING');
      setParticipantIds([]);
      setIsSubmitting(false);
      setSubmitError(null);
      return;
    }
    const { start, end } = defaultStartEnd();
    setStartLocal(start);
    setEndLocal(end);
  }, [isOpen]);

  if (!isOpen) return null;

  function toggleParticipant(userId) {
    const id = Number(userId);
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || isSubmitting) return;

    const startTime = toUTCISOString(startLocal);
    if (!startTime) {
      setSubmitError('Start time is required');
      return;
    }

    if (type === 'MEETING' && participantIds.length < 1) {
      setSubmitError('Meetings require at least one participant');
      return;
    }

    const payload = {
      title: title.trim(),
      type,
      startTime,
      endTime: toUTCISOString(endLocal),
    };

    if (type === 'MEETING') {
      payload.participantIds = participantIds.map(Number);
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await createEvent(payload);
    } catch (err) {
      setSubmitError(err.response?.data?.error || 'Failed to create event');
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink-primary/30 p-3 sm:p-4"
      onClick={closeNewEventModal}
      role="presentation"
    >
      <div
        className="my-auto max-h-[min(90dvh,calc(100%-1.5rem))] w-full max-w-md overflow-y-auto animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-4 shadow-modal sm:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="New event"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-ink-primary">New Event</h2>
          <button
            type="button"
            onClick={closeNewEventModal}
            className="text-ink-muted hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
              placeholder="Event title"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
            >
              {EVENT_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Start</label>
              <input
                type="datetime-local"
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
                className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">End</label>
              <input
                type="datetime-local"
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
                className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
              />
            </div>
          </div>
          <p className="-mt-2 text-xs text-ink-muted">Type the date directly, or click the calendar icon to pick one.</p>

          {type === 'MEETING' && (
            <div>
              <label className="mb-2 block text-xs font-medium text-ink-muted">
                Participants
              </label>
              <UserPicker
                selectedIds={participantIds}
                onToggle={toggleParticipant}
                onChangeSelectedIds={setParticipantIds}
                multiSelect
                excludeIds={currentUserId ? [currentUserId] : []}
              />
            </div>
          )}

          {submitError && <p className="text-sm text-semantic-error">{submitError}</p>}

          <button
            type="submit"
            disabled={isSubmitting || !title.trim()}
            className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Creating...' : 'Create Event'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default NewEventModal;
