const express = require('express');
const { body, validationResult } = require('express-validator');
const authService = require('../services/auth.service');
const { optionalVerifyToken } = require('../middleware/auth.middleware');

const router = express.Router();

const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  maxAge: 24 * 60 * 60 * 1000,
};

router.post(
  '/register',
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password')
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
    body('role')
      .isIn(['ADMIN', 'MANAGER', 'EMPLOYEE'])
      .withMessage('Role must be ADMIN, MANAGER, or EMPLOYEE'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    try {
      const { name, email, password, role } = req.body;
      const user = await authService.registerUser(name, email, password, role);
      const token = authService.generateToken(user.id, user.role);
      res.cookie('token', token, cookieOptions);
      res.json({ success: true, data: { user } });
    } catch (err) {
      if (err.code === 'P2002') {
        return res.status(409).json({ success: false, error: 'Email already in use' });
      }
      console.error('Register error:', err);
      res.status(500).json({ success: false, error: 'Registration failed' });
    }
  }
);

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
      res.cookie('token', token, cookieOptions);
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

router.post('/logout', (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
  });
  res.json({ success: true });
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

module.exports = router;
