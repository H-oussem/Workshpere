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
      const user = await authService.loginUser(email, password);
      const token = authService.generateToken(user.id, user.role);
      res.cookie('token', token, getCookieOptions());
      res.json({ success: true, data: { user } });
    } catch (err) {
      if (err.statusCode === 401) {
        return res.status(401).json({ success: false, error: err.message });
      }
      console.error('Login error:', err);
      res.status(500).json({ success: false, error: 'Login failed' });
    }
  }
);

router.post('/logout', optionalVerifyToken, async (req, res) => {
  try {
    if (req.user?.userId) {
      const io = req.app.get('io');
      await presenceService.markUserLoggedOut(io, req.user.userId);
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
    const user = await authService.getUserById(req.user.userId);
    res.json({ success: true, data: { user } });
  } catch (err) {
    if (err.statusCode === 404) {
      return res.status(404).json({ success: false, error: err.message });
    }
    console.error('Me error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch user' });
  }
});

router.get('/socket-token', verifyToken, (req, res) => {
  try {
    const token = authService.generateSocketToken(req.user.userId, req.user.role);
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
