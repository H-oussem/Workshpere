const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyToken, requireRole, requireActiveWorkspace } = require('../middleware/auth.middleware');
const { requireProjectMember } = require('../middleware/projectMember.middleware');
const tasksService = require('../services/tasks.service');

// mergeParams: true — required so req.params.projectId is available from parent mount
const router = express.Router({ mergeParams: true });

router.use(verifyToken, requireActiveWorkspace);
router.use(requireProjectMember);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get('/', async (req, res) => {
  try {
    const projectId = parseInt(req.params.projectId, 10);
    const tasks = await tasksService.listTasks(projectId);
    return res.status(200).json({ success: true, data: { tasks } });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.post(
  '/',
  requireRole('ADMIN', 'MANAGER'),
  body('title').trim().notEmpty().withMessage('Task title is required').isLength({ max: 200 }),
  body('description').optional().trim().isLength({ max: 5000 }),
  body('assigneeId').optional({ nullable: true }).toInt(),
  body('deadline').optional({ nullable: true }).isISO8601(),
  body('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
  body('status').optional().isIn(['TODO', 'IN_PROGRESS', 'DONE']),
  body('parentTaskId').optional({ nullable: true }).toInt(),
  handleValidation,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const io = req.app.get('io');
      const task = await tasksService.createTask(
        projectId,
        req.user.userId,
        req.user.role,
        req.body,
        io
      );
      return res.status(201).json({ success: true, data: { task } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/:taskId',
  param('taskId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      const task = await tasksService.getTask(projectId, taskId);
      return res.status(200).json({ success: true, data: { task } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:taskId',
  param('taskId').toInt().isInt({ min: 1 }),
  body('title').optional().trim().notEmpty().isLength({ max: 200 }),
  body('description').optional().trim().isLength({ max: 5000 }),
  body('assigneeId').optional({ nullable: true }).toInt(),
  body('deadline').optional({ nullable: true }).isISO8601(),
  body('priority').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
  body('status').optional().isIn(['TODO', 'IN_PROGRESS', 'DONE']),
  body('afterTaskId').optional({ nullable: true }).toInt(),
  body('beforeTaskId').optional({ nullable: true }).toInt(),
  body('parentTaskId').optional({ nullable: true }).toInt(),
  handleValidation,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      const io = req.app.get('io');
      const task = await tasksService.updateTask(
        projectId,
        taskId,
        req.user.userId,
        req.user.role,
        req.body,
        io
      );
      return res.status(200).json({ success: true, data: { task } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:taskId',
  param('taskId').toInt().isInt({ min: 1 }),
  handleValidation,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      const result = await tasksService.softDeleteTask(projectId, taskId, req.user.role);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:taskId/dependencies',
  param('taskId').toInt().isInt({ min: 1 }),
  body('blockerId').notEmpty().withMessage('blockerId is required').toInt().isInt({ min: 1 }),
  handleValidation,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      const task = await tasksService.addDependency(
        projectId,
        taskId,
        req.body.blockerId,
        req.user.role
      );
      return res.status(201).json({ success: true, data: { task } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/:taskId/dependencies/:blockerId',
  param('taskId').toInt().isInt({ min: 1 }),
  param('blockerId').toInt().isInt({ min: 1 }),
  handleValidation,
  requireRole('ADMIN', 'MANAGER'),
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      const blockerId = parseInt(req.params.blockerId, 10);
      const task = await tasksService.removeDependency(
        projectId,
        taskId,
        blockerId,
        req.user.role
      );
      return res.status(200).json({ success: true, data: { task } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/:taskId/comments',
  param('taskId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      await tasksService.getTask(projectId, taskId);
      const comments = await tasksService.listTaskComments(taskId);
      return res.status(200).json({ success: true, data: { comments } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/:taskId/comments',
  param('taskId').toInt().isInt({ min: 1 }),
  body('content').trim().notEmpty().withMessage('Comment content is required'),
  handleValidation,
  async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const taskId = parseInt(req.params.taskId, 10);
      await tasksService.getTask(projectId, taskId);
      const comment = await tasksService.createTaskComment(
        taskId,
        req.user.userId,
        req.body.content
      );
      return res.status(201).json({ success: true, data: { comment } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
