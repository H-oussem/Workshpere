const prisma = require('../utils/prisma');

async function requireProjectMember(req, res, next) {
  try {
    const projectId = parseInt(req.params.projectId, 10);
    if (Number.isNaN(projectId)) {
      return res
        .status(400)
        .json({ success: false, error: 'Invalid or malformed project identifier' });
    }

    const project = await prisma.project.findFirst({
      where: { id: projectId, deletedAt: null, workspaceId: req.user.activeWorkspaceId },
    });

    if (!project) {
      return res
        .status(404)
        .json({ success: false, error: 'Project not found or has been deleted' });
    }

    const [member, workspaceMembership] = await Promise.all([
      prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: req.user.userId,
          },
        },
      }),
      // Live status check — a suspended member keeps their ProjectMember row
      // (it's not cleaned up on suspension), so this is what actually stops
      // them mid-session instead of waiting out the JWT's 24h lifetime.
      prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: { workspaceId: req.user.activeWorkspaceId, userId: req.user.userId },
        },
        select: { status: true },
      }),
    ]);

    if (!member || workspaceMembership?.status !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: Access requires active project membership',
      });
    }

    req.project = project;
    req.projectMember = member;
    next();
  } catch {
    return res
      .status(500)
      .json({ success: false, error: 'Internal system routing validation failure' });
  }
}

module.exports = { requireProjectMember };
