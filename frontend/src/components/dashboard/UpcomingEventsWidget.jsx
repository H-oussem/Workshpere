import useAuthStore from '../../store/authStore';
import useCalendarStore from '../../store/calendarStore';
import useDashboardStore from '../../store/dashboardStore';
import { canManageCalendarEvents } from '../../utils/eventDisplay';
import DashboardEmptyState from './DashboardEmptyState';
import DashboardWidget from './DashboardWidget';
import UpcomingEventRow from './UpcomingEventRow';

function UpcomingEventsWidget() {
  const user = useAuthStore((s) => s.user);
  const upcomingEvents = useDashboardStore((s) => s.upcomingEvents);
  const isLoadingUpcoming = useDashboardStore((s) => s.isLoadingUpcoming);
  const hasFetchedUpcoming = useDashboardStore((s) => s.hasFetchedUpcoming);
  const isLoading = isLoadingUpcoming || !hasFetchedUpcoming;
  const openEventDetail = useCalendarStore((s) => s.openEventDetail);
  const openNewEventModal = useCalendarStore((s) => s.openNewEventModal);
  const canCreate = canManageCalendarEvents(user?.role);

  return (
    <DashboardWidget title="Today's Meetings" footerLabel="View calendar →" footerTo="/calendar">
      {isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-stone-100" />
          ))}
        </div>
      ) : upcomingEvents.length === 0 ? (
        <DashboardEmptyState
          icon="calendar"
          title="No meetings today"
          description="No meetings scheduled today"
          actionLabel="+ New Event"
          onAction={openNewEventModal}
          showAction={canCreate}
        />
      ) : (
        <div className="flex flex-col gap-1">
          {upcomingEvents.map((event) => (
            <UpcomingEventRow
              key={event.id}
              event={event}
              onClick={(id) => openEventDetail(id)}
            />
          ))}
        </div>
      )}
    </DashboardWidget>
  );
}

export default UpcomingEventsWidget;
