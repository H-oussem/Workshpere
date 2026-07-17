const prisma = require('../utils/prisma');

function stripControlChars(value) {
  return String(value).replace(/[\x00-\x1F\x7F]/g, '');
}

function sanitizeName(name) {
  return stripControlChars(name).trim();
}

function sanitizeDepartments(departments) {
  const seen = new Set();
  const result = [];

  for (const raw of departments) {
    const cleaned = sanitizeName(raw);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length > 20) break;
  }

  return result;
}

async function getWorkspace(workspaceId) {
  const workspace = await prisma.workspace.findUnique({ where: { id: Number(workspaceId) } });
  if (!workspace) {
    const error = new Error('Workspace not found');
    error.status = 404;
    throw error;
  }
  return workspace;
}

async function updateWorkspace(workspaceId, { name, departments, dismissOnboarding }) {
  const workspace = await getWorkspace(workspaceId);
  const data = {};

  if (name !== undefined) {
    const cleaned = sanitizeName(name);
    if (!cleaned || cleaned.length > 100) {
      const error = new Error('Workspace name must be 1–100 characters');
      error.status = 400;
      throw error;
    }
    data.name = cleaned;
  }

  if (departments !== undefined) {
    const cleanedDepartments = sanitizeDepartments(departments);
    if (cleanedDepartments.length < 1) {
      const error = new Error('At least one department is required');
      error.status = 400;
      throw error;
    }
    data.departments = cleanedDepartments;
  }

  if (dismissOnboarding === true) {
    data.onboardingDismissedAt = new Date();
  }

  if (Object.keys(data).length === 0) {
    return workspace;
  }

  return prisma.workspace.update({
    where: { id: workspace.id },
    data,
  });
}

async function countUsersInDepartment(workspaceId, department) {
  if (!department) return 0;
  return prisma.workspaceMember.count({
    where: {
      workspaceId: Number(workspaceId),
      status: { not: 'SUSPENDED' },
      department: { equals: department, mode: 'insensitive' },
      user: { deletedAt: null },
    },
  });
}

module.exports = {
  getWorkspace,
  updateWorkspace,
  countUsersInDepartment,
  sanitizeDepartments,
  sanitizeName,
};
