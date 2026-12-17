import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { searchUsers } from '../store.js';

export function userRoutes() {
  const router = Router();
  router.use(requireAuth);

  // Tìm kiếm hoặc lấy danh sách người dùng để bắt đầu chat
  router.get('/', async (req, res) => {
    const q = req.query.q || '';
    const users = await searchUsers(q, req.userId);
    res.json(users);
  });

  return router;
}
