export function canManageProjects(role) {
  return role === 'ADMIN' || role === 'MANAGER';
}

export function canManageTasks(role) {
  return role === 'ADMIN' || role === 'MANAGER';
}

export function isBoardLocked(projectStatus) {
  return projectStatus === 'COMPLETED';
}
