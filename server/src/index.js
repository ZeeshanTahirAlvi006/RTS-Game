// ============================================================
//  Strategy Combat — Express + Socket.io Server Entry Point
// ============================================================

require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');
const { socketAuthMiddleware } = require('./middleware/auth');
const { registerSocketHandlers } = require('./socket/handlers');

// ── Config ──────────────────────────────────────────────────
const PORT = process.env.PORT || 4000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/strategy-combat';
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// ── Express App ─────────────────────────────────────────────
const app = express();
app.use(cors({ origin: CLIENT_URL, credentials: true }));
app.use(express.json());

// REST routes
app.use('/api/auth', authRoutes);
app.use('/api/game', gameRoutes);

// Health check
app.get('/api/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// ── HTTP + Socket.io Server ─────────────────────────────────
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_URL, methods: ['GET', 'POST'], credentials: true },
});

// Socket.io auth middleware
io.use(socketAuthMiddleware);

// Socket connections
io.on('connection', (socket) => {
  console.log(`⚔️  Player connected: ${socket.user.username} (${socket.id})`);
  registerSocketHandlers(io, socket);

  socket.on('disconnect', () => {
    console.log(`🛡️  Player disconnected: ${socket.user.username}`);
  });
});

// ── Start ───────────────────────────────────────────────────
async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    server.listen(PORT, () => {
      console.log(`🚀 Strategy Combat server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
}

start();
