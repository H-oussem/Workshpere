import CalendarDayCell from './CalendarDayCell';
import { groupEventsByDayKey } from '../../utils/eventDisplay';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function CalendarMonthGrid({ weeks, events, onSelectEvent, isLoading }) {
  const byDay = groupEventsByDayKey(events);

  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-4">
        <div className="grid grid-cols-7 gap-px">
          {Array.from({ length: 42 }, (_, i) => (
            <div key={i} className="h-24 animate-pulse rounded bg-stone-100" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="grid grid-cols-7 border-b border-stone-200/60 bg-warm-surface/50">
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className="border-r border-stone-200/60 px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-ink-muted last:border-r-0"
          >
            {label}
          </div>
        ))}
      </div>
      <div className="grid flex-1 grid-cols-7 grid-rows-6">
        {weeks.flat().map((cell) => (
          <CalendarDayCell
            key={cell.dayKey}
            cell={cell}
            events={byDay[cell.dayKey] || []}
            onSelectEvent={onSelectEvent}
          />
        ))}
      </div>
    </div>
  );
}

export default CalendarMonthGrid;
