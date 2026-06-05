const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { verifyToken } = require('../middleware/auth.middleware');
const {
  listUsers,
  getUserById,
  updateProfile,
  updateStatus,
  updateNotificationPrefs,
} = require('../services/users.service');

const router = express.Router();

// All routes require authentication
router.use(verifyToken);

// GET /api/users — directory list with optional filters
router.get(
  '/',
  [
    query('search').optional().isString().trim(),
    query('department').optional().isString().trim(),
    query('status')
      .optional()
      .isIn(['AVAILABLE', 'BUSY', 'MEETING', 'REMOTE', 'OFFLINE']),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ success: false, error: errors.array() });

    try {
      const users = await listUsers(req.query);
      res.json({ success: true, data: { users } });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// PATCH /api/users/me — update own profile and/or notification prefs
router.patch(
  '/me',
  [
    body('name').optional().isString().trim().notEmpty(),
    body('department').optional().isString().trim(),
    body('bio').optional().isString().trim(),
    body('avatar').optional({ checkFalsy: true }).isURL(),
    body('prefTaskAssigned').optional().isBoolean(),
    body('prefMeetingInvite').optional().isBoolean(),
    body('prefAnnouncement').optional().isBoolean(),
    body('prefChatMention').optional().isBoolean(),
    body('prefCallMissed').optional().isBoolean(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ success: false, error: errors.array() });

    try {
      const userId = req.user.userId;
      const {
        name,
        department,
        bio,
        avatar,
        prefTaskAssigned,
        prefMeetingInvite,
        prefAnnouncement,
        prefChatMention,
        prefCallMissed,
      } = req.body;

      const profileData = { name, department, bio, avatar };
      const hasProfileUpdates = Object.values(profileData).some((v) => v !== undefined);

      let user;
      if (hasProfileUpdates) {
        user = await updateProfile(userId, profileData);
      } else {
        user = await getUserById(userId);
      }

      const hasPrefs = [
        prefTaskAssigned,
        prefMeetingInvite,
        prefAnnouncement,
        prefChatMention,
        prefCallMissed,
      ].some((v) => v !== undefined);

      if (hasPrefs) {
        user = await updateNotificationPrefs(userId, {
          prefTaskAssigned,
          prefMeetingInvite,
          prefAnnouncement,
          prefChatMention,
          prefCallMissed,
        });
      }

      if (!user) {
        return res.status(404).json({ success: false, error: 'User not found' });
      }

      res.json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// PATCH /api/users/me/status — update presence status
router.patch(
  '/me/status',
  [
    body('status')
      .isIn(['AVAILABLE', 'BUSY', 'MEETING', 'REMOTE', 'OFFLINE'])
      .withMessage('Invalid status value'),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ success: false, error: errors.array() });

    try {
      const user = await updateStatus(req.user.userId, req.body.status);
      res.json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// GET /api/users/:id — single profile
router.get('/:id', async (req, res) => {
  try {
    const user = await getUserById(req.params.id);
    if (!user)
      return res.status(404).json({ success: false, error: 'User not found' });
    res.json({ success: true, data: { user } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
