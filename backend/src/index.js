require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);

      const allowed = process.env.CLIENT_URL || 'http://localhost:5173';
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

const authRouter = require('./routes/auth.routes');
const usersRouter = require('./routes/users.routes');

app.get('/health', (req, res) => {
  res.json({ success: true, message: 'WorkSphere API running' });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);

app.listen(PORT, () => {
  console.log(`WorkSphere API running on port ${PORT}`);
});
