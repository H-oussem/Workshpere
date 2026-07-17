const express = require('express');
const { body, query, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const authService = require('../services/auth.service');
const presenceService = require('../services/presence.service');
const { optionalVerifyToken, verifyToken } = require('../middleware/auth.middleware');

const router = express.Router();

const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many requests. Please try again later.' },
});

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

function toWorkspaceSummary(m) {
  return { id: m.workspaceId, name: m.workspace.name, role: m.role };
}

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { email, password } = req.body;
      const { profile, memberships } = await authService.loginUser(email, password);
      const workspaces = memberships.map(toWorkspaceSummary);

      if (memberships.length === 1) {
        const m = memberships[0];
        const token = authService.generateToken(profile.id, m.workspaceId, m.role);
        res.cookie('token', token, getCookieOptions());
        return res.json({
          success: true,
          data: {
            user: { ...profile, role: m.role, department: m.department },
            workspaces,
            hasActiveWorkspace: true,
            activeWorkspaceId: m.workspaceId,
          },
        });
      }

      // 0 memberships (defensive — shouldn't happen once signup/accept-invite
      // always create one) or 2+ memberships both get a partial session; the
      // frontend routes to /choose-workspace (or a "no workspace yet" state).
      const token = authService.generateToken(profile.id, null, null);
      res.cookie('token', token, getCookieOptions());
      return res.json({
        success: true,
        data: { user: profile, workspaces, hasActiveWorkspace: false },
      });
    } catch (err) {
      if (err.statusCode === 401) {
        return res.status(401).json({ success: false, error: err.message });
      }
      console.error('Login error:', err);
      res.status(500).json({ success: false, error: 'Login failed' });
    }
  }
);

router.post(
  '/signup',
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('workspaceName').trim().notEmpty().withMessage('Workspace name is required'),
    body('template').optional().isIn(['software', 'marketing', 'solo']),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { name, email, password, workspaceName, template } = req.body;
      const { user, workspace } = await authService.registerUser({
        name,
        email,
        password,
        workspaceName,
        template,
      });

      const token = authService.generateToken(user.id, workspace.id, user.role);
      res.cookie('token', token, getCookieOptions());

      return res.status(201).json({
        success: true,
        data: {
          user,
          workspaces: [{ id: workspace.id, name: workspace.name, role: user.role }],
          hasActiveWorkspace: true,
          activeWorkspaceId: workspace.id,
        },
      });
    } catch (err) {
      if (err.statusCode === 409) {
        return res.status(409).json({ success: false, error: err.message });
      }
      if (err.statusCode === 400) {
        return res.status(400).json({ success: false, error: err.message });
      }
      console.error('Signup error:', err);
      return res.status(500).json({ success: false, error: 'Signup failed' });
    }
  }
);

router.post(
  '/switch-workspace',
  verifyToken,
  [body('workspaceId').isInt({ min: 1 }).withMessage('workspaceId is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const workspaceId = Number(req.body.workspaceId);
      const user = await authService.switchWorkspace(req.user.userId, workspaceId);
      const token = authService.generateToken(req.user.userId, workspaceId, user.role);
      res.cookie('token', token, getCookieOptions());
      return res.json({ success: true, data: { user, activeWorkspaceId: workspaceId } });
    } catch (err) {
      if (err.statusCode === 403) {
        return res.status(403).json({ success: false, error: err.message });
      }
      console.error('Switch workspace error:', err);
      return res.status(500).json({ success: false, error: 'Failed to switch workspace' });
    }
  }
);

router.get('/my-workspaces', verifyToken, async (req, res) => {
  try {
    const workspaces = await authService.getMyWorkspaces(req.user.userId);
    return res.json({ success: true, data: { workspaces } });
  } catch (err) {
    console.error('My workspaces error:', err);
    return res.status(500).json({ success: false, error: 'Failed to load workspaces' });
  }
});

router.post('/logout', optionalVerifyToken, async (req, res) => {
  try {
    if (req.user?.userId) {
      const io = req.app.get('io');
      await presenceService.markUserLoggedOut(io, req.user.userId, req.user.activeWorkspaceId);
    }

    res.clearCookie('token', getCookieOptions());
    res.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/me', optionalVerifyToken, async (req, res) => {
  if (!req.user) {
    return res.json({ success: false, error: 'Not authenticated' });
  }

  try {
    const [user, workspaces] = await Promise.all([
      authService.getUserById(req.user.userId, req.user.activeWorkspaceId),
      authService.getMyWorkspaces(req.user.userId),
    ]);
    res.json({
      success: true,
      data: {
        user,
        workspaces,
        hasActiveWorkspace: req.user.activeWorkspaceId != null,
        activeWorkspaceId: req.user.activeWorkspaceId ?? null,
      },
    });
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({ success: false, error: err.message });
    }
    console.error('Me error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
});

router.get('/socket-token', verifyToken, (req, res) => {
  if (!req.user.activeWorkspaceId) {
    return res.status(400).json({ success: false, error: 'No active workspace' });
  }

  try {
    const token = authService.generateSocketToken(
      req.user.userId,
      req.user.activeWorkspaceId,
      req.user.role
    );
    return res.json({ success: true, data: { token } });
  } catch (err) {
    console.error('Socket token error:', err);
    return res.status(500).json({ success: false, error: 'Failed to issue socket token' });
  }
});

router.post(
  '/forgot-password',
  forgotPasswordLimiter,
  [body('email').isEmail().withMessage('Valid email is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      await authService.requestPasswordReset(req.body.email);
      return res.status(200).json({
        success: true,
        data: {
          message: 'If an account exists for that email, a reset link has been sent.',
        },
      });
    } catch (err) {
      console.error('Forgot password error:', err);
      return res.status(500).json({ success: false, error: 'Request failed' });
    }
  }
);

router.get(
  '/reset-password/validate',
  [query('token').notEmpty().withMessage('Token is required')],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const result = await authService.validateResetToken(req.query.token);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      if (err.statusCode === 400) {
        return res.status(400).json({ success: false, error: err.message });
      }
      console.error('Validate reset token error:', err);
      return res.status(500).json({ success: false, error: 'Validation failed' });
    }
  }
);

router.post(
  '/reset-password',
  [
    body('token').notEmpty().withMessage('Token is required'),
    body('newPassword')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { type, user } = await authService.resetPasswordWithToken(
        req.body.token,
        req.body.newPassword
      );
      return res.status(200).json({ success: true, data: { type, user } });
    } catch (err) {
      if (err.statusCode === 400) {
        return res.status(400).json({ success: false, error: err.message });
      }
      console.error('Reset password error:', err);
      return res.status(500).json({ success: false, error: 'Reset failed' });
    }
  }
);

module.exports = router;
