import CalendarEventChip from './CalendarEventChip';

const MAX_VISIBLE = 3;

function CalendarDayCell({ cell, events, onSelectEvent }) {
  const visible = events.slice(0, MAX_VISIBLE);
  const overflow = events.length - MAX_VISIBLE;

  return (
    <div
      className={`min-h-[88px] border-b border-r border-stone-200/60 p-1.5 ${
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
          <span className="px-1 text-[10px] text-ink-muted">+{overflow} more</span>
        )}
      </div>
    </div>
  );
}

export default CalendarDayCell;
