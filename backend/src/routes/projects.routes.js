const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken, requireRole, requireActiveWorkspace } = require('../middleware/auth.middleware');
const { requireProjectMember } = require('../middleware/projectMember.middleware');
const projectsService = require('../services/projects.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get('/', async (req, res) => {
  try {
    const projects = await projectsService.listProjectsForUser(req.user.userId, req.user.activeWorkspaceId);
    return res.status(200).json({ success: true, data: { projects } });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.post(
  '/',
  requireRole('ADMIN', 'MANAGER'),
  body('name').trim().notEmpty().withMessage('Project name is required').isLength({ max: 200 }),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('memberIds').optional().isArray().withMessage('memberIds must be an array'),
  handleValidation,
  async (req, res) => {
    try {
      const project = await projectsService.createProject(
        req.user.userId,
        req.user.role,
        req.body,
        req.user.activeWorkspaceId
      );
      return res.status(201).json({ success: true, data: { project } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/:projectId',
  param('projectId').toInt().isInt({ min: 1 }),
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const project = await projectsService.getProjectById(projectId);
      return res.status(200).json({ success: true, data: { project } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:projectId',
  param('projectId').toInt().isInt({ min: 1 }),
  body('name').optional().trim().notEmpty().isLength({ max: 200 }),
  body('description').optional().trim().isLength({ max: 2000 }),
  body('status').optional().isIn(['ACTIVE', 'ON_HOLD', 'COMPLETED']),
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const project = await projectsService.updateProject(projectId, req.user.role, req.body);
      return res.status(200).json({ success: true, data: { project } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:projectId',
  param('projectId').toInt().isInt({ min: 1 }),
  handleValidation,
  requireProjectMember,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const result = await projectsService.softDeleteProject(projectId, req.user.role);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:projectId/members',
  param('projectId').toInt().isInt({ min: 1 }),
  body('userId').toInt().isInt({ min: 1 }).withMessage('userId is required'),
  handleValidation,
  requireProjectMember,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const member = await projectsService.addProjectMember(
        projectId,
        req.user.role,
        req.body.userId,
        req.user.activeWorkspaceId
      );
      return res.status(201).json({ success: true, data: { member } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:projectId/members/:userId',
  param('projectId').toInt().isInt({ min: 1 }),
  param('userId').toInt().isInt({ min: 1 }),
  handleValidation,
  requireProjectMember,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const targetUserId = parseInt(req.params.userId, 10);
      const result = await projectsService.removeProjectMember(
        projectId,
        req.user.role,
        targetUserId,
        req.user.userId
      );
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
