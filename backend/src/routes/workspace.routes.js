const express = require('express');
const { body, validationResult } = require('express-validator');
const { verifyToken, requireRole, requireActiveWorkspace } = require('../middleware/auth.middleware');
const workspaceService = require('../services/workspace.service');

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
    const workspace = await workspaceService.getWorkspace(req.user.activeWorkspaceId);
    return res.status(200).json({ success: true, data: { workspace } });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.get('/departments/:name/count', async (req, res) => {
    try {
      const name = decodeURIComponent(req.params.name || '');
      const count = await workspaceService.countUsersInDepartment(req.user.activeWorkspaceId, name);
      return res.status(200).json({ success: true, data: { count } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/',
  requireRole('ADMIN'),
  body('name').optional().isString().trim().isLength({ min: 1, max: 100 }),
  body('departments').optional().isArray({ min: 1, max: 20 }),
  body('departments.*').optional().isString().trim().notEmpty(),
  body('dismissOnboarding').optional().isBoolean(),
  handleValidation,
  async (req, res) => {
    try {
      const workspace = await workspaceService.updateWorkspace(req.user.activeWorkspaceId, {
        name: req.body.name,
        departments: req.body.departments,
        dismissOnboarding: req.body.dismissOnboarding,
      });
      return res.status(200).json({ success: true, data: { workspace } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
