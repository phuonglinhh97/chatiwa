import { Router } from 'express';
import { prisma } from '../db.js';
import { hashPassword, comparePassword, signToken, requireAuth } from '../auth.js';

export function authRoutes() {
  const router = Router();

  // Đăng ký
  router.post('/register', async (req, res) => {
    try {
      const { email, name, password, avatar } = req.body || {};
      if (!email || !name || !password) {
        return res.status(400).json({ error: 'Vui lòng cung cấp email, họ tên và mật khẩu' });
      }
      if (password.length < 6) {
        return res.status(400).json({ error: 'Mật khẩu phải từ 6 ký tự trở lên' });
      }

      const existing = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
      if (existing) {
        return res.status(409).json({ error: 'Email này đã được sử dụng' });
      }

      const hashedPassword = await hashPassword(password);
      const userAvatar = avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;

      const user = await prisma.user.create({
        data: {
          email: email.toLowerCase().trim(),
          name: name.trim(),
          password: hashedPassword,
          avatar: userAvatar,
        },
        select: { id: true, name: true, email: true, avatar: true, createdAt: true },
      });

      const token = signToken(user);
      res.status(201).json({ token, user });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Lỗi đăng ký tài khoản' });
    }
  });

  // Đăng nhập
  router.post('/login', async (req, res) => {
    try {
      const { email, password } = req.body || {};
      if (!email || !password) {
        return res.status(400).json({ error: 'Vui lòng nhập email và mật khẩu' });
      }

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase().trim() },
      });

      if (!user) {
        return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' });
      }

      if (user.isBanned) {
        return res.status(403).json({ error: 'Tài khoản đã bị khoá' });
      }

      const valid = await comparePassword(password, user.password);
      if (!valid) {
        return res.status(401).json({ error: 'Email hoặc mật khẩu không đúng' });
      }

      const token = signToken(user);
      const userProfile = {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        createdAt: user.createdAt,
      };

      res.json({ token, user: userProfile });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Lỗi server đăng nhập' });
    }
  });

  // Lấy thông tin tài khoản hiện tại
  router.get('/me', requireAuth, async (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
