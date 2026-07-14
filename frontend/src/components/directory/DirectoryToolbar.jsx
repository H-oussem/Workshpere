import { useEffect } from 'react';
import useDirectoryStore from '../../store/directoryStore';
import useWorkspaceStore, { selectWorkspaceDepartments } from '../../store/workspaceStore';

function DirectoryToolbar({ resultCount = null }) {
  const searchQuery = useDirectoryStore((state) => state.searchQuery);
  const departmentFilter = useDirectoryStore((state) => state.departmentFilter);
  const viewMode = useDirectoryStore((state) => state.viewMode);
  const setSearchQuery = useDirectoryStore((state) => state.setSearchQuery);
  const setDepartmentFilter = useDirectoryStore((state) => state.setDepartmentFilter);
  const setViewMode = useDirectoryStore((state) => state.setViewMode);

  const departments = useWorkspaceStore(selectWorkspaceDepartments);
  const fetchWorkspace = useWorkspaceStore((state) => state.fetchWorkspace);
  const departmentFilters = ['All', ...departments];

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  useEffect(() => {
    if (!departmentFilter) return;
    const stillValid = departments.some(
      (dept) => dept.toLowerCase() === departmentFilter.toLowerCase()
    );
    if (!stillValid) {
      setDepartmentFilter('');
    }
  }, [departments, departmentFilter, setDepartmentFilter]);

  return (
    <div className="border-b border-stone-200/60 bg-card-base px-6 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search employees..."
          className="min-w-0 flex-1 max-w-md rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-warm focus:outline-none"
        />

        <div className="flex shrink-0 gap-1 rounded-lg border border-stone-200/60 bg-warm-surface p-1">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'grid'
                ? 'bg-card-base text-accent-warm shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-card-base text-accent-warm shadow-sm'
                : 'text-ink-muted hover:text-ink-primary'
            }`}
          >
            List
          </button>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
            Department
          </p>
          {resultCount !== null && (
            <p className="shrink-0 text-xs text-ink-muted">
              {resultCount} {resultCount === 1 ? 'person' : 'people'}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {departmentFilters.map((dept) => {
            const isActive =
              dept === 'All'
                ? departmentFilter === ''
                : dept.toLowerCase() === departmentFilter.toLowerCase();

            return (
              <button
                key={dept}
                type="button"
                onClick={() => setDepartmentFilter(dept === 'All' ? '' : dept)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-accent-warm text-white shadow-premium-sm'
                    : 'bg-warm-surface text-ink-muted hover:bg-stone-200'
                }`}
              >
                {dept}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default DirectoryToolbar;
