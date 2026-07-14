import { useCallback, useEffect, useRef, useState } from 'react';
import CalendarEventChip from './CalendarEventChip';
import { EVENT_TYPE_META } from '../../utils/eventDisplay';

const MAX_VISIBLE = 3;

function CalendarDayCell({ cell, events, onSelectEvent }) {
  const [showOverflow, setShowOverflow] = useState(false);
  const popoverRef = useRef(null);
  const triggerRef = useRef(null);
  const visible = events.slice(0, MAX_VISIBLE);
  const overflow = events.length - MAX_VISIBLE;

  const closeOverflow = useCallback(() => setShowOverflow(false), []);

  useEffect(() => {
    if (!showOverflow) return undefined;

    function handleOutside(event) {
      if (
        !popoverRef.current?.contains(event.target) &&
        !triggerRef.current?.contains(event.target)
      ) {
        closeOverflow();
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') closeOverflow();
    }

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showOverflow, closeOverflow]);

  function handleOverflowSelect(eventId) {
    closeOverflow();
    onSelectEvent(eventId);
  }

  return (
    <div
      className={`relative min-h-[88px] border-b border-r border-stone-200/60 p-1.5 ${
        cell.isCurrentMonth ? 'bg-card-base' : 'bg-warm-surface/40'
      } ${cell.isToday ? 'ring-1 ring-inset ring-accent-warm/40' : ''}`}
    >
      <div className="mb-1 flex justify-end">
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
            cell.isToday
              ? 'bg-accent-warm font-semibold text-white'
              : cell.isCurrentMonth
                ? 'font-medium text-ink-primary'
                : 'text-ink-muted'
          }`}
        >
          {cell.date.getDate()}
        </span>
      </div>
      <div className="flex flex-col gap-0.5">
        {visible.map((event) => (
          <CalendarEventChip key={event.id} event={event} onClick={onSelectEvent} />
        ))}
        {overflow > 0 && (
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setShowOverflow((prev) => !prev)}
            className="w-full rounded px-1 py-0.5 text-left text-[10px] font-medium text-ink-muted transition-colors hover:bg-warm-surface hover:text-accent-warm"
            aria-expanded={showOverflow}
            aria-label={`Show ${overflow} more events`}
          >
            +{overflow} more
          </button>
        )}
      </div>

      {showOverflow && (
        <div
          ref={popoverRef}
          className="absolute left-1 right-1 top-full z-20 mt-1 max-h-56 animate-scale-in overflow-y-auto rounded-lg border border-stone-200/60 bg-card-base p-2 shadow-dropdown"
          role="dialog"
          aria-label={`All events on ${cell.date.toDateString()}`}
        >
          <div className="flex flex-col gap-1">
            {events.map((event) => {
              const meta = EVENT_TYPE_META[event.type] || EVENT_TYPE_META.MEETING;
              return (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => handleOverflowSelect(event.id)}
                  className="flex items-center gap-2 rounded px-1.5 py-1 text-left text-xs text-ink-primary transition-colors hover:bg-warm-surface"
                >
                  <span className={`h-2 w-2 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />
                  <span className="truncate">{event.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default CalendarDayCell;
