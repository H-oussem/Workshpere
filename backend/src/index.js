require('dotenv').config();

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET?.trim()) {
  console.error('FATAL: JWT_SECRET is required in production');
  process.exit(1);
}

const path = require('path');
const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const authRouter = require('./routes/auth.routes');
const usersRouter = require('./routes/users.routes');
const channelsRouter = require('./routes/channels.routes');
const messagesRouter = require('./routes/messages.routes');
const projectsRouter = require('./routes/projects.routes');
const tasksRouter = require('./routes/tasks.routes');
const calendarRouter = require('./routes/calendar.routes');
const callsRouter = require('./routes/calls.routes');
const workspaceRouter = require('./routes/workspace.routes');
const workspacesRouter = require('./routes/workspaces.routes');
const invitesRouter = require('./routes/invites.routes');
const adminRouter = require('./routes/admin.routes');
const uploadsRouter = require('./routes/uploads.routes');
const notificationsRouter = require('./routes/notifications.routes');
const aiRouter = require('./routes/ai.routes');
const { initSocket } = require('./socket');

const app = express();
const PORT = process.env.PORT || 3001;

app.set('trust proxy', 1);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      const allowed =
        process.env.FRONTEND_URL ||
        process.env.CLIENT_URL ||
        'http://localhost:5173';
      const isLocalDev = /^http:\/\/localhost:\d+$/.test(origin);

      if (origin === allowed || (process.env.NODE_ENV !== 'production' && isLocalDev)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/health', (req, res) => {
  res.json({ success: true, message: 'WorkSphere API running' });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/channels', channelsRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/projects', projectsRouter);
// tasksRouter uses mergeParams: true so :projectId flows into projectMember middleware
app.use('/api/projects/:projectId/tasks', tasksRouter);
app.use('/api/calendar', calendarRouter);
app.use('/api/calls', callsRouter);
app.use('/api/workspace', workspaceRouter);
app.use('/api/workspaces', workspacesRouter);
app.use('/api/invites', invitesRouter);
app.use('/api/admin', adminRouter);
app.use('/api/uploads', uploadsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/ai', aiRouter);

const server = http.createServer(app);
const io = initSocket(server);
app.set('io', io);

const { verifyCloudinaryCredentials } = require('./config/cloudinary');

// No boot-time global announcement-channel bootstrap anymore — each
// workspace gets its own announcement channel created at workspace-creation
// time (channels.service.js's createWorkspaceAnnouncementChannel, called
// from auth.service.js's registerUser/createAdditionalWorkspace).

verifyCloudinaryCredentials();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`WorkSphere API running on port ${PORT}`);
});
