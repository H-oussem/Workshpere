import { useEffect } from 'react';
import useProjectsStore from '../../store/projectsStore';

function QuickTaskProjectPicker({ isOpen, onClose }) {
  const projects = useProjectsStore((s) => s.projects);
  const isLoadingProjects = useProjectsStore((s) => s.isLoadingProjects);
  const fetchProject = useProjectsStore((s) => s.fetchProject);
  const openNewTaskModal = useProjectsStore((s) => s.openNewTaskModal);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleEscape(e) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSelect(projectId) {
    await fetchProject(projectId);
    openNewTaskModal(projectId);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink-primary/30 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-sm animate-scale-in rounded-xl border border-stone-200/60 bg-card-base p-5 shadow-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Choose project for new task"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-ink-primary">
            Choose a project
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted transition-colors hover:bg-warm-surface hover:text-ink-primary"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {isLoadingProjects ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-stone-100" />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <p className="text-sm text-ink-muted">No projects available. Create a project first.</p>
        ) : (
          <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {projects.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => handleSelect(project.id)}
                className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-ink-primary transition-colors hover:bg-warm-surface"
              >
                {project.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default QuickTaskProjectPicker;
