import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { getUser, toId } from './store.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'chat-super-secret-key-123456789';
export const AUTH_MODE = process.env.AUTH_MODE || 'token';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export async function hashPassword(plainText) {
  return bcrypt.hash(plainText, 10);
}

export async function comparePassword(plainText, hash) {
  return bcrypt.compare(plainText, hash);
}

export async function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded.id;
  } catch (err) {
    throw new AuthError('Token không hợp lệ hoặc đã hết hạn');
  }
}

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function resolveUser({ token, devUserId }) {
  let rawId;
  if (token) {
    rawId = await verifyToken(token);
  } else if (AUTH_MODE === 'dev' && devUserId) {
    rawId = devUserId;
  } else {
    throw new AuthError('Chưa đăng nhập');
  }

  const id = toId(rawId);
  const user = id && (await getUser(id));
  if (!user) throw new AuthError('Tài khoản không tồn tại');
  if (user.isBanned) throw new AuthError('Tài khoản đã bị khoá', 403);
  return user;
}

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    req.user = await resolveUser({ token, devUserId: req.headers['x-user-id'] });
    req.userId = req.user.id;
    next();
  } catch (err) {
    res.status(err.status || 401).json({ error: err.message });
  }
}

export async function socketAuth(socket, next) {
  try {
    const { token, userId } = socket.handshake.auth || {};
    socket.data.user = await resolveUser({ token, devUserId: userId });
    socket.data.userId = socket.data.user.id;
    next();
  } catch (err) {
    next(new Error(err.message));
  }
}
