import { useEffect } from 'react';
import DirectoryToolbar from '../components/directory/DirectoryToolbar';
import EmployeeCard from '../components/directory/EmployeeCard';
import EmptyState from '../components/shared/EmptyState';
import useDirectoryStore from '../store/directoryStore';

const SKELETON_COUNT = 8;

const SHIMMER_CLASS =
  'animate-shimmer rounded-xl bg-gradient-to-r from-stone-100 via-stone-200/60 to-stone-100 bg-[length:200%_100%]';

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
        <EmptyState
          size="page"
          icon="directory"
          title={isFiltered ? 'No matches found' : 'No teammates yet'}
          description={
            isFiltered
              ? 'Try a different name or clear the department filter to see everyone.'
              : 'Invite teammates from Settings → Members and they’ll show up here.'
          }
        />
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
