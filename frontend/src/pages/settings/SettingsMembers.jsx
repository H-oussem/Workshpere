import { useCallback, useEffect, useMemo, useState } from 'react';
import InviteMemberModal from '../../components/settings/InviteMemberModal';
import MembersTable from '../../components/settings/MembersTable';
import PendingInvitesList from '../../components/settings/PendingInvitesList';
import ConfirmDialog from '../../components/shared/ConfirmDialog';
import {
  adminUpdateUser,
  getAdminUsers,
  getPendingInvites,
  inviteUser,
  revokeInvite,
} from '../../services/adminUsers.service';
import useAuthStore from '../../store/authStore';

const CARD_CLASS =
  'rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

function SettingsMembers() {
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [users, setUsers] = useState([]);
  const [invites, setInvites] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [revokingId, setRevokingId] = useState(null);
  const [pendingSuspend, setPendingSuspend] = useState(null);
  const [pendingRevoke, setPendingRevoke] = useState(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [usersData, invitesData] = await Promise.all([
        getAdminUsers({ includeInactive: true }),
        getPendingInvites(),
      ]);
      setUsers(usersData);
      setInvites(invitesData);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to load members');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) => {
      if (!showInactive && user.membershipStatus === 'SUSPENDED') return false;
      if (!query) return true;
      return (
        user.name?.toLowerCase().includes(query) ||
        user.email?.toLowerCase().includes(query) ||
        user.department?.toLowerCase().includes(query)
      );
    });
  }, [users, search, showInactive]);

  async function handleRoleChange(userId, role) {
    setUpdatingId(userId);
    setError('');
    try {
      const updated = await adminUpdateUser(userId, { role });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to update role');
      throw err;
    } finally {
      setUpdatingId(null);
    }
  }

  async function performToggleActive(user) {
    const isSuspended = user.membershipStatus === 'SUSPENDED';
    setUpdatingId(user.id);
    try {
      const updated = await adminUpdateUser(user.id, {
        status: isSuspended ? 'ACTIVE' : 'SUSPENDED',
      });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccessMessage(
        updated.membershipStatus === 'SUSPENDED'
          ? `${updated.name} suspended.`
          : `${updated.name} reactivated.`
      );
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Update failed');
    } finally {
      setUpdatingId(null);
    }
  }

  function handleToggleActive(user) {
    const isSuspended = user.membershipStatus === 'SUSPENDED';
    if (!isSuspended) {
      setPendingSuspend(user);
      return;
    }
    performToggleActive(user);
  }

  async function handleConfirmSuspend() {
    if (!pendingSuspend) return;
    await performToggleActive(pendingSuspend);
    setPendingSuspend(null);
  }

  async function handleInvite(payload) {
    const invite = await inviteUser(payload);
    setInvites((prev) => [invite, ...prev.filter((i) => i.email !== invite.email)]);
    setSuccessMessage(`Invite email sent to ${invite.email}.`);
    setTimeout(() => setSuccessMessage(''), 6000);
    return invite;
  }

  function handleRevoke(invite) {
    setPendingRevoke(invite);
  }

  async function handleConfirmRevoke() {
    if (!pendingRevoke) return;
    setRevokingId(pendingRevoke.id);
    try {
      await revokeInvite(pendingRevoke.id);
      setInvites((prev) => prev.filter((i) => i.id !== pendingRevoke.id));
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to revoke invite');
    } finally {
      setRevokingId(null);
      setPendingRevoke(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className={`${CARD_CLASS} mb-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink-primary">Members</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Invite teammates, manage roles, and deactivate accounts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsInviteOpen(true)}
            className="rounded-lg bg-accent-warm px-4 py-2 text-sm font-medium text-white hover:bg-accent-hover"
          >
            Invite member
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
            className="min-w-[200px] flex-1 rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm focus:border-accent-warm focus:outline-none"
          />
          <label className="flex items-center gap-2 text-sm text-ink-muted">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="rounded border-stone-300 text-accent-warm focus:ring-accent-warm"
            />
            Show suspended
          </label>
        </div>

        {successMessage && (
          <p className="mt-3 text-sm text-semantic-success">{successMessage}</p>
        )}
        {error && <p className="mt-3 text-sm text-semantic-error">{error}</p>}
      </div>

      <div className={CARD_CLASS}>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : (
          <MembersTable
            users={filteredUsers}
            currentUserId={currentUserId}
            onRoleChange={handleRoleChange}
            onToggleActive={handleToggleActive}
            isUpdatingId={updatingId}
          />
        )}
      </div>

      {!isLoading && (
        <PendingInvitesList invites={invites} onRevoke={handleRevoke} isRevokingId={revokingId} />
      )}

      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onInvite={handleInvite}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingSuspend)}
        title="Suspend member?"
        message={
          pendingSuspend
            ? `Suspend ${pendingSuspend.name}? They will lose access to this workspace but their history will be preserved.`
            : ''
        }
        confirmLabel="Suspend"
        cancelLabel="Cancel"
        isDestructive
        isLoading={updatingId === pendingSuspend?.id}
        loadingLabel="Suspending…"
        onConfirm={handleConfirmSuspend}
        onCancel={() => updatingId !== pendingSuspend?.id && setPendingSuspend(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(pendingRevoke)}
        title="Revoke invite?"
        message={pendingRevoke ? `Revoke the invite sent to ${pendingRevoke.email}?` : ''}
        confirmLabel="Revoke"
        cancelLabel="Cancel"
        isDestructive
        isLoading={revokingId === pendingRevoke?.id}
        loadingLabel="Revoking…"
        onConfirm={handleConfirmRevoke}
        onCancel={() => revokingId !== pendingRevoke?.id && setPendingRevoke(null)}
      />
    </div>
  );
}

export default SettingsMembers;
