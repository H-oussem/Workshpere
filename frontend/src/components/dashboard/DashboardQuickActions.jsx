import { useState } from 'react';
import useAuthStore from '../../store/authStore';
import useCalendarStore from '../../store/calendarStore';
import useMessagesStore from '../../store/messagesStore';
import useProjectsStore from '../../store/projectsStore';
import NavIcon from '../layout/NavIcon';
import { canManageCalendarEvents } from '../../utils/eventDisplay';
import { canManageProjects, canManageTasks } from '../../utils/projectPermissions';
import QuickTaskProjectPicker from './QuickTaskProjectPicker';

const ACTIONS = [
  {
    id: 'task',
    label: 'New Task',
    icon: 'projects',
    permission: (role) => canManageTasks(role),
  },
  {
    id: 'project',
    label: 'New Project',
    icon: 'projects',
    permission: (role) => canManageProjects(role),
  },
  {
    id: 'message',
    label: 'New Message',
    icon: 'messages',
    permission: () => true,
  },
  {
    id: 'event',
    label: 'New Event',
    icon: 'calendar',
    permission: (role) => canManageCalendarEvents(role),
  },
];

function DashboardQuickActions() {
  const user = useAuthStore((s) => s.user);
  const openNewProjectModal = useProjectsStore((s) => s.openNewProjectModal);
  const openNewMessageModal = useMessagesStore((s) => s.openNewMessageModal);
  const openNewEventModal = useCalendarStore((s) => s.openNewEventModal);
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);

  const visibleActions = ACTIONS.filter((action) => action.permission(user?.role));

  function handleAction(actionId) {
    if (actionId === 'task') {
      setTaskPickerOpen(true);
      return;
    }
    if (actionId === 'project') {
      openNewProjectModal();
      return;
    }
    if (actionId === 'message') {
      openNewMessageModal();
      return;
    }
    if (actionId === 'event') {
      openNewEventModal();
    }
  }

  if (visibleActions.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-3 px-6 py-4">
        {visibleActions.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={() => handleAction(action.id)}
            className="flex items-center gap-2 rounded-lg border border-stone-200/50 bg-card-base px-4 py-2.5 text-sm font-medium text-ink-primary shadow-premium-sm transition-all hover:border-stone-300/60 hover:shadow-card-hover"
          >
            <span className="text-accent-warm">
              <NavIcon name={action.icon} className="h-4 w-4" />
            </span>
            + {action.label}
          </button>
        ))}
      </div>

      <QuickTaskProjectPicker
        isOpen={taskPickerOpen}
        onClose={() => setTaskPickerOpen(false)}
      />
    </>
  );
}

export default DashboardQuickActions;
