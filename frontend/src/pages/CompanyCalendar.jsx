import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import CalendarHeader from '../components/calendar/CalendarHeader';
import CalendarMonthGrid from '../components/calendar/CalendarMonthGrid';
import CalendarWeekGrid from '../components/calendar/CalendarWeekGrid';
import EventDetailModal from '../components/calendar/EventDetailModal';
import NewEventModal from '../components/calendar/NewEventModal';
import useCalendarStore from '../store/calendarStore';
import { getMonthGridRange, getWeekRange } from '../utils/eventDisplay';

function CompanyCalendar() {
  const [searchParams, setSearchParams] = useSearchParams();
  const viewMode = useCalendarStore((s) => s.viewMode);
  const visibleYear = useCalendarStore((s) => s.visibleYear);
  const visibleMonth = useCalendarStore((s) => s.visibleMonth);
  const visibleWeekStart = useCalendarStore((s) => s.visibleWeekStart);
  const events = useCalendarStore((s) => s.events);
  const isLoadingEvents = useCalendarStore((s) => s.isLoadingEvents);
  const error = useCalendarStore((s) => s.error);
  const fetchEventsForVisibleRange = useCalendarStore((s) => s.fetchEventsForVisibleRange);
  const selectEvent = useCalendarStore((s) => s.selectEvent);
  const openEventDetail = useCalendarStore((s) => s.openEventDetail);
  const clearError = useCalendarStore((s) => s.clearError);

  const { weeks } = getMonthGridRange(visibleYear, visibleMonth);
  const { days } = getWeekRange(visibleWeekStart);

  useEffect(() => {
    fetchEventsForVisibleRange();
  }, [fetchEventsForVisibleRange]);

  useEffect(() => {
    const eventId = searchParams.get('eventId');
    if (!eventId) return;

    openEventDetail(Number(eventId)).finally(() => {
      const next = new URLSearchParams(searchParams);
      next.delete('eventId');
      setSearchParams(next, { replace: true });
    });
  }, [searchParams, openEventDetail, setSearchParams]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-card-base">
      <CalendarHeader />

      {error && (
        <div className="mx-6 mt-4 flex items-center justify-between rounded-lg border border-semantic-error/30 bg-semantic-error/5 px-4 py-2">
          <p className="text-sm text-semantic-error">{error}</p>
          <button
            type="button"
            onClick={clearError}
            className="text-xs text-ink-muted hover:text-ink-primary"
          >
            Dismiss
          </button>
        </div>
      )}

      {viewMode === 'week' ? (
        <CalendarWeekGrid
          days={days}
          events={events}
          onSelectEvent={selectEvent}
          isLoading={isLoadingEvents}
        />
      ) : (
        <CalendarMonthGrid
          weeks={weeks}
          events={events}
          onSelectEvent={selectEvent}
          isLoading={isLoadingEvents}
        />
      )}

      <NewEventModal />
      <EventDetailModal />
    </div>
  );
}

export default CompanyCalendar;
