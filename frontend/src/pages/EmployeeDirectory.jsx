import { useEffect } from 'react';
import DirectoryToolbar from '../components/directory/DirectoryToolbar';
import EmployeeCard from '../components/directory/EmployeeCard';
import useDirectoryStore from '../store/directoryStore';

const SKELETON_COUNT = 8;

const SHIMMER_CLASS =
  'animate-shimmer rounded-xl bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

function DirectoryIcon({ className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function EmptyState({ isFiltered }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-warm-surface text-ink-muted">
        <DirectoryIcon className="h-7 w-7" />
      </div>
      <h3 className="font-display text-base font-semibold text-ink-primary">
        {isFiltered ? 'No matches found' : 'No teammates yet'}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-ink-muted">
        {isFiltered
          ? 'Try a different name or clear the department filter to see everyone.'
          : 'Invite teammates from Settings → Members and they’ll show up here.'}
      </p>
    </div>
  );
}

function EmployeeDirectory() {
  const users = useDirectoryStore((state) => state.users);
  const isLoading = useDirectoryStore((state) => state.isLoading);
  const error = useDirectoryStore((state) => state.error);
  const viewMode = useDirectoryStore((state) => state.viewMode);
  const searchQuery = useDirectoryStore((state) => state.searchQuery);
  const departmentFilter = useDirectoryStore((state) => state.departmentFilter);
  const fetchUsers = useDirectoryStore((state) => state.fetchUsers);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const isFiltered = Boolean(searchQuery || departmentFilter);

  const layoutClass =
    viewMode === 'grid'
      ? 'grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5'
      : 'mx-auto flex w-full max-w-7xl flex-col gap-2 p-6';

  const skeletonClass = viewMode === 'grid' ? `${SHIMMER_CLASS} h-56` : `${SHIMMER_CLASS} h-20`;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <DirectoryToolbar resultCount={isLoading ? null : users.length} />

      {error && <p className="px-6 pt-6 text-sm text-semantic-error">{error}</p>}

      {isLoading ? (
        <div className={layoutClass}>
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className={skeletonClass} />
          ))}
        </div>
      ) : users.length === 0 && !error ? (
        <EmptyState isFiltered={isFiltered} />
      ) : (
        <div className={layoutClass}>
          {users.map((user) => (
            <EmployeeCard key={user.id} user={user} viewMode={viewMode} />
          ))}
        </div>
      )}
    </div>
  );
}

export default EmployeeDirectory;
