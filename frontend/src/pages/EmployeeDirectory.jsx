import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import DirectorySubSidebar from '../components/directory/DirectorySubSidebar';
import EmployeeCard from '../components/directory/EmployeeCard';
import useDirectoryStore from '../store/directoryStore';

const SKELETON_COUNT = 8;

function EmployeeDirectory() {
  const { setSubSidebarContent } = useOutletContext();
  const users = useDirectoryStore((state) => state.users);
  const isLoading = useDirectoryStore((state) => state.isLoading);
  const error = useDirectoryStore((state) => state.error);
  const viewMode = useDirectoryStore((state) => state.viewMode);
  const fetchUsers = useDirectoryStore((state) => state.fetchUsers);

  useEffect(() => {
    setSubSidebarContent(<DirectorySubSidebar />);
    fetchUsers();

    return () => setSubSidebarContent(null);
  }, [setSubSidebarContent, fetchUsers]);

  const layoutClass =
    viewMode === 'grid'
      ? 'grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4'
      : 'flex max-w-4xl flex-col gap-2 p-6';

  const skeletonClass =
    viewMode === 'grid'
      ? 'animate-pulse rounded-xl bg-stone-100 h-48'
      : 'animate-pulse rounded-xl bg-stone-100 h-20';

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      {error && (
        <p className="px-6 pt-6 text-sm text-semantic-error">{error}</p>
      )}

      {isLoading ? (
        <div className={layoutClass}>
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className={skeletonClass} />
          ))}
        </div>
      ) : (
        <div className={layoutClass}>
          {users.map((user) => (
            <EmployeeCard key={user.id} user={user} viewMode={viewMode} />
          ))}
        </div>
      )}

      {!isLoading && !error && users.length === 0 && (
        <p className="px-6 py-4 text-sm text-ink-muted">No employees found.</p>
      )}
    </div>
  );
}

export default EmployeeDirectory;
