import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { API_URL, apiFetch } from '../../lib/chatApi';

const SEND_TIMEOUT_MS = 10000;
const TYPING_IDLE_MS = 2000;

const makeClientId = () => `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const sortByUpdated = (list) =>
  [...list].sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));

const withLastMessage = (conversation, message) => ({
  ...conversation,
  lastMessage: {
    content: message.content,
    messageType: message.messageType,
    fileName: message.fileName,
    senderId: message.senderId,
    createdAt: message.createdAt,
  },
  updatedAt: message.createdAt,
});

function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch (e) {
    // Silent fail if audio blocked
  }
}

export default function useChat(auth) {
  const [conversations, setConversations] = useState([]);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [selectedId, setSelectedId] = useState(null);
  const [typingByConv, setTypingByConv] = useState({});
  const [status, setStatus] = useState('connecting'); // connecting | connected | error
  const [error, setError] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);

  const socketRef = useRef(null);
  const selectedIdRef = useRef(null);
  const typingTimerRef = useRef(null);
  const toastTimersRef = useRef(new Map());
  const isTypingRef = useRef(false);
  const authRef = useRef(auth);
  authRef.current = auth;

  const authKey = auth?.token || auth?.userId;

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  const updateMessages = useCallback((conversationId, update) => {
    setMessagesByConv((prev) => ({ ...prev, [conversationId]: update(prev[conversationId] || []) }));
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      setConversations(sortByUpdated(await apiFetch('/api/conversations', { auth: authRef.current })));
      setError(null);
    } catch (err) {
      setError(`Không tải được danh sách chat: ${err.message}`);
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadMessages = useCallback(async (conversationId) => {
    try {
      const list = await apiFetch(`/api/conversations/${conversationId}/messages`, {
        auth: authRef.current,
      });
      updateMessages(conversationId, (prev) => [...list, ...prev.filter((m) => m.status)]);
    } catch (err) {
      setError(`Không tải được tin nhắn: ${err.message}`);
    }
  }, [updateMessages]);

  const markRead = useCallback((conversationId) => {
    setConversations((prev) => prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    socketRef.current?.emit('mark_read', { conversationId });
  }, []);

  const dismissToast = useCallback((toastId) => {
    const timer = toastTimersRef.current.get(toastId);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(toastId);
    }
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const pushToast = useCallback((notif) => {
    setToasts((prev) => [notif, ...prev.filter((t) => t.id !== notif.id)].slice(0, 3));
    const existing = toastTimersRef.current.get(notif.id);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      toastTimersRef.current.delete(notif.id);
      setToasts((prev) => prev.filter((t) => t.id !== notif.id));
    }, 5000);
    toastTimersRef.current.set(notif.id, timer);
  }, []);

  // Thiết lập Socket kết nối
  useEffect(() => {
    if (!authKey) return undefined;

    setLoadingList(true);
    const socket = io(API_URL, { auth: authRef.current });
    socketRef.current = socket;

    socket.on('connect', () => {
      setStatus('connected');
      loadConversations();
      const current = selectedIdRef.current;
      if (current) {
        loadMessages(current);
        socket.emit('mark_read', { conversationId: current });
      }
    });

    socket.on('connect_error', (err) => {
      setStatus('error');
      setLoadingList(false);
      setError(`Không kết nối được server chat (${err.message})`);
    });

    socket.on('disconnect', () => setStatus('connecting'));

    // Nhận tin nhắn mới
    socket.on('receive_message', (message) => {
      const cid = message.conversationId;
      const isOpen = selectedIdRef.current === cid;
      const myId = authRef.current?.userId;
      const fromMe = message.senderId === myId;

      setMessagesByConv((prev) => {
        if (!prev[cid] || prev[cid].some((m) => m.id === message.id)) return prev;
        return { ...prev, [cid]: [...prev[cid], message] };
      });

      setConversations((prev) => {
        if (!prev.some((c) => c.id === cid)) {
          loadConversations();
          return prev;
        }
        return sortByUpdated(
          prev.map((c) =>
            c.id === cid
              ? { ...withLastMessage(c, message), unreadCount: isOpen || fromMe ? c.unreadCount : c.unreadCount + 1 }
              : c
          )
        );
      });

      setTypingByConv((prev) => ({ ...prev, [cid]: false }));
      if (isOpen && document.visibilityState === 'visible') {
        socket.emit('mark_read', { conversationId: cid });
      }
    });

    // Thông báo Notification hệ thống / popup
    socket.on('new_notification', (notif) => {
      const isOpen = selectedIdRef.current === notif.conversationId && document.visibilityState === 'visible';
      if (!isOpen) {
        playNotificationSound();
        setNotifications((prev) => [notif, ...prev.slice(0, 19)]);
        pushToast(notif);

        // Desktop Notification nếu có quyền
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          new Notification(notif.title, {
            body: notif.body,
            icon: notif.avatar || '/vite.svg',
          });
        }
      }
    });

    // Cập nhật trạng thái đã xem
    socket.on('messages_read', ({ conversationId, messageIds }) => {
      const ids = new Set(messageIds);
      setMessagesByConv((prev) => {
        if (!prev[conversationId]) return prev;
        return {
          ...prev,
          [conversationId]: prev[conversationId].map((m) => (ids.has(m.id) ? { ...m, isRead: true } : m)),
        };
      });
    });

    // Cập nhật online / offline
    socket.on('presence', ({ userId, isOnline, lastActiveAt }) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (!c.isGroup && c.partner?.id === userId) {
            return {
              ...c,
              partner: { ...c.partner, isOnline, lastActiveAt: lastActiveAt || c.partner.lastActiveAt },
            };
          }
          if (c.isGroup && c.members) {
            return {
              ...c,
              members: c.members.map((m) => (m.id === userId ? { ...m, isOnline } : m)),
            };
          }
          return c;
        })
      );
    });

    // Đang soạn tin
    socket.on('typing', ({ conversationId, userName, isTyping }) => {
      setTypingByConv((prev) => ({
        ...prev,
        [conversationId]: isTyping ? userName : false,
      }));
    });

    // Cuộc trò chuyện mới được tạo
    socket.on('conversation_created', (conv) => {
      setConversations((prev) =>
        prev.some((c) => c.id === conv.id) ? prev : sortByUpdated([conv, ...prev])
      );
    });

    // Cuộc trò chuyện được cập nhật (ví dụ thêm/xoá thành viên)
    socket.on('conversation_updated', (conv) => {
      setConversations((prev) => {
        if (!prev.some((c) => c.id === conv.id)) {
          return sortByUpdated([conv, ...prev]);
        }
        return prev.map((c) =>
          c.id === conv.id ? { ...c, ...conv, unreadCount: c.unreadCount } : c
        );
      });
    });

    // Bị xoá khỏi nhóm hoặc tự rời nhóm
    socket.on('conversation_removed', ({ conversationId, reason, title }) => {
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setMessagesByConv((prev) => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
      setToasts((prev) => prev.filter((t) => t.conversationId !== conversationId));
      if (selectedIdRef.current === conversationId) {
        setSelectedId(null);
      }
      if (reason === 'removed') {
        setError(`Bạn đã bị xóa khỏi nhóm "${title || 'Nhóm chat'}"`);
      }
    });

    return () => {
      for (const timer of toastTimersRef.current.values()) clearTimeout(timer);
      toastTimersRef.current.clear();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [authKey, loadConversations, loadMessages, pushToast]);

  // Đánh dấu đã đọc khi quay lại tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && selectedIdRef.current) markRead(selectedIdRef.current);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  const openConversation = useCallback((conversationId) => {
    setSelectedId(conversationId);
    if (!conversationId) return;
    setToasts((prev) => prev.filter((t) => t.conversationId !== conversationId));
    loadMessages(conversationId);
    markRead(conversationId);
  }, [loadMessages, markRead]);

  const emitSend = useCallback((payload, clientId) => {
    const markFailed = () =>
      updateMessages(payload.conversationId, (list) =>
        list.map((m) => (m.id === clientId ? { ...m, status: 'failed' } : m))
      );

    const socket = socketRef.current;
    if (!socket) return markFailed();

    socket.timeout(SEND_TIMEOUT_MS).emit('send_message', { ...payload, clientId }, (err, res) => {
      if (err || !res?.ok) {
        if (res?.error) setError(res.error);
        return markFailed();
      }
      const saved = res.message;
      updateMessages(payload.conversationId, (list) => list.map((m) => (m.id === clientId ? saved : m)));
      setConversations((prev) =>
        sortByUpdated(prev.map((c) => (c.id === payload.conversationId ? withLastMessage(c, saved) : c)))
      );
    });
  }, [updateMessages]);

  const setTyping = useCallback((isTyping) => {
    const socket = socketRef.current;
    const conversationId = selectedIdRef.current;
    if (!socket || !conversationId) return;

    clearTimeout(typingTimerRef.current);
    if (isTypingRef.current !== isTyping) {
      isTypingRef.current = isTyping;
      socket.emit('typing', { conversationId, isTyping });
    }
    if (isTyping) {
      typingTimerRef.current = setTimeout(() => {
        isTypingRef.current = false;
        socket.emit('typing', { conversationId, isTyping: false });
      }, TYPING_IDLE_MS);
    }
  }, []);

  // Gửi tin nhắn văn bản
  const sendMessage = useCallback((content) => {
    const text = content.trim();
    const conversationId = selectedIdRef.current;
    if (!text || !conversationId) return;

    const clientId = makeClientId();
    const newMsg = {
      id: clientId,
      conversationId,
      senderId: authRef.current?.userId,
      content: text,
      messageType: 'text',
      isRead: false,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };

    updateMessages(conversationId, (list) => [...list, newMsg]);
    setTyping(false);
    emitSend({ conversationId, content: text, messageType: 'text' }, clientId);
  }, [emitSend, setTyping, updateMessages]);

  // Tải file và gửi tin nhắn đính kèm
  const uploadAndSendFile = useCallback(async (file) => {
    const conversationId = selectedIdRef.current;
    if (!file || !conversationId) return;

    const clientId = makeClientId();
    const tempUrl = URL.createObjectURL(file);
    const isImage = file.type.startsWith('image/');

    const newMsg = {
      id: clientId,
      conversationId,
      senderId: authRef.current?.userId,
      content: file.name,
      messageType: isImage ? 'image' : 'file',
      fileUrl: tempUrl,
      fileName: file.name,
      fileSize: file.size,
      isRead: false,
      createdAt: new Date().toISOString(),
      status: 'sending',
      _file: file,
    };

    updateMessages(conversationId, (list) => [...list, newMsg]);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const uploaded = await apiFetch('/api/upload', {
        method: 'POST',
        auth: authRef.current,
        body: formData,
        isFormData: true,
      });

      emitSend({
        conversationId,
        content: file.name,
        messageType: uploaded.messageType,
        fileUrl: uploaded.fileUrl,
        fileName: uploaded.fileName,
        fileSize: uploaded.fileSize,
      }, clientId);
    } catch (err) {
      setError(`Không thể tải tệp lên: ${err.message}`);
      updateMessages(conversationId, (list) =>
        list.map((m) => (m.id === clientId ? { ...m, status: 'failed' } : m))
      );
    }
  }, [emitSend, updateMessages]);

  // Tạo cuộc trò chuyện 1-1
  const createDirectChat = useCallback(async (targetUserId) => {
    try {
      const conv = await apiFetch('/api/conversations/direct', {
        method: 'POST',
        auth: authRef.current,
        body: { targetUserId },
      });
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      openConversation(conv.id);
      return conv;
    } catch (err) {
      setError(`Lỗi tạo chat: ${err.message}`);
    }
  }, [openConversation]);

  // Tạo Group Chat
  const createGroupChat = useCallback(async ({ title, memberIds, avatar }) => {
    try {
      const conv = await apiFetch('/api/conversations/group', {
        method: 'POST',
        auth: authRef.current,
        body: { title, memberIds, avatar },
      });
      setConversations((prev) =>
        prev.some((c) => c.id === conv.id) ? prev : sortByUpdated([conv, ...prev])
      );
      openConversation(conv.id);
      return conv;
    } catch (err) {
      setError(`Lỗi tạo nhóm: ${err.message}`);
    }
  }, [openConversation]);

  // Thêm thành viên vào nhóm
  const addGroupMember = useCallback(async (conversationId, userId) => {
    try {
      const updated = await apiFetch(`/api/conversations/${conversationId}/members`, {
        method: 'POST',
        auth: authRef.current,
        body: { userId },
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === updated.id ? { ...c, ...updated, unreadCount: c.unreadCount } : c))
      );
      return updated;
    } catch (err) {
      setError(`Không thể thêm thành viên: ${err.message}`);
      throw err;
    }
  }, []);

  // Xoá thành viên hoặc tự rời nhóm
  const removeGroupMember = useCallback(async (conversationId, userId) => {
    try {
      await apiFetch(`/api/conversations/${conversationId}/members/${userId}`, {
        method: 'DELETE',
        auth: authRef.current,
      });
      if (userId === authRef.current?.userId) {
        setConversations((prev) => prev.filter((c) => c.id !== conversationId));
        if (selectedIdRef.current === conversationId) {
          setSelectedId(null);
        }
      }
    } catch (err) {
      setError(`Không thể cập nhật thành viên: ${err.message}`);
      throw err;
    }
  }, []);

  const retryMessage = useCallback(async (message) => {
    const cid = message.conversationId;
    updateMessages(cid, (list) =>
      list.map((m) => (m.id === message.id ? { ...m, status: 'sending' } : m))
    );

    if (message.messageType === 'text') {
      emitSend({ conversationId: cid, content: message.content, messageType: 'text' }, message.id);
      return;
    }

    if (message.fileUrl && !message.fileUrl.startsWith('blob:')) {
      emitSend(
        {
          conversationId: cid,
          content: message.content,
          messageType: message.messageType,
          fileUrl: message.fileUrl,
          fileName: message.fileName,
          fileSize: message.fileSize,
        },
        message.id
      );
      return;
    }

    if (message._file) {
      try {
        const formData = new FormData();
        formData.append('file', message._file);
        const uploaded = await apiFetch('/api/upload', {
          method: 'POST',
          auth: authRef.current,
          body: formData,
          isFormData: true,
        });
        emitSend(
          {
            conversationId: cid,
            content: message.fileName || message.content,
            messageType: uploaded.messageType,
            fileUrl: uploaded.fileUrl,
            fileName: uploaded.fileName,
            fileSize: uploaded.fileSize,
          },
          message.id
        );
      } catch (err) {
        setError(`Không thể tải tệp lên: ${err.message}`);
        updateMessages(cid, (list) =>
          list.map((m) => (m.id === message.id ? { ...m, status: 'failed' } : m))
        );
      }
    }
  }, [emitSend, updateMessages]);

  return {
    conversations,
    messages: selectedId ? messagesByConv[selectedId] : undefined,
    activeConversation: conversations.find((c) => c.id === selectedId) || null,
    typingUserName: selectedId ? typingByConv[selectedId] : null,
    selectedId,
    status,
    error,
    loadingList,
    notifications,
    toasts,
    openConversation,
    sendMessage,
    uploadAndSendFile,
    createDirectChat,
    createGroupChat,
    addGroupMember,
    removeGroupMember,
    retryMessage,
    setTyping,
    dismissError: () => setError(null),
    dismissToast,
    clearNotifications: () => setNotifications([]),
  };
}
