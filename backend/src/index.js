require('dotenv').config();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ success: true, message: 'WorkSphere API running' });
});

app.listen(PORT, () => {
  console.log(`WorkSphere API running on port ${PORT}`);
});
