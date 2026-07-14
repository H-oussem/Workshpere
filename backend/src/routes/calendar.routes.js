const express = require('express');
const { body, param, query, validationResult } = require('express-validator');
const { verifyToken, requireRole, requireActiveWorkspace } = require('../middleware/auth.middleware');
const calendarService = require('../services/calendar.service');

const router = express.Router();

router.use(verifyToken, requireActiveWorkspace);

function handleValidation(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, error: errors.array()[0].msg });
  }
  next();
}

const MAX_EXPORT_RANGE_MS = 180 * 24 * 60 * 60 * 1000;

router.get(
  '/export.ics',
  query('start').isISO8601().withMessage('start is required'),
  query('end').isISO8601().withMessage('end is required'),
  query('start').custom((start, { req }) => {
    const startDate = new Date(start);
    const endDate = new Date(req.query.end);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new Error('Invalid start or end date');
    }
    if (endDate <= startDate) {
      throw new Error('end must be after start');
    }
    if (endDate.getTime() - startDate.getTime() > MAX_EXPORT_RANGE_MS) {
      throw new Error('Export range cannot exceed 180 days');
    }
    return true;
  }),
  handleValidation,
  async (req, res) => {
    try {
      const ics = await calendarService.exportEventsToIcs(
        req.user.userId,
        req.user.role,
        req.query.start,
        req.query.end,
        req.user.activeWorkspaceId
      );
      const exportDate = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="centraspace-calendar-${exportDate}.ics"`
      );
      return res.status(200).send(ics);
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/events',
  query('start').isISO8601().withMessage('start is required'),
  query('end').isISO8601().withMessage('end is required'),
  query('matchStart').optional().isBoolean().toBoolean(),
  handleValidation,
  async (req, res) => {
    try {
      const events = await calendarService.listEventsInRange(
        req.user.userId,
        req.user.role,
        req.query.start,
        req.query.end,
        req.user.activeWorkspaceId,
        { matchStart: req.query.matchStart === true }
      );
      return res.status(200).json({ success: true, data: { events } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.get(
  '/events/:eventId',
  param('eventId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const eventId = parseInt(req.params.eventId, 10);
      const event = await calendarService.getEventById(
        eventId,
        req.user.userId,
        req.user.role,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data: { event } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.post(
  '/events',
  requireRole('ADMIN', 'MANAGER'),
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 200 }),
  body('type').isIn(['MEETING', 'COMPANY_EVENT']).withMessage('type must be MEETING or COMPANY_EVENT'),
  body('startTime').isISO8601().withMessage('startTime is required'),
  body('endTime').optional({ nullable: true }).isISO8601(),
  body('participantIds').optional().isArray().withMessage('participantIds must be an array'),
  body('participantIds.*').optional().isInt({ min: 1 }).withMessage('participantIds must be positive integers'),
  body('type').custom((type, { req }) => {
    if (type === 'MEETING') {
      const ids = req.body.participantIds;
      if (!Array.isArray(ids) || ids.length < 1) {
        throw new Error('MEETING events require at least one participant');
      }
    }
    return true;
  }),
  handleValidation,
  async (req, res) => {
    try {
      const io = req.app.get('io');
      const event = await calendarService.createEvent(
        req.user.userId,
        req.user.role,
        req.body,
        io,
        req.user.activeWorkspaceId
      );
      return res.status(201).json({ success: true, data: { event } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.patch(
  '/events/:eventId',
  param('eventId').toInt().isInt({ min: 1 }),
  body('title').optional().trim().notEmpty().isLength({ max: 200 }),
  body('startTime').optional().isISO8601(),
  body('endTime').optional({ nullable: true }).isISO8601(),
  body('participantIds').optional().isArray().withMessage('participantIds must be an array'),
  body('participantIds.*').optional().isInt({ min: 1 }).withMessage('participantIds must be positive integers'),
  handleValidation,
  async (req, res) => {
    try {
      const eventId = parseInt(req.params.eventId, 10);
      const io = req.app.get('io');
      const patch = {
        title: req.body.title,
        startTime: req.body.startTime,
        endTime: req.body.endTime,
      };
      if ('participantIds' in req.body) {
        patch.participantIds = req.body.participantIds;
      }
      const event = await calendarService.updateEvent(
        eventId,
        req.user.userId,
        req.user.role,
        patch,
        io,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data: { event } });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

router.delete(
  '/events/:eventId',
  param('eventId').toInt().isInt({ min: 1 }),
  handleValidation,
  async (req, res) => {
    try {
      const eventId = parseInt(req.params.eventId, 10);
      const result = await calendarService.deleteEvent(
        eventId,
        req.user.userId,
        req.user.role,
        req.user.activeWorkspaceId
      );
      return res.status(200).json({ success: true, data: result });
    } catch (error) {
      return res.status(error.status || 500).json({ success: false, error: error.message });
    }
  }
);

module.exports = router;
