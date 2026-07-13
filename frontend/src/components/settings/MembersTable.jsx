import UserAvatar from '../shared/UserAvatar';
import MemberRoleSelect from './MemberRoleSelect';
import { formatLastLogin } from '../../utils/memberDisplay';

function MembersTable({
  users,
  currentUserId,
  onRoleChange,
  onToggleActive,
  isUpdatingId,
}) {
  if (!users.length) {
    return (
      <p className="py-8 text-center text-sm text-ink-muted">No members match your filters.</p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-stone-200/60 text-xs font-medium uppercase tracking-wide text-ink-muted">
            <th className="px-4 py-3">Member</th>
            <th className="px-4 py-3 min-w-[140px]">Role</th>
            <th className="px-4 py-3">Department</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Last login</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const isSelf = Number(currentUserId) === Number(user.id);
            const isSuspended = user.membershipStatus === 'SUSPENDED';
            const isUpdating = Number(isUpdatingId) === Number(user.id);

            return (
              <tr
                key={user.id}
                className="border-b border-stone-200/40 last:border-b-0 hover:bg-warm-surface/50"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar user={user} size="sm" />
                    <div>
                      <p className="font-medium text-ink-primary">{user.name}</p>
                      <p className="text-xs text-ink-muted">{user.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <MemberRoleSelect
                    user={user}
                    currentUserId={currentUserId}
                    onRoleChange={onRoleChange}
                    disabled={isSuspended}
                  />
                </td>
                <td className="px-4 py-3 text-ink-muted">{user.department || '—'}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                      isSuspended
                        ? 'bg-stone-100 text-ink-muted'
                        : 'bg-semantic-success/10 text-semantic-success'
                    }`}
                  >
                    {isSuspended ? 'Suspended' : 'Active'}
                  </span>
                </td>
                <td className="px-4 py-3 text-ink-muted">{formatLastLogin(user.lastLogin)}</td>
                <td className="px-4 py-3 text-right">
                  {isSelf ? (
                    <span className="text-xs text-ink-muted">You</span>
                  ) : (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => onToggleActive(user)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                        isSuspended
                          ? 'border border-semantic-success/30 text-semantic-success hover:bg-semantic-success/5'
                          : 'border border-semantic-error/30 text-semantic-error hover:bg-semantic-error/5'
                      }`}
                    >
                      {isUpdating
                        ? 'Saving...'
                        : isSuspended
                          ? 'Reactivate'
                          : 'Suspend'}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default MembersTable;
