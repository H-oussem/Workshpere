import { formatRoleLabel, ROLE_BADGE_CLASS } from '../../utils/memberDisplay';

function formatExpiry(expiresAt, isExpired) {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return '';
  const formatted = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return isExpired ? `Expired ${formatted}` : `Expires ${formatted}`;
}

function PendingInvitesList({ invites, onRevoke, isRevokingId }) {
  if (!invites.length) return null;

  return (
    <div className="mt-6">
      <h3 className="mb-3 text-sm font-medium text-ink-muted">
        Pending invites ({invites.length})
      </h3>
      <div className="overflow-x-auto rounded-xl border border-stone-200/60 bg-card-base shadow-premium-sm">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200/60 text-xs font-medium uppercase tracking-wide text-ink-muted">
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Expiry</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {invites.map((invite) => {
              const isRevoking = Number(isRevokingId) === Number(invite.id);
              const badgeClass = ROLE_BADGE_CLASS[invite.role] || ROLE_BADGE_CLASS.EMPLOYEE;

              return (
                <tr
                  key={invite.id}
                  className="border-b border-stone-200/40 last:border-b-0 hover:bg-warm-surface/50"
                >
                  <td className="px-4 py-3 text-ink-primary">{invite.email}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass}`}
                    >
                      {formatRoleLabel(invite.role)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-muted">{invite.department || '—'}</td>
                  <td className="px-4 py-3 text-ink-muted">
                    {invite.isExpired ? (
                      <span className="text-semantic-error">
                        {formatExpiry(invite.expiresAt, invite.isExpired)}
                      </span>
                    ) : (
                      formatExpiry(invite.expiresAt, invite.isExpired)
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={isRevoking}
                      onClick={() => onRevoke(invite)}
                      className="rounded-lg border border-semantic-error/30 px-3 py-1.5 text-xs font-medium text-semantic-error transition-colors hover:bg-semantic-error/5 disabled:opacity-60"
                    >
                      {isRevoking ? 'Revoking...' : 'Revoke'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default PendingInvitesList;
