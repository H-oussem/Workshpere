function isManagerOrAdmin(role) {
  return role === 'ADMIN' || role === 'MANAGER';
}

function assertCanManageProject(role) {
  if (!isManagerOrAdmin(role)) {
    const error = new Error('Forbidden: Only admins and managers can manage projects');
    error.status = 403;
    throw error;
  }
}

function assertCanManageTask(role) {
  if (!isManagerOrAdmin(role)) {
    const error = new Error('Forbidden: Only admins and managers can manage tasks');
    error.status = 403;
    throw error;
  }
}

function assertProjectNotCompleted(project) {
  if (project?.status === 'COMPLETED') {
    const error = new Error('Forbidden: Project is completed and locked');
    error.status = 403;
    throw error;
  }
}

module.exports = {
  isManagerOrAdmin,
  assertCanManageProject,
  assertCanManageTask,
  assertProjectNotCompleted,
};
