import CalendarEventChip from './CalendarEventChip';
import {
  getEventDayKey,
  getEventWeekLayout,
  layoutWeekDayEvents,
} from '../../utils/eventDisplay';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const SHIMMER_CLASS =
  'animate-shimmer rounded bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

function CalendarWeekGrid({ days, events, onSelectEvent, isLoading }) {
  if (isLoading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-stone-200/60 bg-warm-surface/50">
          <div className="border-r border-stone-200/60" />
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className="border-r border-stone-200/60 px-2 py-2 text-center last:border-r-0">
              <p className="text-xs font-semibold uppercase text-ink-muted">{label}</p>
            </div>
          ))}
        </div>
        <div className="grid flex-1 grid-cols-[64px_repeat(7,1fr)] gap-px p-3">
          <div />
          {WEEKDAY_LABELS.map((label) => (
            <div key={label} className={`h-full min-h-[400px] ${SHIMMER_CLASS}`} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto">
      <div className="grid grid-cols-[64px_repeat(7,1fr)] border-b border-stone-200/60 bg-warm-surface/50">
        <div className="border-r border-stone-200/60" />
        {days.map((day) => (
          <div
            key={day.dayKey}
            className={`border-r border-stone-200/60 px-2 py-2 text-center last:border-r-0 ${
              day.isToday ? 'bg-accent-warm/5' : ''
            }`}
          >
            <p className="text-xs font-semibold uppercase text-ink-muted">
              {WEEKDAY_LABELS[day.date.getDay() === 0 ? 6 : day.date.getDay() - 1]}
            </p>
            <p
              className={`text-sm font-medium ${
                day.isToday ? 'text-accent-warm' : 'text-ink-primary'
              }`}
            >
              {day.date.getDate()}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[64px_repeat(7,1fr)]">
        <div className="relative border-r border-stone-200/60">
          {HOURS.map((hour) => (
            <div
              key={hour}
              className="flex h-12 items-start border-b border-stone-200/40 pr-2 pt-0.5 text-right text-[10px] text-ink-muted"
            >
              {String(hour).padStart(2, '0')}:00
            </div>
          ))}
        </div>

        {days.map((day) => {
          const dayEvents = events.filter(
            (e) => getEventDayKey(e.startTime) === day.dayKey
          );
          const laidOut = layoutWeekDayEvents(dayEvents);

          return (
            <div
              key={day.dayKey}
              className={`relative border-r border-stone-200/60 last:border-r-0 ${
                day.isToday ? 'bg-accent-warm/[0.02]' : 'bg-card-base'
              }`}
            >
              {HOURS.map((hour) => (
                <div key={hour} className="h-12 border-b border-stone-200/40" />
              ))}

              <div className="pointer-events-none absolute inset-0">
                {laidOut.map(({ event, columnIndex, totalColumns }) => {
                  const layout = getEventWeekLayout(event, day.date);
                  if (!layout) return null;
                  const widthPercent = 100 / totalColumns;
                  const leftPercent = columnIndex * widthPercent;

                  return (
                    <div
                      key={event.id}
                      className="pointer-events-auto absolute px-0.5"
                      style={{
                        top: `${layout.topPercent}%`,
                        height: `${layout.heightPercent}%`,
                        left: `${leftPercent}%`,
                        width: `${widthPercent}%`,
                      }}
                    >
                      <CalendarEventChip
                        event={event}
                        onClick={onSelectEvent}
                        variant="week"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default CalendarWeekGrid;
