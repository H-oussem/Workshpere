const express = require('express');
const { param, body, validationResult } = require('express-validator');
const rateLimit = require('express-rate-limit');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const { requireProjectMember } = require('../middleware/projectMember.middleware');
const aiService = require('../services/ai.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

// Free-tier safety margin — keyed per user rather than per IP since these routes
// are always authenticated by the time this runs.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `ai:${req.user.userId}`,
  message: { success: false, error: 'Too many AI requests. Please try again later.' },
});

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.post(
  '/channels/:channelId/summarize',
  aiLimiter,
  param('channelId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const data = await aiService.summarizeChannel(
        parseInt(req.params.channelId, 10),
        req.user.userId,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/search/parse-query',
  aiLimiter,
  body('q')
    .trim()
    .notEmpty()
    .withMessage('Search query is required')
    .isLength({ min: 1, max: 200 })
    .withMessage('Search query must be 1–200 characters'),
  handleValidation,
  async (req, res) => {
    try {
      const data = await aiService.parseSearchQuery(req.body.q);
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/channels/:channelId/suggest-replies',
  aiLimiter,
  param('channelId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const data = await aiService.suggestReplies(
        parseInt(req.params.channelId, 10),
        req.user.userId,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/messages/:messageId/extract-task',
  aiLimiter,
  param('messageId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const data = await aiService.extractTaskFromMessage(
        parseInt(req.params.messageId, 10),
        req.user.userId,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post('/catch-up', aiLimiter, async (req, res) => {
  try {
    const data = await aiService.generateCatchUpDigest(
      req.user.userId,
      req.user.activeWorkspaceId
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.post(
  '/projects/:projectId/check-duplicate-task',
  aiLimiter,
  param('projectId').toInt().isInt({ min: 1 }),
  body('title').trim().notEmpty().withMessage('Task title is required').isLength({ max: 200 }),
  handleValidation,
  requireProjectMember,
  async (req, res) => {
    try {
      const data = await aiService.checkDuplicateTask(
        parseInt(req.params.projectId, 10),
        req.body.title
      );
      return res.status(200).json({ success: true, data });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
