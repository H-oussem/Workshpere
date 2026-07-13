const express = require('express');
const { param, query, validationResult } = require('express-validator');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const notificationsInboxService = require('../services/notificationsInbox.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get(
  '/',
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('beforeId').optional().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
      const beforeId = req.query.beforeId ? parseInt(req.query.beforeId, 10) : undefined;
      const [notifications, unreadCount] = await Promise.all([
        notificationsInboxService.listNotifications(req.user.userId, req.user.activeWorkspaceId, {
          limit,
          beforeId,
        }),
        notificationsInboxService.getUnreadCount(req.user.userId, req.user.activeWorkspaceId),
      ]);
      return res.status(200).json({
        success: true,
        data: { notifications, unreadCount },
      });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/read-all',
  async (req, res) => {
    try {
      await notificationsInboxService.markAllNotificationsRead(req.user.userId, req.user.activeWorkspaceId);
      return res.status(200).json({ success: true, data: { unreadCount: 0 } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/:id/read',
  param('id').isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const notification = await notificationsInboxService.markNotificationRead(
        req.user.userId,
        req.user.activeWorkspaceId,
        req.params.id
      );
      const unreadCount = await notificationsInboxService.getUnreadCount(req.user.userId, req.user.activeWorkspaceId);
      return res.status(200).json({
        success: true,
        data: { notification, unreadCount },
      });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
