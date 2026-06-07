import { useEffect } from 'react';
import { useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import ProjectsSubSidebar from '../components/projects/ProjectsSubSidebar';
import ProjectSubHeader from '../components/projects/ProjectSubHeader';
import KanbanBoard from '../components/projects/KanbanBoard';
import NewTaskModal from '../components/projects/NewTaskModal';
import ProjectMembersModal from '../components/projects/ProjectMembersModal';
import TaskDetailDrawer from '../components/drawers/TaskDetailDrawer';
import useProjectsStore from '../store/projectsStore';

const SKELETON_COUNT = 3;
const EMPTY_TASKS = [];

function ProjectDetail() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const numericProjectId = Number(projectId);
  const { setSubSidebarContent } = useOutletContext();

  const activeProject = useProjectsStore((state) => state.activeProject);
  const activeProjectId = useProjectsStore((state) => state.activeProjectId);
  const tasks = useProjectsStore(
    (state) => state.tasksByProjectId[numericProjectId] ?? EMPTY_TASKS
  );
  const isLoadingTasks = useProjectsStore((state) => state.isLoadingTasks);
  const error = useProjectsStore((state) => state.error);
  const fetchProject = useProjectsStore((state) => state.fetchProject);
  const fetchTasks = useProjectsStore((state) => state.fetchTasks);
  const openTaskDrawer = useProjectsStore((state) => state.openTaskDrawer);
  const openMembersModal = useProjectsStore((state) => state.openMembersModal);

  useEffect(() => {
    setSubSidebarContent(<ProjectsSubSidebar activeProjectId={projectId} />);
    return () => setSubSidebarContent(null);
  }, [setSubSidebarContent, projectId]);

  useEffect(() => {
    if (!projectId) return;
    fetchProject(projectId);
    fetchTasks(projectId);
  }, [projectId, fetchProject, fetchTasks]);

  useEffect(() => {
    const activeTask = searchParams.get('activeTask');
    if (!activeTask || isLoadingTasks) return;

    const taskId = Number(activeTask);
    if (Number.isNaN(taskId)) {
      setSearchParams({}, { replace: true });
      return;
    }

    const taskExists = tasks.some((t) => Number(t.id) === taskId);
    if (taskExists) {
      openTaskDrawer(taskId);
    }
    setSearchParams({}, { replace: true });
  }, [searchParams, isLoadingTasks, tasks, openTaskDrawer, setSearchParams]);

  const isProjectReady =
    activeProject && Number(activeProject.id) === numericProjectId;

  if (!isProjectReady) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-1 items-center justify-center">
          <p className="text-sm text-ink-muted">
            {error && Number(activeProjectId) === numericProjectId
              ? error
              : 'Loading project...'}
          </p>
        </div>
        <NewTaskModal />
        <ProjectMembersModal projectId={numericProjectId} />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {error && (
        <p className="border-b border-stone-200/60 bg-semantic-error/5 px-6 py-2 text-sm text-semantic-error">
          {error}
        </p>
      )}

      <ProjectSubHeader project={activeProject} onOpenMembers={openMembersModal} />

      {isLoadingTasks ? (
        <div className="grid flex-1 grid-cols-3 gap-4 p-6">
          {Array.from({ length: SKELETON_COUNT }, (_, i) => (
            <div key={i} className="animate-pulse rounded-xl bg-stone-100" />
          ))}
        </div>
      ) : (
        <KanbanBoard
          projectId={numericProjectId}
          projectStatus={activeProject.status}
          tasks={tasks}
          onTaskClick={openTaskDrawer}
        />
      )}

      <NewTaskModal />
      <ProjectMembersModal projectId={numericProjectId} />
      <TaskDetailDrawer
        projectId={numericProjectId}
        projectStatus={activeProject.status}
      />
    </div>
  );
}

export default ProjectDetail;
