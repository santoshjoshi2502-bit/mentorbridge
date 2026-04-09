// server.js - MentorBridge Production Server
// Full security, Socket.io real-time chat, rate limiting, compression

require('dotenv').config();

// FIX: Fail fast if JWT_SECRET is not set — prevents silent use of weak fallback in production
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'CHANGE_THIS_TO_RANDOM_64_CHAR_STRING') {
  if (process.env.NODE_ENV === 'production') {
    console.error('FATAL: JWT_SECRET environment variable must be set in production.');
    process.exit(1);
  } else {
    console.warn('WARNING: JWT_SECRET not set. Using insecure default — set it before deploying!');
  }
}

const express = require('express');
const cors = require('cors');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';

// ── Allowed origins ───────────────────────────────────────────────────────
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5000',
  process.env.CLIENT_URL,
  process.env.PRODUCTION_URL
].filter(Boolean);

// ── Socket.io (Real-time chat) ────────────────────────────────────────────
const io = new Server(server, {
  cors: { origin: allowedOrigins, methods: ['GET', 'POST'], credentials: true },
  pingTimeout: 60000
});

// Socket.io auth middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error('Authentication required'));
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'mentorbridge_secret');
    socket.user = decoded;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

// Online users map
const onlineUsers = new Map();

io.on('connection', (socket) => {
  const userId = socket.user.id;
  onlineUsers.set(userId, socket.id);
  socket.join(`user:${userId}`);
  console.log(`✅ Socket connected: User ${userId} (${socket.user.name})`);

  // Send a message in real-time
  socket.on('send_message', async (data) => {
    const { receiver_id, content } = data;
    if (!content || !content.trim() || !receiver_id) return;

    try {
      const db = require('./db/connection');
      const [result] = await db.query(
        'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?,?,?)',
        [userId, receiver_id, content.trim().slice(0, 2000)]
      );

      const messageData = {
        id: result.insertId,
        sender_id: userId,
        receiver_id,
        content: content.trim(),
        sender_name: socket.user.name,
        created_at: new Date().toISOString(),
        is_read: false
      };

      // Send to receiver if online
      socket.to(`user:${receiver_id}`).emit('new_message', messageData);
      // Confirm to sender
      socket.emit('message_sent', messageData);
    } catch (err) {
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Typing indicator
  socket.on('typing', ({ receiver_id, isTyping }) => {
    socket.to(`user:${receiver_id}`).emit('user_typing', {
      sender_id: userId,
      sender_name: socket.user.name,
      isTyping
    });
  });

  // Mark messages as read
  socket.on('mark_read', async ({ sender_id }) => {
    try {
      const db = require('./db/connection');
      await db.query(
        'UPDATE messages SET is_read=1 WHERE sender_id=? AND receiver_id=?',
        [sender_id, userId]
      );
      socket.to(`user:${sender_id}`).emit('messages_read', { reader_id: userId });
    } catch {}
  });

  socket.on('disconnect', () => {
    onlineUsers.delete(userId);
    console.log(`❌ Socket disconnected: User ${userId}`);
  });
});

// Make io available in routes
app.set('io', io);
app.set('onlineUsers', onlineUsers);

// ── Security Middleware ───────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Disabled to allow inline scripts in frontend
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) callback(null, true);
    else callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// ── Performance Middleware ────────────────────────────────────────────────
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging (only in development)
if (NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// ── Rate Limiting ─────────────────────────────────────────────────────────
// General API limit
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  message: { error: 'Too many requests. Please try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false
});

// Strict limit for auth routes (prevent brute force)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // Only 20 login attempts per 15 min per IP
  message: { error: 'Too many login attempts. Please wait 15 minutes before trying again.' },
  skipSuccessfulRequests: true
});

// Adzuna API limit (expensive external call)
const adzunaLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: { error: 'Too many search requests. Please wait a moment.' }
});

app.use('/api/', generalLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/adzuna', adzunaLimiter);

// ── Static Files ──────────────────────────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  maxAge: '7d',
  setHeaders: (res) => {
    // Security: prevent HTML execution from uploads
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'attachment');
  }
}));

app.use(express.static(path.join(__dirname, '../frontend'), { maxAge: '1d' }));

// ── API Routes ────────────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/students', require('./routes/students'));
app.use('/api/mentors', require('./routes/mentors'));
app.use('/api/internships', require('./routes/internships'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/adzuna', require('./routes/adzuna'));
app.use('/api/chatbot', require('./routes/chatbot'));

// ── Applications Route ───────────────────────────────────────────────────
app.use('/api/applications', require('./routes/applications'));

// ── Health Check ──────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    project: 'MentorBridge',
    version: '2.0.0',
    environment: NODE_ENV,
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()) + 's',
    online_users: onlineUsers.size
  });
});

// ── SPA Fallback ──────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ── Global Error Handler ──────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('❌ Error:', err.message);
  if (NODE_ENV === 'development') {
    res.status(err.status || 500).json({ error: err.message, stack: err.stack });
  } else {
    res.status(err.status || 500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ── Start Server ──────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`\n🚀 MentorBridge v2.0 running on http://localhost:${PORT}`);
  console.log(`🌍 Environment: ${NODE_ENV}`);
  console.log(`📊 API: http://localhost:${PORT}/api`);
  console.log(`💬 Socket.io: Real-time chat enabled`);
  console.log(`🔒 Security: Helmet + Rate Limiting + CORS active\n`);
});

// ── Graceful Shutdown ─────────────────────────────────────────────────────
process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    console.log('Server closed.');
    process.exit(0);
  });
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

module.exports = { app, io };
