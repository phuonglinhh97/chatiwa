import { prisma } from './db.js';
import { userSummary } from './store.js';
import { isOnline } from './presence.js';

export const conversationRoom = (id) => `conversation:${id}`;
export const userRoom = (id) => `user:${id}`;

export async function conversationViews(userId, onlyId) {
  const conversations = await prisma.conversation.findMany({
    where: {
      members: { some: { userId } },
      ...(onlyId && { id: onlyId }),
    },
    orderBy: { updatedAt: 'desc' },
    include: {
      members: {
        include: { user: userSummary },
      },
      messages: {
        orderBy: { id: 'desc' },
        take: 1,
        include: { sender: userSummary },
      },
      _count: {
        select: {
          messages: {
            where: { isRead: false, senderId: { not: userId } },
          },
        },
      },
    },
  });

  return conversations.map((c) => {
    const lastMsg = c.messages[0];
    const isGroup = c.isGroup;

    let partner = null;
    let title = c.title;
    let avatar = c.avatar;

    if (!isGroup) {
      const otherMember = c.members.find((m) => m.userId !== userId);
      partner = otherMember ? otherMember.user : { id: 0, name: 'Người dùng', avatar: null };
      title = partner.name;
      avatar = partner.avatar;
    }

    const members = c.members.map((m) => ({
      ...m.user,
      role: m.role,
      isOnline: isOnline(m.user.id),
    }));

    return {
      id: c.id,
      isGroup,
      title,
      avatar,
      status: c.status,
      partner: partner ? { ...partner, isOnline: isOnline(partner.id) } : null,
      members,
      lastMessage: lastMsg
        ? {
            content: lastMsg.content,
            messageType: lastMsg.messageType,
            fileName: lastMsg.fileName,
            senderId: lastMsg.senderId,
            senderName: lastMsg.sender?.name,
            createdAt: lastMsg.createdAt,
          }
        : null,
      unreadCount: c._count.messages,
      updatedAt: c.updatedAt,
    };
  });
}

export async function conversationView(conversationId, userId) {
  const [view] = await conversationViews(userId, conversationId);
  return view;
}
