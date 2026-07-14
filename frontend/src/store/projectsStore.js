import { create } from 'zustand';
import * as projectsService from '../services/projects.service';
import * as tasksService from '../services/tasks.service';
import { computeProgress } from '../utils/taskDisplay';
import { computeMidPosition } from '../utils/positionUtils';

function updateProjectProgress(projects, projectId, tasks) {
  const completed = tasks.filter((t) => t.status === 'DONE').length;
  const total = tasks.length;
  return projects.map((p) =>
    Number(p.id) === Number(projectId) ? { ...p, taskProgress: { completed, total } } : p
  );
}

const useProjectsStore = create((set, get) => ({
  projects: [],
  activeProjectId: null,
  activeProject: null,
  tasksByProjectId: {},
  activeTaskId: null,
  activeTaskProjectId: null,
  commentsByTaskId: {},
  isLoadingProjects: false,
  isLoadingTasks: false,
  isLoadingComments: false,
  hasFetchedProjects: false,
  hasFetchedTasks: false,
  isSendingComment: false,
  isSavingTask: false,
  error: null,
  isNewProjectModalOpen: false,
  isNewTaskModalOpen: false,
  newTaskModalProjectId: null,
  isMembersModalOpen: false,

  clearError: () => set({ error: null }),

  openNewProjectModal: () => set({ isNewProjectModalOpen: true }),
  closeNewProjectModal: () => set({ isNewProjectModalOpen: false }),

  openNewTaskModal: (projectId) =>
    set({ isNewTaskModalOpen: true, newTaskModalProjectId: Number(projectId) }),
  closeNewTaskModal: () => set({ isNewTaskModalOpen: false, newTaskModalProjectId: null }),

  openMembersModal: () => set({ isMembersModalOpen: true }),
  closeMembersModal: () => set({ isMembersModalOpen: false }),

  fetchProjects: async () => {
    if (!get().hasFetchedProjects) set({ isLoadingProjects: true });
    set({ error: null });
    try {
      const projects = await projectsService.getProjects();
      set({ projects, isLoadingProjects: false, hasFetchedProjects: true });
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load projects',
        isLoadingProjects: false,
        hasFetchedProjects: true,
      });
    }
  },

  fetchProject: async (projectId) => {
    const id = Number(projectId);
    set({ activeProjectId: id, activeProject: null, error: null });
    try {
      const project = await projectsService.getProject(id);
      set((state) => ({
        activeProject: project,
        projects: state.projects.some((p) => Number(p.id) === id)
          ? state.projects.map((p) => (Number(p.id) === id ? { ...p, ...project } : p))
          : [project, ...state.projects],
      }));
      return project;
    } catch (err) {
      set({ error: err.response?.data?.error || 'Failed to load project' });
      throw err;
    }
  },

  createProject: async (payload) => {
    const project = await projectsService.createProject(payload);
    set((state) => ({
      projects: [{ ...project, taskProgress: { completed: 0, total: 0 } }, ...state.projects],
      isNewProjectModalOpen: false,
    }));
    return project;
  },

  updateProject: async (projectId, payload) => {
    const project = await projectsService.updateProject(projectId, payload);
    set((state) => ({
      activeProject: Number(state.activeProjectId) === Number(projectId) ? project : state.activeProject,
      projects: state.projects.map((p) => (Number(p.id) === Number(projectId) ? project : p)),
    }));
    return project;
  },

  deleteProject: async (projectId) => {
    await projectsService.deleteProject(projectId);
    set((state) => ({
      projects: state.projects.filter((p) => Number(p.id) !== Number(projectId)),
      activeProject:
        Number(state.activeProjectId) === Number(projectId) ? null : state.activeProject,
    }));
  },

  addProjectMember: async (projectId, userId) => {
    const member = await projectsService.addProjectMember(projectId, userId);
    set((state) => {
      if (!state.activeProject || Number(state.activeProject.id) !== Number(projectId)) {
        return state;
      }
      const exists = state.activeProject.members?.some((m) => Number(m.userId) === Number(userId));
      if (exists) return state;
      return {
        activeProject: {
          ...state.activeProject,
          members: [...(state.activeProject.members || []), member],
        },
      };
    });
    return member;
  },

  removeProjectMember: async (projectId, userId) => {
    await projectsService.removeProjectMember(projectId, userId);
    set((state) => {
      if (!state.activeProject || Number(state.activeProject.id) !== Number(projectId)) {
        return state;
      }
      return {
        activeProject: {
          ...state.activeProject,
          members: state.activeProject.members.filter((m) => Number(m.userId) !== Number(userId)),
        },
      };
    });
  },

  fetchTasks: async (projectId) => {
    const id = Number(projectId);
    if (!get().hasFetchedTasks) set({ isLoadingTasks: true });
    set({ error: null });
    try {
      const tasks = await tasksService.getTasks(id);
      set((state) => ({
        tasksByProjectId: { ...state.tasksByProjectId, [id]: tasks },
        isLoadingTasks: false,
        hasFetchedTasks: true,
        projects: updateProjectProgress(state.projects, id, tasks),
        activeProject:
          state.activeProject && Number(state.activeProject.id) === id
            ? {
                ...state.activeProject,
                taskProgress: {
                  completed: tasks.filter((t) => t.status === 'DONE').length,
                  total: tasks.length,
                },
              }
            : state.activeProject,
      }));
    } catch (err) {
      set({
        error: err.response?.data?.error || 'Failed to load tasks',
        isLoadingTasks: false,
        hasFetchedTasks: true,
      });
    }
  },

  createTask: async (projectId, payload) => {
    const task = await tasksService.createTask(projectId, payload);
    set((state) => {
      const tasks = [...(state.tasksByProjectId[projectId] || []), task];
      return {
        tasksByProjectId: { ...state.tasksByProjectId, [projectId]: tasks },
        projects: updateProjectProgress(state.projects, projectId, tasks),
        isNewTaskModalOpen: false,
        newTaskModalProjectId: null,
        activeProject:
          state.activeProject && Number(state.activeProject.id) === Number(projectId)
            ? {
                ...state.activeProject,
                taskProgress: {
                  completed: tasks.filter((t) => t.status === 'DONE').length,
                  total: tasks.length,
                },
              }
            : state.activeProject,
      };
    });
    return task;
  },

  updateTask: async (projectId, taskId, payload) => {
    set({ isSavingTask: true });
    try {
      const task = await tasksService.updateTask(projectId, taskId, payload);
      set((state) => {
        const tasks = (state.tasksByProjectId[projectId] || []).map((t) =>
          Number(t.id) === Number(taskId) ? task : t
        );
        return {
          tasksByProjectId: { ...state.tasksByProjectId, [projectId]: tasks },
          projects: updateProjectProgress(state.projects, projectId, tasks),
          isSavingTask: false,
          activeProject:
            state.activeProject && Number(state.activeProject.id) === Number(projectId)
              ? {
                  ...state.activeProject,
                  taskProgress: {
                    completed: tasks.filter((t) => t.status === 'DONE').length,
                    total: tasks.length,
                  },
                }
              : state.activeProject,
        };
      });
      return task;
    } catch (err) {
      set({
        isSavingTask: false,
        error: err.response?.data?.error || 'Failed to update task',
      });
      throw err;
    }
  },

  moveTask: async (projectId, taskId, { status, afterTaskId, beforeTaskId }) => {
    const id = Number(projectId);
    const snapshot = [...(get().tasksByProjectId[id] || [])];

    set((state) => {
      const tasks = [...(state.tasksByProjectId[id] || [])];
      const idx = tasks.findIndex((t) => Number(t.id) === Number(taskId));
      if (idx === -1) return state;

      const moved = { ...tasks[idx], status };
      const without = tasks.filter((t) => Number(t.id) !== Number(taskId));
      const column = without.filter((t) => t.status === status).sort((a, b) => a.position - b.position);

      let insertAt = column.length;
      if (beforeTaskId) {
        insertAt = column.findIndex((t) => Number(t.id) === Number(beforeTaskId));
        if (insertAt === -1) insertAt = column.length;
      } else if (afterTaskId) {
        const afterIdx = column.findIndex((t) => Number(t.id) === Number(afterTaskId));
        insertAt = afterIdx === -1 ? column.length : afterIdx + 1;
      }

      const optimisticPosition = computeMidPosition(column, insertAt);
      column.splice(insertAt, 0, { ...moved, position: optimisticPosition });
      const other = without.filter((t) => t.status !== status);
      const merged = [...other, ...column];

      return {
        tasksByProjectId: { ...state.tasksByProjectId, [id]: merged },
        projects: updateProjectProgress(state.projects, id, merged),
      };
    });

    try {
      const task = await tasksService.updateTask(projectId, taskId, {
        status,
        afterTaskId,
        beforeTaskId,
      });
      set((state) => {
        const tasks = (state.tasksByProjectId[id] || []).map((t) =>
          Number(t.id) === Number(taskId) ? task : t
        );
        return {
          tasksByProjectId: { ...state.tasksByProjectId, [id]: tasks },
          projects: updateProjectProgress(state.projects, id, tasks),
          activeProject:
            state.activeProject && Number(state.activeProject.id) === id
              ? {
                  ...state.activeProject,
                  taskProgress: {
                    completed: tasks.filter((t) => t.status === 'DONE').length,
                    total: tasks.length,
                  },
                }
              : state.activeProject,
        };
      });
      return task;
    } catch (err) {
      set((state) => ({
        tasksByProjectId: { ...state.tasksByProjectId, [id]: snapshot },
        projects: updateProjectProgress(state.projects, id, snapshot),
        error: err.response?.data?.error || 'Failed to move task',
      }));
      throw err;
    }
  },

  deleteTask: async (projectId, taskId) => {
    await tasksService.deleteTask(projectId, taskId);
    set((state) => {
      const tasks = (state.tasksByProjectId[projectId] || []).filter(
        (t) => Number(t.id) !== Number(taskId)
      );
      return {
        tasksByProjectId: { ...state.tasksByProjectId, [projectId]: tasks },
        activeTaskId: Number(state.activeTaskId) === Number(taskId) ? null : state.activeTaskId,
        activeTaskProjectId:
          Number(state.activeTaskId) === Number(taskId) ? null : state.activeTaskProjectId,
        projects: updateProjectProgress(state.projects, projectId, tasks),
      };
    });
  },

  openTaskDrawer: (taskId, projectId) =>
    set({
      activeTaskId: Number(taskId),
      activeTaskProjectId: projectId ? Number(projectId) : null,
    }),
  closeTaskDrawer: () => set({ activeTaskId: null, activeTaskProjectId: null }),

  refreshAllProjectTasks: async () => {
    const { projects, fetchProjects, fetchTasks } = get();
    if (!projects.length) {
      await fetchProjects();
    }
    const list = get().projects;
    await Promise.all(list.map((p) => fetchTasks(p.id)));
  },

  fetchTaskComments: async (projectId, taskId) => {
    const key = Number(taskId);
    set({ isLoadingComments: true });
    try {
      const comments = await tasksService.getTaskComments(projectId, taskId);
      set((state) => ({
        commentsByTaskId: { ...state.commentsByTaskId, [key]: comments },
        isLoadingComments: false,
      }));
    } catch (err) {
      set({
        isLoadingComments: false,
        error: err.response?.data?.error || 'Failed to load comments',
      });
    }
  },

  addTaskComment: async (projectId, taskId, content) => {
    set({ isSendingComment: true });
    try {
      const comment = await tasksService.addTaskComment(projectId, taskId, content);
      const key = Number(taskId);
      set((state) => {
        const tasks = (state.tasksByProjectId[projectId] || []).map((t) =>
          Number(t.id) === key
            ? { ...t, _count: { comments: (t._count?.comments || 0) + 1 } }
            : t
        );
        return {
          commentsByTaskId: {
            ...state.commentsByTaskId,
            [key]: [...(state.commentsByTaskId[key] || []), comment],
          },
          tasksByProjectId: { ...state.tasksByProjectId, [projectId]: tasks },
          isSendingComment: false,
        };
      });
      return comment;
    } catch (err) {
      set({
        isSendingComment: false,
        error: err.response?.data?.error || 'Failed to add comment',
      });
      throw err;
    }
  },

  updateMemberStatus: (userId, status) => {
    const uid = Number(userId);
    set((state) => {
      // TaskDetailDrawer derives the open task from tasksByProjectId,
      // so patching assignees here covers the drawer as well.
      const tasksByProjectId = {};
      for (const [projectId, tasks] of Object.entries(state.tasksByProjectId)) {
        tasksByProjectId[projectId] = tasks.map((task) =>
          task.assignee?.id === uid
            ? { ...task, assignee: { ...task.assignee, status } }
            : task
        );
      }
      return { tasksByProjectId };
    });
  },

  getProgressPercent: (projectId) => {
    const state = get();
    const project =
      state.activeProject && Number(state.activeProject.id) === Number(projectId)
        ? state.activeProject
        : state.projects.find((p) => Number(p.id) === Number(projectId));
    return computeProgress(project?.taskProgress);
  },
}));

export default useProjectsStore;
