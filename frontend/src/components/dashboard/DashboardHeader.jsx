import { useNavigate } from 'react-router-dom';
import useAuthStore from '../../store/authStore';
import AvatarWithPresence from '../shared/AvatarWithPresence';
import DashboardPresenceControl from './DashboardPresenceControl';
import { getGreetingForHour } from '../../utils/eventDisplay';

function DashboardHeader() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const greeting = getGreetingForHour();
  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <div className="border-b border-stone-200/40 bg-card-base/80 px-6 py-6 backdrop-blur-sm">
      <div className="flex items-center gap-4">
        <AvatarWithPresence
          user={user}
          size="lg"
          onClick={() => navigate('/settings/profile')}
        />
        <div>
          <h2 className="font-display text-2xl font-semibold text-ink-primary">
            <span className="inline-flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span>
                {greeting}, {firstName}
              </span>
              <DashboardPresenceControl />
            </span>
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Here&apos;s what&apos;s happening today.
          </p>
        </div>
      </div>
    </div>
  );
}

export default DashboardHeader;
