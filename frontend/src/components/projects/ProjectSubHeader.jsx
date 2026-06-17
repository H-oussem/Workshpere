import { computeProgress } from '../../utils/taskDisplay';
import { canManageProjects } from '../../utils/projectPermissions';
import { PROJECT_STATUS_OPTIONS } from '../../utils/selectOptions';
import useAuthStore from '../../store/authStore';
import useProjectsStore from '../../store/projectsStore';
import SelectMenu from '../shared/SelectMenu';

function ProjectSubHeader({ project, onOpenMembers }) {
  const user = useAuthStore((state) => state.user);
  const updateProject = useProjectsStore((state) => state.updateProject);
  const canManage = canManageProjects(user?.role);
  const percent = computeProgress(project?.taskProgress);

  async function handleStatusChange(status) {
    await updateProject(project.id, { status });
  }

  return (
    <div className="flex shrink-0 items-center justify-between border-b border-stone-200/60 bg-card-base px-6 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate font-display text-lg font-semibold text-ink-primary">
          {project.name}
        </h2>
        {project.description && (
          <p className="truncate text-sm text-ink-muted">{project.description}</p>
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-stone-200">
            <div
              className="h-full rounded-full bg-accent-warm transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="text-xs text-ink-muted">{percent}%</span>
        </div>

        {canManage && (
          <>
            <SelectMenu
              value={project.status}
              onChange={handleStatusChange}
              options={PROJECT_STATUS_OPTIONS}
              size="sm"
              className="w-36"
              ariaLabel="Project status"
            />

            <button
              type="button"
              onClick={onOpenMembers}
              className="rounded-lg border border-stone-200/60 bg-card-base px-3 py-1.5 text-xs font-medium text-ink-primary shadow-premium-sm transition-colors hover:bg-warm-surface"
            >
              Members
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default ProjectSubHeader;
