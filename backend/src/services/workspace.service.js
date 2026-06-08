const prisma = require('../utils/prisma');

const DEFAULT_DEPARTMENTS = ['Engineering', 'Product', 'Operations', 'Growth'];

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

async function ensureDefault() {
  let workspace = await prisma.workspace.findFirst();
  if (!workspace) {
    workspace = await prisma.workspace.create({
      data: {
        name: 'WorkSphere',
        departments: DEFAULT_DEPARTMENTS,
      },
    });
  }
  return workspace;
}

async function getWorkspace() {
  return ensureDefault();
}

async function updateWorkspace({ name, departments }) {
  const workspace = await ensureDefault();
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

  if (Object.keys(data).length === 0) {
    return workspace;
  }

  return prisma.workspace.update({
    where: { id: workspace.id },
    data,
  });
}

async function countUsersInDepartment(department) {
  if (!department) return 0;
  return prisma.user.count({
    where: {
      deletedAt: null,
      department: { equals: department, mode: 'insensitive' },
    },
  });
}

module.exports = {
  ensureDefault,
  getWorkspace,
  updateWorkspace,
  countUsersInDepartment,
  sanitizeDepartments,
  sanitizeName,
};
