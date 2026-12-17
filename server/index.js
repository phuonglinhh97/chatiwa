import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import cors from 'cors';

import { socketAuth, AUTH_MODE } from './src/auth.js';
import { joinRooms, registerChatHandlers } from './src/chat.js';
import { authRoutes } from './src/routes/auth.js';
import { userRoutes } from './src/routes/users.js';
import { conversationRoutes } from './src/routes/conversations.js';
import { uploadRoutes } from './src/routes/upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 5000;
const CORS_ORIGINS = process.env.CORS_ORIGINS && process.env.CORS_ORIGINS !== '*'
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim())
  : '*';

const app = express();
app.use(cors({ origin: CORS_ORIGINS }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Phục vụ tệp tĩnh tải lên
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CORS_ORIGINS } });

io.use(socketAuth);
io.use(joinRooms);
registerChatHandlers(io);

// API Endpoints
app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));
app.use('/api/auth', authRoutes());
app.use('/api/users', userRoutes());
app.use('/api/conversations', conversationRoutes(io));
app.use('/api/upload', uploadRoutes());

app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: err.message || 'Lỗi server' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Chat Server đang chạy tại http://localhost:${PORT} (AUTH_MODE=${AUTH_MODE})`);
});
