const express = require('express');
const { body, query, validationResult } = require('express-validator');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const {
  listUsers,
  getUserById,
  updateProfile,
  updateNotificationPrefs,
} = require('../services/users.service');
const { changePassword } = require('../services/auth.service');
const presenceService = require('../services/presence.service');
const { isAllowedFileUrl, canUpload } = require('../config/cloudinary');
const { uploadAvatar, handleMulterError } = require('../middleware/upload.middleware');
const { uploadAvatarFromPath } = require('../services/upload.service');

const router = express.Router();

// All routes require authentication
router.use(verifyToken, requireActiveWorkspace);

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
      const users = await listUsers(req.user.activeWorkspaceId, req.query);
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
    body('avatar')
      .optional({ checkFalsy: true })
      .isURL()
      .custom((url) => {
        if (!isAllowedFileUrl(url)) {
          throw new Error('Avatar must be from an allowed upload source');
        }
        return true;
      }),
    body('prefTaskAssigned').optional().isBoolean(),
    body('prefMeetingInvite').optional().isBoolean(),
    body('prefAnnouncement').optional().isBoolean(),
    body('prefChatMention').optional().isBoolean(),
    body('prefCallMissed').optional().isBoolean(),
    body('prefDirectMessage').optional().isBoolean(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ success: false, error: errors.array() });

    try {
      const userId = req.user.userId;
      const workspaceId = req.user.activeWorkspaceId;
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
        prefDirectMessage,
      } = req.body;

      const profileData = { name, department, bio, avatar };
      const hasProfileUpdates = Object.values(profileData).some((v) => v !== undefined);

      let user;
      if (hasProfileUpdates) {
        user = await updateProfile(userId, workspaceId, profileData);
      } else {
        user = await getUserById(userId, workspaceId);
      }

      const hasPrefs = [
        prefTaskAssigned,
        prefMeetingInvite,
        prefAnnouncement,
        prefChatMention,
        prefCallMissed,
        prefDirectMessage,
      ].some((v) => v !== undefined);

      if (hasPrefs) {
        user = await updateNotificationPrefs(userId, workspaceId, {
          prefTaskAssigned,
          prefMeetingInvite,
          prefAnnouncement,
          prefChatMention,
          prefCallMissed,
          prefDirectMessage,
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

// POST /api/users/me/avatar — upload profile photo
router.post(
  '/me/avatar',
  (req, res, next) => {
    if (!canUpload()) {
      return res.status(503).json({ success: false, error: 'File uploads are not configured' });
    }
    return next();
  },
  uploadAvatar.single('file'),
  handleMulterError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: 'No file provided' });
      }

      const userId = req.user.userId;
      const uploaded = await uploadAvatarFromPath(req.file.path, userId, req.file);
      const user = await updateProfile(userId, req.user.activeWorkspaceId, { avatar: uploaded.fileUrl });
      return res.status(200).json({ success: true, data: { user } });
    } catch (err) {
      return res.status(err.status || 500).json({ success: false, error: err.message });
    }
  }
);

// PATCH /api/users/me/password — change own password
router.patch(
  '/me/password',
  [
    body('currentPassword').isString().notEmpty(),
    body('newPassword').isString().isLength({ min: 8 }),
    body('confirmPassword').isString().notEmpty(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ success: false, error: errors.array()[0].msg });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ success: false, error: 'Passwords do not match' });
    }

    try {
      await changePassword(req.user.userId, currentPassword, newPassword);
      return res.status(200).json({ success: true, data: {} });
    } catch (err) {
      return res.status(err.status || 500).json({ success: false, error: err.message });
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
      const io = req.app.get('io');
      const user = await presenceService.setUserStatus(
        io,
        req.user.userId,
        req.body.status,
        { workspaceId: req.user.activeWorkspaceId }
      );
      res.json({ success: true, data: { user } });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
);

// GET /api/users/:id — single profile
router.get('/:id', async (req, res) => {
  try {
    const user = await getUserById(req.params.id, req.user.activeWorkspaceId);
    if (!user)
      return res.status(404).json({ success: false, error: 'User not found' });
    res.json({ success: true, data: { user } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
