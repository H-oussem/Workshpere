import { create } from 'zustand';
import * as projectsService from '../services/projects.service';
import * as tasksService from '../services/tasks.service';
import { computeProgress } from '../utils/taskDisplay';
import { computeMidPosition } from '../utils/positionUtils';

// tasksByProjectId holds top-level tasks only, so progress counts those alone —
// subtasks never inflate a project's completion.
function taskProgressOf(tasks) {
  return {
    completed: tasks.filter((t) => t.status === 'DONE').length,
    total: tasks.length,
  };
}

// Single entry point for "this project's tasks changed": rewrites the task map and
// both progress mirrors (the projects list and activeProject) so they can't drift.
function withTasks(state, projectId, tasks) {
  const id = Number(projectId);
  const progress = taskProgressOf(tasks);
  return {
    tasksByProjectId: { ...state.tasksByProjectId, [id]: tasks },
    projects: state.projects.map((p) =>
      Number(p.id) === id ? { ...p, taskProgress: progress } : p
    ),
    activeProject:
      state.activeProject && Number(state.activeProject.id) === id
        ? { ...state.activeProject, taskProgress: progress }
        : state.activeProject,
  };
}

function detachSubtask(parent, taskId) {
  if (!parent.subtasks?.some((s) => Number(s.id) === taskId)) return parent;
  return { ...parent, subtasks: parent.subtasks.filter((s) => Number(s.id) !== taskId) };
}

// Every task carries a nested snapshot of its blockers' statuses (blockedBy[].blocker),
// so completing a blocker leaves those copies stale — the dependent would keep its
// "Blocked" pill, and the client-side drag guard would refuse a move the server now
// allows. Push the new status into every copy that references this task.
function syncBlockerSnapshots(tasks, taskId, status) {
  const id = Number(taskId);
  return tasks.map((t) => {
    const stale = t.blockedBy?.some((d) => Number(d.blockerId) === id && d.blocker?.status !== status);
    if (!stale) return t;
    return {
      ...t,
      blockedBy: t.blockedBy.map((d) =>
        Number(d.blockerId) === id ? { ...d, blocker: { ...d.blocker, status } } : d
      ),
    };
  });
}

// The server returns whichever task was written, top-level or subtask. Top-level
// rows live in the map; subtasks live nested under their parent. Re-parenting moves
// a task between those two homes, so strip it from the old one before inserting.
function applyTaskUpdate(state, projectId, task) {
  const id = Number(projectId);
  const taskId = Number(task.id);
  const parentId = task.parentTaskId == null ? null : Number(task.parentTaskId);
  const current = state.tasksByProjectId[id] || [];

  if (parentId === null) {
    const exists = current.some((t) => Number(t.id) === taskId);
    const placed = exists
      ? current.map((t) => (Number(t.id) === taskId ? task : t))
      : [...current.map((t) => detachSubtask(t, taskId)), task];
    return withTasks(state, id, syncBlockerSnapshots(placed, taskId, task.status));
  }

  const placed = current
    .filter((t) => Number(t.id) !== taskId)
    .map((t) => {
      if (Number(t.id) !== parentId) return detachSubtask(t, taskId);
      const subtasks = t.subtasks || [];
      const next = subtasks.some((s) => Number(s.id) === taskId)
        ? subtasks.map((s) => (Number(s.id) === taskId ? task : s))
        : [...subtasks, task];
      return { ...t, subtasks: [...next].sort((a, b) => a.position - b.position) };
    });
  return withTasks(state, id, placed);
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
  setError: (error) => set({ error }),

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
        ...withTasks(state, id, tasks),
        isLoadingTasks: false,
        hasFetchedTasks: true,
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
    set((state) => ({
      ...applyTaskUpdate(state, projectId, task),
      isNewTaskModalOpen: false,
      newTaskModalProjectId: null,
    }));
    return task;
  },

  createSubtask: async (projectId, parentTaskId, payload) => {
    set({ isSavingTask: true });
    try {
      const task = await tasksService.createTask(projectId, {
        ...payload,
        parentTaskId: Number(parentTaskId),
      });
      set((state) => ({ ...applyTaskUpdate(state, projectId, task), isSavingTask: false }));
      return task;
    } catch (err) {
      set({
        isSavingTask: false,
        error: err.response?.data?.error || 'Failed to add subtask',
      });
      throw err;
    }
  },

  updateTask: async (projectId, taskId, payload) => {
    set({ isSavingTask: true });
    try {
      const task = await tasksService.updateTask(projectId, taskId, payload);
      set((state) => ({ ...applyTaskUpdate(state, projectId, task), isSavingTask: false }));
      return task;
    } catch (err) {
      set({
        isSavingTask: false,
        error: err.response?.data?.error || 'Failed to update task',
      });
      throw err;
    }
  },

  addDependency: async (projectId, taskId, blockerId) => {
    set({ isSavingTask: true });
    try {
      const task = await tasksService.addTaskDependency(projectId, taskId, blockerId);
      set((state) => ({ ...applyTaskUpdate(state, projectId, task), isSavingTask: false }));
      return task;
    } catch (err) {
      set({
        isSavingTask: false,
        error: err.response?.data?.error || 'Failed to add dependency',
      });
      throw err;
    }
  },

  removeDependency: async (projectId, taskId, blockerId) => {
    set({ isSavingTask: true });
    try {
      const task = await tasksService.removeTaskDependency(projectId, taskId, blockerId);
      set((state) => ({ ...applyTaskUpdate(state, projectId, task), isSavingTask: false }));
      return task;
    } catch (err) {
      set({
        isSavingTask: false,
        error: err.response?.data?.error || 'Failed to remove dependency',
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

      return withTasks(state, id, merged);
    });

    try {
      const task = await tasksService.updateTask(projectId, taskId, {
        status,
        afterTaskId,
        beforeTaskId,
      });
      set((state) => applyTaskUpdate(state, id, task));
      return task;
    } catch (err) {
      set((state) => ({
        ...withTasks(state, id, snapshot),
        error: err.response?.data?.error || 'Failed to move task',
      }));
      throw err;
    }
  },

  deleteTask: async (projectId, taskId) => {
    await tasksService.deleteTask(projectId, taskId);
    set((state) => {
      const id = Number(projectId);
      // Deleting a parent cascades to its subtasks server-side; deleting a subtask
      // only clears it from its parent's nested list.
      const tasks = (state.tasksByProjectId[id] || [])
        .filter((t) => Number(t.id) !== Number(taskId))
        .map((t) => detachSubtask(t, Number(taskId)));
      return {
        ...withTasks(state, id, tasks),
        activeTaskId: Number(state.activeTaskId) === Number(taskId) ? null : state.activeTaskId,
        activeTaskProjectId:
          Number(state.activeTaskId) === Number(taskId) ? null : state.activeTaskProjectId,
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
        const id = Number(projectId);
        const tasks = (state.tasksByProjectId[id] || []).map((t) =>
          Number(t.id) === key
            ? { ...t, _count: { comments: (t._count?.comments || 0) + 1 } }
            : t
        );
        return {
          commentsByTaskId: {
            ...state.commentsByTaskId,
            [key]: [...(state.commentsByTaskId[key] || []), comment],
          },
          tasksByProjectId: { ...state.tasksByProjectId, [id]: tasks },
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
      const patchAssignee = (task) =>
        task.assignee?.id === uid
          ? { ...task, assignee: { ...task.assignee, status } }
          : task;

      const tasksByProjectId = {};
      for (const [projectId, tasks] of Object.entries(state.tasksByProjectId)) {
        tasksByProjectId[projectId] = tasks.map((task) => {
          const patched = patchAssignee(task);
          if (!task.subtasks?.length) return patched;
          return { ...patched, subtasks: task.subtasks.map(patchAssignee) };
        });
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
