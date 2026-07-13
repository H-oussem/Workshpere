const express = require('express');
const { body, validationResult } = require('express-validator');
const { optionalVerifyToken } = require('../middleware/auth.middleware');
const usersService = require('../services/users.service');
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

// POST /api/invites/accept — strict server-side identity-binding contract:
// - new email: requires name+password, creates account + membership.
// - existing email, authenticated as that exact email: adds membership.
// - existing email, authenticated as a DIFFERENT account: 403 (never let an
//   arbitrary logged-in session attach itself to the invited workspace).
// - existing email, unauthenticated: 401 {requiresLogin, email} so the
//   frontend can redirect to /login?redirectTo=... and retry.
router.post(
  '/accept',
  optionalVerifyToken,
  [
    body('token').notEmpty().withMessage('Token is required'),
    body('name').optional().isString().trim(),
    body('password').optional().isString().isLength({ min: 8 }),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const result = await usersService.acceptInvite(
        { token: req.body.token, name: req.body.name, password: req.body.password },
        req.user?.userId
      );

      if (result.requiresLogin) {
        return res.status(401).json({
          success: false,
          error: 'Log in to accept this invite',
          requiresLogin: true,
          email: result.email,
        });
      }

      const token = authService.generateToken(
        result.user.id,
        result.workspaceId,
        result.user.role
      );
      res.cookie('token', token, getCookieOptions());

      return res.status(200).json({
        success: true,
        data: { user: result.user, activeWorkspaceId: result.workspaceId },
      });
    } catch (err) {
      const body = { success: false, error: err.message };
      if (err.needsAccount) body.needsAccount = true;
      return res.status(err.status || 500).json(body);
    }
  }
);

module.exports = router;
