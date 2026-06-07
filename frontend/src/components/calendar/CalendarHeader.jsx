import useCalendarStore from '../../store/calendarStore';
import { formatMonthTitle, formatWeekTitle } from '../../utils/eventDisplay';

function CalendarHeader() {
  const viewMode = useCalendarStore((s) => s.viewMode);
  const visibleYear = useCalendarStore((s) => s.visibleYear);
  const visibleMonth = useCalendarStore((s) => s.visibleMonth);
  const visibleWeekStart = useCalendarStore((s) => s.visibleWeekStart);
  const setViewMode = useCalendarStore((s) => s.setViewMode);
  const shiftVisibleMonth = useCalendarStore((s) => s.shiftVisibleMonth);
  const shiftVisibleWeek = useCalendarStore((s) => s.shiftVisibleWeek);
  const goToToday = useCalendarStore((s) => s.goToToday);

  const title =
    viewMode === 'week'
      ? formatWeekTitle(visibleWeekStart)
      : formatMonthTitle(visibleYear, visibleMonth);

  function handlePrev() {
    if (viewMode === 'week') shiftVisibleWeek(-1);
    else shiftVisibleMonth(-1);
  }

  function handleNext() {
    if (viewMode === 'week') shiftVisibleWeek(1);
    else shiftVisibleMonth(1);
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200/60 bg-card-base px-6 py-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handlePrev}
          className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
          aria-label="Previous"
        >
          ←
        </button>
        <h2 className="min-w-[180px] text-center font-display text-lg font-semibold text-ink-primary">
          {title}
        </h2>
        <button
          type="button"
          onClick={handleNext}
          className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-sm text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
          aria-label="Next"
        >
          →
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex rounded-lg border border-stone-200/60 bg-warm-surface p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('month')}
            className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
              viewMode === 'month'
                ? 'bg-card-base text-accent-warm shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            Month
          </button>
          <button
            type="button"
            onClick={() => setViewMode('week')}
            className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
              viewMode === 'week'
                ? 'bg-card-base text-accent-warm shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            Week
          </button>
        </div>

        <button
          type="button"
          onClick={goToToday}
          className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
        >
          Today
        </button>
      </div>
    </div>
  );
}

export default CalendarHeader;
