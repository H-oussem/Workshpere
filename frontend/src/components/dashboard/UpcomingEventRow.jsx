import CalendarEventChip from '../calendar/CalendarEventChip';
import { formatEventTime } from '../../utils/eventDisplay';

function UpcomingEventRow({ event, onClick }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg px-1 py-1 transition-colors hover:bg-warm-surface">
      <CalendarEventChip event={event} onClick={onClick} variant="month" />
      <span className="px-1.5 text-xs text-ink-muted">
        {formatEventTime(event.startTime, event.endTime)}
      </span>
    </div>
  );
}

export default UpcomingEventRow;
