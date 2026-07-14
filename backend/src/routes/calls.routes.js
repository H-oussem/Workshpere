const express = require('express');
const { query, validationResult } = require('express-validator');
const { verifyToken, requireActiveWorkspace } = require('../middleware/auth.middleware');
const callsService = require('../services/calls.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

router.get('/ice-config', async (req, res) => {
  try {
    const config = callsService.getIceConfig();
    return res.status(200).json({ success: true, data: config });
  } catch (error) {
    return res.status(error.status || 500).json({ success: false, error: error.message });
  }
});

router.get(
  '/recent',
  query('limit').optional().isInt({ min: 1, max: 50 }),
  handleValidation,
  async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 10;
      const calls = await callsService.listRecentCalls(req.user.userId, req.user.activeWorkspaceId, limit);
      return res.status(200).json({ success: true, data: { calls } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
