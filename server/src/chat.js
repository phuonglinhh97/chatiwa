import {
  getConversation,
  isParticipant,
  listConversationIds,
  createMessage,
  validateContent,
  markAsRead,
  touchUser,
} from './store.js';
import { markOnline, markOffline } from './presence.js';
import { conversationRoom, userRoom } from './views.js';

const reply = (ack, payload) => typeof ack === 'function' && ack(payload);

const safe = (handler) => async (payload, ack) => {
  try {
    await handler(payload || {}, ack);
  } catch (err) {
    console.error('Socket error:', err);
    reply(ack, { ok: false, error: 'Lỗi server, vui lòng thử lại' });
  }
};

export async function joinRooms(socket, next) {
  try {
    const userId = socket.data.userId;
    socket.join(userRoom(userId));
    const ids = await listConversationIds(userId);
    socket.join(ids.map(conversationRoom));
    next();
  } catch (err) {
    next(err);
  }
}

const conversationRoomsOf = (socket) => [...socket.rooms].filter((r) => r.startsWith('conversation:'));

export function registerChatHandlers(io) {
  io.on('connection', (socket) => {
    const user = socket.data.user;
    const userId = user.id;

    if (markOnline(userId)) {
      for (const room of conversationRoomsOf(socket)) {
        socket.to(room).emit('presence', { userId, isOnline: true });
      }
    }

    // Gửi tin nhắn (Text, Image, File)
    socket.on('send_message', safe(async (data, ack) => {
      const { conversationId, content, messageType = 'text', fileUrl, fileName, fileSize, clientId } = data;
      const conversation = await getConversation(conversationId);

      if (!isParticipant(conversation, userId)) {
        return reply(ack, { ok: false, error: 'Bạn không thuộc cuộc trò chuyện này' });
      }
      if (conversation.status !== 'active') {
        return reply(ack, { ok: false, error: 'Cuộc trò chuyện đã bị đóng' });
      }

      const error = validateContent(content, messageType);
      if (error) return reply(ack, { ok: false, error });

      const message = await createMessage({
        conversationId: conversation.id,
        senderId: userId,
        content,
        messageType,
        fileUrl,
        fileName,
        fileSize,
      });

      // Phát cho toàn bộ thành viên trong phòng chat
      socket.to(conversationRoom(conversation.id)).emit('receive_message', message);

      // Gửi Notification đến từng user trong cuộc trò chuyện (trừ người gửi)
      for (const m of conversation.members) {
        if (m.userId !== userId) {
          io.to(userRoom(m.userId)).emit('new_notification', {
            id: `notif-${message.id}`,
            conversationId: conversation.id,
            title: conversation.isGroup ? conversation.title : user.name,
            body:
              messageType === 'image'
                ? 'Đã gửi một hình ảnh'
                : messageType === 'file'
                  ? `Đã gửi tệp: ${fileName || 'tài liệu'}`
                  : content,
            avatar: user.avatar,
            senderName: user.name,
            createdAt: message.createdAt,
          });
        }
      }

      reply(ack, { ok: true, message, clientId });
    }));

    // Đánh dấu đã đọc
    socket.on('mark_read', safe(async ({ conversationId }) => {
      const conversation = await getConversation(conversationId);
      if (!isParticipant(conversation, userId)) return;
      const messageIds = await markAsRead(conversation.id, userId);
      if (messageIds.length) {
        io.to(conversationRoom(conversation.id)).emit('messages_read', {
          conversationId: conversation.id,
          readerId: userId,
          messageIds,
        });
      }
    }));

    // Typing indicator
    socket.on('typing', ({ conversationId, isTyping } = {}) => {
      const room = conversationRoom(conversationId);
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('typing', {
        conversationId,
        userId,
        userName: user.name,
        isTyping: !!isTyping,
      });
    });

    // Ngắt kết nối
    socket.on('disconnecting', async () => {
      const rooms = conversationRoomsOf(socket);
      if (!markOffline(userId)) return;
      try {
        const { lastActiveAt } = await touchUser(userId);
        for (const room of rooms) {
          io.to(room).emit('presence', { userId, isOnline: false, lastActiveAt });
        }
      } catch (err) {
        console.error(err);
      }
    });
  });
}
