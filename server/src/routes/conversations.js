import { Router } from 'express';
import { requireAuth } from '../auth.js';
import {
  getConversation,
  getUser,
  isParticipant,
  listMessages,
  createMessage,
  validateContent,
  markAsRead,
  getOrCreateDirectConversation,
  createGroupConversation,
  addGroupMember,
  removeGroupMember,
  toId,
} from '../store.js';
import { conversationViews, conversationView, conversationRoom, userRoom } from '../views.js';

export function conversationRoutes(io) {
  const router = Router();
  router.use(requireAuth);

  async function loadConversation(req, res, next) {
    const conversation = await getConversation(req.params.id);
    if (!conversation) return res.status(404).json({ error: 'Không tìm thấy cuộc trò chuyện' });
    if (!isParticipant(conversation, req.userId)) {
      return res.status(403).json({ error: 'Bạn không thuộc cuộc trò chuyện này' });
    }
    req.conversation = conversation;
    next();
  }

  async function emitRead(conversationId, readerId) {
    const messageIds = await markAsRead(conversationId, readerId);
    if (messageIds.length) {
      io.to(conversationRoom(conversationId)).emit('messages_read', {
        conversationId,
        readerId,
        messageIds,
      });
    }
    return messageIds;
  }

  // Danh sách cuộc trò chuyện của user
  router.get('/', async (req, res) => {
    res.json(await conversationViews(req.userId));
  });

  // Tạo hoặc lấy đoạn chat 1-1
  router.post('/direct', async (req, res) => {
    try {
      const targetUserId = toId(req.body?.targetUserId);
      if (!targetUserId) {
        return res.status(400).json({ error: 'Cần targetUserId hợp lệ' });
      }

      const conversation = await getOrCreateDirectConversation(req.userId, targetUserId);
      for (const uid of [req.userId, targetUserId]) {
        io.in(userRoom(uid)).socketsJoin(conversationRoom(conversation.id));
        io.to(userRoom(uid)).emit('conversation_created', await conversationView(conversation.id, uid));
      }

      res.status(201).json(await conversationView(conversation.id, req.userId));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Tạo Group Chat
  router.post('/group', async (req, res) => {
    try {
      const { title, memberIds, avatar } = req.body || {};
      const conversation = await createGroupConversation(req.userId, {
        title,
        memberIds,
        avatar,
      });

      const convFull = await getConversation(conversation.id);
      for (const m of convFull.members) {
        io.in(userRoom(m.userId)).socketsJoin(conversationRoom(conversation.id));
        io.to(userRoom(m.userId)).emit('conversation_created', await conversationView(conversation.id, m.userId));
      }

      res.status(201).json(await conversationView(conversation.id, req.userId));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Thêm thành viên vào nhóm
  router.post('/:id/members', loadConversation, async (req, res) => {
    try {
      const newUserId = toId(req.body?.userId);
      if (!newUserId) return res.status(400).json({ error: 'Cần userId hợp lệ' });

      await addGroupMember(req.conversation.id, newUserId, req.userId);

      // Tạo tin nhắn hệ thống thông báo có thành viên mới
      const addedUser = await getUser(newUserId);
      const addedMember = addedUser?.name || 'Thành viên mới';
      const sysMessage = await createMessage({
        conversationId: req.conversation.id,
        senderId: req.userId,
        content: `${req.user.name} đã thêm ${addedMember} vào nhóm`,
        messageType: 'system',
      });

      // Cho socket của thành viên mới join room và nhận ngay cuộc trò chuyện
      io.in(userRoom(newUserId)).socketsJoin(conversationRoom(req.conversation.id));
      io.to(userRoom(newUserId)).emit('conversation_created', await conversationView(req.conversation.id, newUserId));
      io.to(userRoom(newUserId)).emit('new_notification', {
        id: `notif-${sysMessage.id}`,
        conversationId: req.conversation.id,
        title: req.conversation.title || 'Nhóm chat',
        body: `${req.user.name} đã thêm bạn vào nhóm`,
        avatar: req.conversation.avatar || req.user.avatar,
        senderName: req.user.name,
        createdAt: sysMessage.createdAt,
      });

      const updated = await conversationView(req.conversation.id, req.userId);
      io.to(conversationRoom(req.conversation.id)).except(userRoom(newUserId)).emit('conversation_updated', updated);
      io.to(conversationRoom(req.conversation.id)).except(userRoom(newUserId)).emit('receive_message', sysMessage);

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Rời nhóm hoặc xoá thành viên
  router.delete('/:id/members/:userId', loadConversation, async (req, res) => {
    try {
      const targetUserId = toId(req.params.userId);
      if (!targetUserId) return res.status(400).json({ error: 'Cần userId hợp lệ' });

      const targetMember = req.conversation.members.find((m) => m.userId === targetUserId);
      const targetName = targetMember?.user?.name || 'Thành viên';

      await removeGroupMember(req.conversation.id, targetUserId, req.userId);

      // Ngắt socket của người bị xoá/rời nhóm khỏi room TRƯỚC khi phát tin nhắn mới
      io.in(userRoom(targetUserId)).socketsLeave(conversationRoom(req.conversation.id));
      io.to(userRoom(targetUserId)).emit('conversation_removed', {
        conversationId: req.conversation.id,
        reason: targetUserId === req.userId ? 'left' : 'removed',
        title: req.conversation.title,
      });

      const sysContent =
        targetUserId === req.userId
          ? `${targetName} đã rời khỏi nhóm`
          : `${req.user.name} đã xóa ${targetName} khỏi nhóm`;

      const sysMessage = await createMessage({
        conversationId: req.conversation.id,
        senderId: req.userId,
        content: sysContent,
        messageType: 'system',
      });

      const updated = await conversationView(req.conversation.id, req.userId);
      io.to(conversationRoom(req.conversation.id)).emit('conversation_updated', updated);
      io.to(conversationRoom(req.conversation.id)).emit('receive_message', sysMessage);

      res.json({ ok: true, updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Lấy tin nhắn trong cuộc trò chuyện
  router.get('/:id/messages', loadConversation, async (req, res) => {
    const limit = Math.min(toId(req.query.limit) || 50, 100);
    res.json(await listMessages(req.conversation.id, { limit, before: req.query.before }));
  });

  // Gửi tin nhắn qua REST
  router.post('/:id/messages', loadConversation, async (req, res) => {
    if (req.conversation.status !== 'active') {
      return res.status(409).json({ error: 'Cuộc trò chuyện đã bị đóng' });
    }

    const { content, messageType, fileUrl, fileName, fileSize } = req.body || {};
    const error = validateContent(content, messageType);
    if (error) return res.status(400).json({ error });

    const message = await createMessage({
      conversationId: req.conversation.id,
      senderId: req.userId,
      content,
      messageType: messageType || 'text',
      fileUrl,
      fileName,
      fileSize,
    });

    io.to(conversationRoom(req.conversation.id)).emit('receive_message', message);
    res.status(201).json(message);
  });

  // Đánh dấu đã xem
  router.post('/:id/read', loadConversation, async (req, res) => {
    const messageIds = await emitRead(req.conversation.id, req.userId);
    res.json({ updated: messageIds.length });
  });

  return router;
}
