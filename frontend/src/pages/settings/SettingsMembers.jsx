import { useCallback, useEffect, useMemo, useState } from 'react';
import InviteMemberModal from '../../components/settings/InviteMemberModal';
import MembersTable from '../../components/settings/MembersTable';
import {
  adminUpdateUser,
  getAdminUsers,
  inviteUser,
} from '../../services/adminUsers.service';
import useAuthStore from '../../store/authStore';

const CARD_CLASS =
  'rounded-xl border border-stone-200/60 bg-card-base p-6 shadow-premium-sm';

function SettingsMembers() {
  const currentUserId = useAuthStore((s) => s.user?.id);

  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await getAdminUsers({ includeInactive: true });
      setUsers(data);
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
      if (!showInactive && !user.isActive) return false;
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

  async function handleToggleActive(user) {
    if (user.isActive) {
      const confirmed = window.confirm(
        `Deactivate ${user.name}? They will lose access but their history will be preserved.`
      );
      if (!confirmed) return;
    }

    setUpdatingId(user.id);
    try {
      const updated = await adminUpdateUser(user.id, { isActive: !user.isActive });
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setSuccessMessage(
        updated.isActive ? `${updated.name} reactivated.` : `${updated.name} deactivated.`
      );
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Update failed');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleInvite(payload) {
    const user = await inviteUser(payload);
    setUsers((prev) => {
      const exists = prev.some((u) => u.id === user.id);
      if (exists) {
        return prev.map((u) => (u.id === user.id ? user : u));
      }
      return [...prev, user].sort((a, b) => a.name.localeCompare(b.name));
    });
    setSuccessMessage(
      `${user.name} invited. Share the temporary password securely — it won't be shown again.`
    );
    setTimeout(() => setSuccessMessage(''), 6000);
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
            Show inactive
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

      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onInvite={handleInvite}
      />
    </div>
  );
}

export default SettingsMembers;
