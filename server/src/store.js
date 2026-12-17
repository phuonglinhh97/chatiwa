import { prisma } from './db.js';

export const MAX_CONTENT_LENGTH = 2000;

export const userSummary = {
  select: { id: true, name: true, email: true, avatar: true, lastActiveAt: true },
};

export const toId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// ---------- User ----------

export function getUser(userId) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, avatar: true, isBanned: true, lastActiveAt: true, createdAt: true },
  });
}

export function touchUser(userId) {
  return prisma.user.update({
    where: { id: userId },
    data: { lastActiveAt: new Date() },
  });
}

export function searchUsers(keyword, excludeUserId) {
  return prisma.user.findMany({
    where: {
      id: { not: excludeUserId },
      isBanned: false,
      OR: [
        { name: { contains: keyword } },
        { email: { contains: keyword } },
      ],
    },
    select: userSummary.select,
    take: 20,
  });
}

// ---------- Conversation ----------

export function getConversation(conversationId) {
  const id = toId(conversationId);
  return id
    ? prisma.conversation.findUnique({
        where: { id },
        include: {
          members: {
            include: { user: userSummary },
          },
        },
      })
    : null;
}

export const isParticipant = (conversation, userId) =>
  !!conversation && conversation.members?.some((m) => m.userId === userId);

export async function listConversationIds(userId) {
  const rows = await prisma.conversationMember.findMany({
    where: { userId },
    select: { conversationId: true },
  });
  return rows.map((r) => r.conversationId);
}

// Tìm hoặc tạo Direct Chat 1-1
export async function getOrCreateDirectConversation(userAId, userBId) {
  if (userAId === userBId) throw new Error('Không thể chat với chính mình');

  // Tìm cuộc trò chuyện không phải group chứa cả 2 người
  const existing = await prisma.conversation.findFirst({
    where: {
      isGroup: false,
      AND: [
        { members: { some: { userId: userAId } } },
        { members: { some: { userId: userBId } } },
      ],
    },
  });

  if (existing) return existing;

  return prisma.conversation.create({
    data: {
      isGroup: false,
      createdById: userAId,
      members: {
        create: [
          { userId: userAId, role: 'member' },
          { userId: userBId, role: 'member' },
        ],
      },
    },
  });
}

// Tạo Group Chat
export async function createGroupConversation(creatorId, { title, memberIds = [], avatar }) {
  const uniqueMemberIds = Array.from(new Set([creatorId, ...memberIds.map(toId).filter(Boolean)]));
  if (uniqueMemberIds.length < 2) {
    throw new Error('Nhóm cần ít nhất 2 thành viên');
  }

  return prisma.conversation.create({
    data: {
      isGroup: true,
      title: title?.trim() || 'Nhóm trò chuyện mới',
      avatar: avatar || `https://api.dicebear.com/7.x/identicon/svg?seed=${Date.now()}`,
      createdById: creatorId,
      members: {
        create: uniqueMemberIds.map((uid) => ({
          userId: uid,
          role: uid === creatorId ? 'admin' : 'member',
        })),
      },
    },
  });
}

export async function addGroupMember(conversationId, userId, adderId) {
  const conversation = await getConversation(conversationId);
  if (!conversation || !conversation.isGroup) throw new Error('Cuộc trò chuyện nhóm không tồn tại');
  if (!isParticipant(conversation, adderId)) throw new Error('Bạn không ở trong nhóm này');
  if (isParticipant(conversation, userId)) throw new Error('Người dùng đã ở trong nhóm này');

  const targetUser = await getUser(userId);
  if (!targetUser || targetUser.isBanned) throw new Error('Người dùng không tồn tại');

  return prisma.conversationMember.create({
    data: { conversationId, userId, role: 'member' },
  });
}

export async function removeGroupMember(conversationId, targetUserId, requesterId) {
  const conversation = await getConversation(conversationId);
  if (!conversation || !conversation.isGroup) throw new Error('Cuộc trò chuyện nhóm không tồn tại');
  if (!isParticipant(conversation, requesterId)) throw new Error('Bạn không ở trong nhóm này');
  if (!isParticipant(conversation, targetUserId)) throw new Error('Người dùng không thuộc nhóm này');

  // Cho phép tự rời nhóm hoặc admin đuổi
  const requesterMember = conversation.members.find((m) => m.userId === requesterId);
  if (requesterId !== targetUserId && requesterMember?.role !== 'admin') {
    throw new Error('Chỉ trưởng nhóm mới có quyền xoá thành viên');
  }

  const result = await prisma.conversationMember.deleteMany({
    where: { conversationId, userId: targetUserId },
  });

  // Nếu trưởng nhóm rời nhóm và vẫn còn thành viên khác -> tự động chuyển quyền trưởng nhóm cho thành viên kế tiếp
  const targetMember = conversation.members.find((m) => m.userId === targetUserId);
  if (targetMember?.role === 'admin') {
    const remainingAdmins = conversation.members.filter(
      (m) => m.userId !== targetUserId && m.role === 'admin'
    );
    if (remainingAdmins.length === 0) {
      const nextMember = await prisma.conversationMember.findFirst({
        where: { conversationId },
        orderBy: { joinedAt: 'asc' },
      });
      if (nextMember) {
        await prisma.conversationMember.update({
          where: { id: nextMember.id },
          data: { role: 'admin' },
        });
      }
    }
  }

  return result;
}

// ---------- Message ----------

export function validateContent(content, messageType = 'text') {
  if (messageType !== 'text') return null; // File / image có thể không có text kèm theo
  if (typeof content !== 'string' || !content.trim()) return 'Tin nhắn không được để trống';
  if (content.trim().length > MAX_CONTENT_LENGTH) return `Tin nhắn tối đa ${MAX_CONTENT_LENGTH} ký tự`;
  return null;
}

export async function createMessage({
  conversationId,
  senderId,
  content = '',
  messageType = 'text',
  fileUrl = null,
  fileName = null,
  fileSize = null,
}) {
  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        senderId,
        content: content ? content.trim() : (fileName || 'Đã gửi một tệp'),
        messageType,
        fileUrl,
        fileName,
        fileSize,
      },
      include: {
        sender: userSummary,
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);
  return message;
}

export async function listMessages(conversationId, { limit = 50, before } = {}) {
  const beforeId = toId(before);
  const rows = await prisma.message.findMany({
    where: { conversationId, ...(beforeId && { id: { lt: beforeId } }) },
    orderBy: { id: 'desc' },
    take: limit,
    include: {
      sender: userSummary,
    },
  });
  return rows.reverse();
}

export async function markAsRead(conversationId, readerId) {
  const unread = await prisma.message.findMany({
    where: { conversationId, isRead: false, senderId: { not: readerId } },
    select: { id: true },
  });
  const ids = unread.map((m) => m.id);
  if (ids.length) {
    await prisma.message.updateMany({
      where: { id: { in: ids } },
      data: { isRead: true },
    });
  }
  return ids;
}
