import { EVENT_TYPE_META } from '../../utils/eventDisplay';

function CalendarEventChip({ event, onClick, variant = 'month' }) {
  const meta = EVENT_TYPE_META[event.type] || EVENT_TYPE_META.MEETING;
  const isWeek = variant === 'week';

  return (
    <button
      type="button"
      onClick={() => onClick(event.id)}
      className={`flex w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-left text-xs font-medium transition-opacity hover:opacity-90 ${meta.chipClass} ${
        isWeek ? 'min-h-[1.25rem]' : ''
      }`}
    >
      {meta.showTaskBadge && (
        <span className="shrink-0 rounded bg-semantic-warning/20 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-semantic-warning">
          TASK
        </span>
      )}
      <span className="truncate">{event.title}</span>
    </button>
  );
}

export default CalendarEventChip;
