import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const avatar = (id) => `https://api.dicebear.com/7.x/avataaars/svg?seed=${id}`;

async function main() {
  const passwordHash = await bcrypt.hash('123456', 10);

  const usersData = [
    { email: 'an@chat.test', name: 'Nguyễn Văn An', password: passwordHash, avatar: avatar('an') },
    { email: 'tuan@chat.test', name: 'Hoàng Tuấn', password: passwordHash, avatar: avatar('tuan') },
    { email: 'linh@chat.test', name: 'Mai Linh', password: passwordHash, avatar: avatar('linh') },
    { email: 'duc@chat.test', name: 'Minh Đức', password: passwordHash, avatar: avatar('duc') },
  ];

  const users = [];
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { password: u.password, name: u.name, avatar: u.avatar },
      create: u,
    });
    users.push(user);
  }

  const [an, tuan, linh, duc] = users;

  // Xoá tin nhắn và cuộc trò chuyện cũ để nạp lại dữ liệu test mới
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();

  // 1. Direct conversation 
  const directConv = await prisma.conversation.create({
    data: {
      isGroup: false,
      createdById: an.id,
      members: {
        create: [
          { userId: an.id, role: 'member' },
          { userId: tuan.id, role: 'member' },
        ],
      },
    },
  });

  await prisma.message.createMany({
    data: [
      { conversationId: directConv.id, senderId: tuan.id, content: 'Hi AN test', isRead: true },
      { conversationId: directConv.id, senderId: an.id, content: 'Yo 123', isRead: true },
      { conversationId: directConv.id, senderId: tuan.id, content: 'Yo yo', isRead: false },
    ],
  });

  // 2. Group conversation
  const groupConv = await prisma.conversation.create({
    data: {
      title: 'Group chat',
      isGroup: true,
      createdById: an.id,
      avatar: 'https://api.dicebear.com/7.x/identicon/svg?seed=group1',
      members: {
        create: [
          { userId: an.id, role: 'admin' },
          { userId: tuan.id, role: 'member' },
          { userId: linh.id, role: 'member' },
          { userId: duc.id, role: 'member' },
        ],
      },
    },
  });

  await prisma.message.createMany({
    data: [
      { conversationId: groupConv.id, senderId: an.id, content: 'He sờ lô lô he sờ li li', isRead: true },
      { conversationId: groupConv.id, senderId: linh.id, content: 'Test 12345', isRead: true },
      { conversationId: groupConv.id, senderId: duc.id, content: 'Test 5678', isRead: false },
    ],
  });

  console.log('✅ Seed thành công!');
  console.log('Tài khoản mẫu (Mật khẩu: 123456):');
  users.forEach((u) => console.log(` - Email: ${u.email} | Tên: ${u.name}`));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
