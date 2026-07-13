const express = require('express');
const { body, validationResult } = require('express-validator');
const { verifyToken } = require('../middleware/auth.middleware');
const authService = require('../services/auth.service');

const router = express.Router();

const isProd = process.env.NODE_ENV === 'production';

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'lax' : 'strict',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

// POST /api/workspaces — authenticated user creating an ADDITIONAL
// workspace (not the anonymous /signup path). Reachable from the workspace
// switcher's "+ New workspace". Switches the session into it immediately.
router.post(
  '/',
  verifyToken,
  [body('name').trim().notEmpty().withMessage('Workspace name is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { user, workspace } = await authService.createAdditionalWorkspace(
        req.user.userId,
        req.body.name
      );

      const token = authService.generateToken(user.id, workspace.id, user.role);
      res.cookie('token', token, getCookieOptions());

      return res.status(201).json({
        success: true,
        data: { user, workspace, activeWorkspaceId: workspace.id },
      });
    } catch (err) {
      return res
        .status(err.statusCode || err.status || 500)
        .json({ success: false, error: err.message });
    }
  }
);

module.exports = router;
