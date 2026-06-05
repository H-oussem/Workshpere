import useDirectoryStore from '../../store/directoryStore';

const DEPARTMENTS = ['All', 'Engineering', 'Product', 'Operations', 'Growth'];

function DirectorySubSidebar() {
  const searchQuery = useDirectoryStore((state) => state.searchQuery);
  const departmentFilter = useDirectoryStore((state) => state.departmentFilter);
  const viewMode = useDirectoryStore((state) => state.viewMode);
  const setSearchQuery = useDirectoryStore((state) => state.setSearchQuery);
  const setDepartmentFilter = useDirectoryStore((state) => state.setDepartmentFilter);
  const setViewMode = useDirectoryStore((state) => state.setViewMode);

  return (
    <div className="flex flex-col gap-4 p-4">
      <input
        type="search"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search employees..."
        className="w-full rounded-lg border border-stone-200/60 bg-warm-surface px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent-warm focus:outline-none"
      />

      <div className="flex flex-wrap gap-2">
        {DEPARTMENTS.map((dept) => {
          const isActive =
            dept === 'All' ? departmentFilter === '' : departmentFilter === dept;

          return (
            <button
              key={dept}
              type="button"
              onClick={() => setDepartmentFilter(dept === 'All' ? '' : dept)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-accent-warm text-white'
                  : 'bg-warm-surface text-ink-muted hover:bg-stone-200'
              }`}
            >
              {dept}
            </button>
          );
        })}
      </div>

      <div className="flex gap-1 rounded-lg border border-stone-200/60 bg-warm-surface p-1">
        <button
          type="button"
          onClick={() => setViewMode('grid')}
          className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            viewMode === 'grid'
              ? 'bg-accent-warm text-white'
              : 'text-ink-muted hover:bg-stone-200'
          }`}
        >
          Grid
        </button>
        <button
          type="button"
          onClick={() => setViewMode('list')}
          className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            viewMode === 'list'
              ? 'bg-accent-warm text-white'
              : 'text-ink-muted hover:bg-stone-200'
          }`}
        >
          List
        </button>
      </div>
    </div>
  );
}

export default DirectorySubSidebar;
