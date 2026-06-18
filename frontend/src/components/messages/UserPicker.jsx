import { useEffect, useMemo, useState } from 'react';
import { getUsers } from '../../services/users.service';

const AVATAR_VARIANTS = [
  'bg-accent-warm/10 text-accent-warm',
  'bg-stone-200 text-ink-primary',
  'bg-stone-300 text-ink-muted',
  'bg-warm-surface text-ink-primary border border-stone-300',
];

const STATUS_COLORS = {
  AVAILABLE: 'bg-status-available',
  BUSY: 'bg-status-busy',
  MEETING: 'bg-status-meeting',
  REMOTE: 'bg-status-remote',
  OFFLINE: 'bg-status-offline',
};

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatRole(role) {
  if (!role) return '';
  return role.charAt(0) + role.slice(1).toLowerCase();
}

function UserPicker({
  selectedIds,
  onToggle,
  onChangeSelectedIds,
  multiSelect = false,
  excludeIds = [],
}) {
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const excludeSet = useMemo(
    () => new Set(excludeIds.map((id) => Number(id))),
    [excludeIds]
  );

  const selectedSet = useMemo(
    () => new Set(selectedIds.map((id) => Number(id))),
    [selectedIds]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadUsers() {
      setIsLoading(true);
      try {
        const fetched = await getUsers();
        if (!cancelled) {
          setUsers(fetched);
        }
      } catch {
        if (!cancelled) {
          setUsers([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadUsers();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return users
      .filter((user) => !excludeSet.has(Number(user.id)))
      .filter((user) => !query || user.name?.toLowerCase().includes(query));
  }, [users, excludeSet, searchQuery]);

  function handleRowClick(userId) {
    onToggle(userId);
  }

  function handleSelectAll() {
    if (!onChangeSelectedIds) return;
    const visibleIds = filteredUsers.map((user) => Number(user.id));
    const hiddenSelected = selectedIds
      .map(Number)
      .filter((id) => excludeSet.has(id));
    onChangeSelectedIds([...new Set([...hiddenSelected, ...visibleIds])]);
  }

  function handleClearAll() {
    if (!onChangeSelectedIds) return;
    const hiddenSelected = selectedIds
      .map(Number)
      .filter((id) => excludeSet.has(id));
    onChangeSelectedIds(hiddenSelected);
  }

  return (
    <div>
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search by name..."
        className="mb-3 w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted"
      />

      {multiSelect && onChangeSelectedIds && filteredUsers.length > 0 && (
        <div className="mb-2 flex items-center gap-3">
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-xs font-medium text-accent-warm transition-colors hover:text-accent-hover"
          >
            Select all ({filteredUsers.length})
          </button>
          <button
            type="button"
            onClick={handleClearAll}
            className="text-xs text-ink-muted transition-colors hover:text-ink-primary"
          >
            Clear all
          </button>
        </div>
      )}

      <div className="max-h-64 space-y-1 overflow-y-auto">
        {isLoading ? (
          Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-stone-100" />
          ))
        ) : filteredUsers.length === 0 ? (
          <p className="py-6 text-center text-sm text-ink-muted">No users found</p>
        ) : (
          filteredUsers.map((user) => {
            const isSelected = selectedSet.has(Number(user.id));
            const avatarVariant = AVATAR_VARIANTS[Number(user.id) % 4];
            const statusColor = STATUS_COLORS[user.status] || STATUS_COLORS.OFFLINE;

            return (
              <button
                key={user.id}
                type="button"
                onClick={() => handleRowClick(user.id)}
                className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-accent-warm bg-accent-warm/10'
                    : 'border-transparent hover:bg-warm-surface'
                }`}
              >
                {multiSelect && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    readOnly
                    className="h-4 w-4 shrink-0 rounded border-stone-300 text-accent-warm focus:ring-accent-warm"
                    tabIndex={-1}
                  />
                )}

                <div className="relative shrink-0">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${avatarVariant}`}
                  >
                    {getInitials(user.name)}
                  </div>
                  <span
                    className={`absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card-base ${statusColor}`}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink-primary">{user.name}</p>
                </div>

                <span className="shrink-0 rounded-full bg-warm-surface px-2 py-0.5 text-xs text-ink-muted">
                  {formatRole(user.role)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default UserPicker;
