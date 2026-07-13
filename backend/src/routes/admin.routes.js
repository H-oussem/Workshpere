const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { verifyToken, requireRole } = require('../middleware/auth.middleware');
const {
  listUsersAdmin,
  inviteUser,
  listInvites,
  revokeInvite,
  adminUpdateUser,
} = require('../services/users.service');

const router = express.Router();

router.use(verifyToken, requireRole('ADMIN'));

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get(
  '/users',
  query('search').optional().isString().trim(),
  query('includeInactive').optional().isIn(['true', 'false']),
  handleValidation,
  async (req, res) => {
    try {
      const users = await listUsersAdmin(req.user.activeWorkspaceId, {
        search: req.query.search,
        includeInactive: req.query.includeInactive === 'true',
      });
      return res.status(200).json({ success: true, data: { users } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/users',
  body('name').trim().notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('role')
    .isIn(['ADMIN', 'MANAGER', 'EMPLOYEE'])
    .withMessage('Role must be ADMIN, MANAGER, or EMPLOYEE'),
  body('department').optional({ nullable: true }).isString().trim(),
  handleValidation,
  async (req, res) => {
    try {
      const invite = await inviteUser(req.user.userId, req.user.activeWorkspaceId, req.body);
      return res.status(201).json({ success: true, data: { invite } });
    } catch (error) {
      if (error.status === 409) {
        return res.status(409).json({ success: false, error: error.message });
      }
      if (error.code === 'P2002') {
        return res.status(409).json({ success: false, error: 'Email already in use' });
      }
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get('/invites', async (req, res) => {
  try {
    const invites = await listInvites(req.user.activeWorkspaceId);
    return res.status(200).json({ success: true, data: { invites } });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.delete(
  '/invites/:id',
  param('id').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const result = await revokeInvite(req.user.userId, req.user.activeWorkspaceId, req.params.id);
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/users/:id',
  param('id').toInt().isInt({ min: 1 }),
  body('role').optional().isIn(['ADMIN', 'MANAGER', 'EMPLOYEE']),
  body('department').optional({ nullable: true }).isString().trim(),
  body('status').optional().isIn(['ACTIVE', 'SUSPENDED']),
  handleValidation,
  async (req, res) => {
    try {
      const user = await adminUpdateUser(req.user.userId, req.user.activeWorkspaceId, req.params.id, {
        role: req.body.role,
        department: req.body.department,
        status: req.body.status,
      });
      return res.status(200).json({ success: true, data: { user } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
