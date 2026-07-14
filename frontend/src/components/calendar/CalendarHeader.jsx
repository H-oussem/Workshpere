import useCalendarStore from '../../store/calendarStore';
import { formatMonthTitle, formatWeekTitle } from '../../utils/eventDisplay';

function ChevronIcon({ direction = 'left', className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={direction === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
  );
}

function CalendarHeader() {
  const viewMode = useCalendarStore((s) => s.viewMode);
  const visibleYear = useCalendarStore((s) => s.visibleYear);
  const visibleMonth = useCalendarStore((s) => s.visibleMonth);
  const visibleWeekStart = useCalendarStore((s) => s.visibleWeekStart);
  const isExporting = useCalendarStore((s) => s.isExporting);
  const exportError = useCalendarStore((s) => s.exportError);
  const setViewMode = useCalendarStore((s) => s.setViewMode);
  const shiftVisibleMonth = useCalendarStore((s) => s.shiftVisibleMonth);
  const shiftVisibleWeek = useCalendarStore((s) => s.shiftVisibleWeek);
  const goToToday = useCalendarStore((s) => s.goToToday);
  const exportVisibleRange = useCalendarStore((s) => s.exportVisibleRange);
  const clearExportError = useCalendarStore((s) => s.clearExportError);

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

  function handleExport() {
    clearExportError();
    exportVisibleRange();
  }

  return (
    <div className="border-b border-stone-200/60 bg-card-base px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            className="flex items-center justify-center rounded-lg border border-stone-200/60 p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Previous"
          >
            <ChevronIcon direction="left" className="h-4 w-4" />
          </button>
          <h2 className="min-w-[180px] text-center font-display text-lg font-semibold text-ink-primary">
            {title}
          </h2>
          <button
            type="button"
            onClick={handleNext}
            className="flex items-center justify-center rounded-lg border border-stone-200/60 p-2 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Next"
          >
            <ChevronIcon direction="right" className="h-4 w-4" />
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

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="rounded-lg border border-stone-200/60 px-3 py-1.5 text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface disabled:opacity-60"
            aria-label="Export calendar as ICS file"
          >
            {isExporting ? 'Exporting…' : 'Export'}
          </button>
        </div>
      </div>

      {exportError && (
        <p className="mt-3 text-sm text-semantic-error">{exportError}</p>
      )}
    </div>
  );
}

export default CalendarHeader;
