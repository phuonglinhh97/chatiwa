import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Send,
  AlertCircle,
  RotateCw,
  Paperclip,
  Users,
  User,
  Plus,
  Bell,
  BellOff,
  LogOut,
  FileText,
  Download,
  X,
  UserPlus
} from 'lucide-react';
import './Messages.css';
import { API_URL, formatChatTime, formatMessageTime, formatFileSize } from '../../lib/chatApi';
import useChat from './useChat';
import { useAuth } from '../../context/AuthContext';
import NewChatModal from '../../components/NewChatModal';
import GroupMembersModal from '../../components/GroupMembersModal';

function Avatar({ user, size = 44 }) {
  const [broken, setBroken] = useState(false);
  if (user?.avatar && !broken) {
    return (
      <img
        src={user.avatar}
        alt={user.name || 'avatar'}
        className="avatar-img"
        style={{ width: size, height: size }}
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <div className="avatar-img avatar-fallback" style={{ width: size, height: size }}>
      {(user?.name || user?.title || '?').trim().charAt(0).toUpperCase()}
    </div>
  );
}

function partnerStatusText(partner) {
  if (!partner) return '';
  if (partner.isOnline) return 'Đang hoạt động';
  if (partner.lastActiveAt) return `Hoạt động ${formatChatTime(partner.lastActiveAt)}`;
  return 'Ngoại tuyến';
}

function formatSystemText(content, myName) {
  if (!content || !myName) return content;
  const addMatch = content.match(/^(.+?) đã thêm (.+?) vào nhóm$/);
  if (addMatch) {
    const [, actor, target] = addMatch;
    if (target === myName) return `${actor} đã thêm bạn vào nhóm`;
    if (actor === myName) return `Bạn đã thêm ${target} vào nhóm`;
  }
  const removeMatch = content.match(/^(.+?) đã xóa (.+?) khỏi nhóm$/);
  if (removeMatch) {
    const [, actor, target] = removeMatch;
    if (target === myName) return `${actor} đã xóa bạn khỏi nhóm`;
    if (actor === myName) return `Bạn đã xóa ${target} khỏi nhóm`;
  }
  const leaveMatch = content.match(/^(.+?) đã rời khỏi nhóm$/);
  if (leaveMatch && leaveMatch[1] === myName) {
    return 'Bạn đã rời khỏi nhóm';
  }
  return content;
}

export default function Messages() {
  const { user, token, logout } = useAuth();
  const myId = user?.id;

  const auth = useMemo(() => ({ token, userId: myId }), [token, myId]);
  const {
    conversations,
    messages,
    activeConversation,
    typingUserName,
    selectedId,
    status,
    error,
    loadingList,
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
    dismissError,
    dismissToast,
  } = useChat(auth);

  const [inputMessage, setInputMessage] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'direct' | 'group'
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [isMembersOpen, setIsMembersOpen] = useState(false);
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied'
  );

  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages?.length, typingUserName, selectedId]);

  const requestNotification = async () => {
    if ('Notification' in window) {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
    }
  };

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (filterTab === 'direct') return !c.isGroup;
      if (filterTab === 'group') return c.isGroup;
      return true;
    });
  }, [conversations, filterTab]);

  const lastSeenId = useMemo(() => {
    const mine = (messages || []).filter((m) => m.senderId === myId && !m.status);
    const last = mine[mine.length - 1];
    return last?.isRead ? last.id : null;
  }, [messages, myId]);

  const handleSendMessage = () => {
    if (!inputMessage.trim()) return;
    sendMessage(inputMessage);
    setInputMessage('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadAndSendFile(file);
      e.target.value = '';
    }
  };

  return (
    <div className="chat-container">
      {/* Cột danh sách bên trái */}
      <div className={`chat-sidebar ${selectedId ? 'mobile-hidden' : ''}`}>
        {/* Header người dùng đăng nhập */}
        <div className="sidebar-user-header">
          {/* Đăng xuất */}
          <button
            onClick={logout}
            title="Đăng xuất"
            className="sidebar-icon-btn logout-btn"
          >
            <LogOut size={15} className="logout-icon-rotated" />
          </button>

          {/* Thông tin người dùng */}
          <div className="header-center-info">
            <Avatar user={user} size={38} />
            <div className="header-text-wrap">
              <div className="header-title">{user?.name}</div>
              <div className="header-subtitle">{user?.email}</div>
            </div>
          </div>

          {/* Bật tắt noti */}
          <button
            onClick={requestNotification}
            title={notifPermission === 'granted' ? 'Đã bật thông báo' : 'Bật thông báo màn hình'}
            className={`sidebar-icon-btn ${notifPermission === 'granted' ? 'notif-active' : ''}`}
          >
            {notifPermission === 'granted' ? <Bell size={15} /> : <BellOff size={15} />}
          </button>
        </div>

        {/* Thanh công cụ: Tạo chat mới + Filter tabs */}
        <div className="sidebar-toolbar">
          <button
            onClick={() => setIsNewChatOpen(true)}
            className="btn-new-chat"
          >
            <Plus size={15} /> Tạo cuộc trò chuyện mới
          </button>

          <div className="filter-tabs">
            <button
              onClick={() => setFilterTab('all')}
              className={`filter-tab ${filterTab === 'all' ? 'active' : ''}`}
            >
              Tất cả
            </button>
            <button
              onClick={() => setFilterTab('direct')}
              className={`filter-tab ${filterTab === 'direct' ? 'active' : ''}`}
            >
              Cá nhân
            </button>
            <button
              onClick={() => setFilterTab('group')}
              className={`filter-tab ${filterTab === 'group' ? 'active' : ''}`}
            >
              Nhóm ({conversations.filter((c) => c.isGroup).length})
            </button>
          </div>
        </div>

        {/* Danh sách hội thoại */}
        <div className="conversation-list">
          {loadingList && <p className="chat-empty-text">Đang tải danh sách...</p>}
          {!loadingList && filteredConversations.length === 0 && (
            <p className="chat-empty-text">Chưa có cuộc trò chuyện nào. Bấm nút "+" ở trên để bắt đầu nhắn tin!</p>
          )}

          {filteredConversations.map((conv) => {
            const isGrp = conv.isGroup;
            const targetAvatar = isGrp ? { avatar: conv.avatar, name: conv.title } : conv.partner;
            const title = isGrp ? conv.title : conv.partner?.name;

            return (
              <div
                key={conv.id}
                onClick={() => openConversation(conv.id)}
                className={`conversation-item ${selectedId === conv.id ? 'active' : ''}`}
              >
                <div className="avatar-box">
                  <Avatar user={targetAvatar} />
                  {!isGrp && conv.partner?.isOnline && <span className="online-dot"></span>}
                </div>

                <div className="conversation-info">
                  <div className="conversation-top">
                    <span className="user-name">
                      {title}
                      {isGrp && <span className="group-tag">Nhóm</span>}
                    </span>
                    <span className="chat-time">{formatChatTime(conv.lastMessage?.createdAt || conv.updatedAt)}</span>
                  </div>

                  <p className={`last-message ${conv.unreadCount > 0 ? 'unread' : ''}`}>
                    {conv.lastMessage ? (
                      <>
                        {conv.lastMessage.messageType !== 'system' &&
                          (conv.lastMessage.senderId === myId
                            ? 'Bạn: '
                            : isGrp && conv.lastMessage.senderName
                              ? `${conv.lastMessage.senderName}: `
                              : '')}
                        {conv.lastMessage.messageType === 'image'
                          ? '📷 [Hình ảnh]'
                          : conv.lastMessage.messageType === 'file'
                            ? `📎 [Tệp] ${conv.lastMessage.fileName || ''}`
                            : conv.lastMessage.messageType === 'system'
                              ? formatSystemText(conv.lastMessage.content, user?.name)
                              : conv.lastMessage.content}
                      </>
                    ) : (
                      'Chưa có tin nhắn nào'
                    )}
                  </p>
                </div>

                {conv.unreadCount > 0 && <span className="unread-badge">{conv.unreadCount}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Cột nội dung Chat bên phải */}
      <div className={`chat-main ${!selectedId ? 'mobile-hidden' : ''}`}>
        {activeConversation ? (
          <>
            {/* Header phòng chat */}
            <div className="chat-room-header">
              <button
                className="btn-back-mobile"
                onClick={() => openConversation(null)}
                aria-label="Quay lại"
              >
                <ArrowLeft size={15} />
              </button>
              <div className="header-spacer-desktop" />

              <div className="header-center-info">
                <Avatar
                  user={activeConversation.isGroup ? { avatar: activeConversation.avatar, name: activeConversation.title } : activeConversation.partner}
                  size={38}
                />
                <div className="header-text-wrap">
                  <div className="chat-room-title-row">
                    <span className="chat-room-title">
                      {activeConversation.isGroup ? activeConversation.title : activeConversation.partner?.name}
                    </span>
                    {activeConversation.isGroup && (
                      <span className="chat-member-count-badge">
                        <Users size={10} /> {activeConversation.members?.length || 0}
                      </span>
                    )}
                  </div>
                  {(() => {
                    const groupOnlineCount = activeConversation.isGroup
                      ? (activeConversation.members || []).filter((m) => m.isOnline).length
                      : 0;
                    const isHeaderOnline = activeConversation.isGroup
                      ? groupOnlineCount > 0
                      : !!activeConversation.partner?.isOnline;
                    return (
                      <div className={`chat-room-status ${isHeaderOnline ? 'online' : ''}`}>
                        {activeConversation.isGroup
                          ? `${groupOnlineCount} người đang hoạt động`
                          : partnerStatusText(activeConversation.partner)}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {activeConversation.isGroup ? (
                <button
                  type="button"
                  onClick={() => setIsMembersOpen(true)}
                  title="Quản lý thành viên"
                  className="btn-manage-members"
                >
                  <UserPlus size={15} />
                </button>
              ) : (
                <div className="header-spacer-desktop" />
              )}
            </div>

            {error && (
              <div className="chat-error-banner" onClick={dismissError}>
                <AlertCircle size={14} /> {error}
              </div>
            )}

            {/* Nội dung danh sách tin nhắn */}
            <div className="chat-messages-body">
              {!messages ? (
                <p className="chat-empty-text">Đang tải tin nhắn...</p>
              ) : messages.length === 0 ? (
                <p className="chat-empty-text">Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên 👋</p>
              ) : (
                messages.map((msg) => {
                  if (msg.messageType === 'system') {
                    return (
                      <div key={msg.id} className="system-message-row">
                        <span className="system-message-pill">
                          {formatSystemText(msg.content, user?.name)}
                        </span>
                      </div>
                    );
                  }

                  const mine = msg.senderId === myId;
                  const isImage = msg.messageType === 'image';
                  const isFile = msg.messageType === 'file';
                  const fileFullUrl = msg.fileUrl?.startsWith('http') || msg.fileUrl?.startsWith('blob')
                    ? msg.fileUrl
                    : `${API_URL}${msg.fileUrl}`;

                  return (
                    <div key={msg.id} className={`message-row ${mine ? 'me' : 'other'}`}>
                      {/* Hiện tên người gửi nếu là nhóm và không phải tin của mình */}
                      {activeConversation.isGroup && !mine && msg.sender?.name && (
                        <span className="message-sender-name">{msg.sender.name}</span>
                      )}

                      <div className={`message-bubble ${msg.status || ''}`}>
                        {/* 1. Tin nhắn hình ảnh */}
                        {isImage && (
                          <div className="image-message">
                            <a href={fileFullUrl} target="_blank" rel="noopener noreferrer">
                              <img src={fileFullUrl} alt="Hình ảnh đính kèm" className="message-image" />
                            </a>
                          </div>
                        )}

                        {/* 2. Tin nhắn tệp đính kèm */}
                        {isFile && (
                          <a href={fileFullUrl} download={msg.fileName} target="_blank" rel="noopener noreferrer" className="message-file-card">
                            <FileText size={28} className="file-icon" />
                            <div className="file-info">
                              <div className="file-name">{msg.fileName || 'Tài liệu'}</div>
                              <div className="file-size">{formatFileSize(msg.fileSize)}</div>
                            </div>
                            <Download size={16} className="file-download-icon" />
                          </a>
                        )}

                        {/* 3. Nội dung văn bản */}
                        {(!isImage && !isFile) || (msg.content && msg.content !== msg.fileName) ? (
                          <div className="message-content">{msg.content}</div>
                        ) : null}

                        <span className="message-time-text">
                          {msg.status === 'sending' ? 'Đang gửi...' : formatMessageTime(msg.createdAt)}
                        </span>
                      </div>

                      {msg.status === 'failed' && (
                        <button className="message-retry" onClick={() => retryMessage(msg)}>
                          <RotateCw size={12} /> Gửi lỗi, thử lại
                        </button>
                      )}
                      {msg.id === lastSeenId && <span className="message-seen">Đã xem</span>}
                    </div>
                  );
                })
              )}

              {/* Typing indicator */}
              {typingUserName && (
                <div className="message-row other">
                  <span className="message-sender-name">{typingUserName} đang nhập...</span>
                  <div className="message-bubble typing-bubble">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Footer nhập tin nhắn */}
            <div className="chat-footer">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden-file-input"
                accept="*/*"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-attach"
                title="Đính kèm tệp hoặc hình ảnh"
              >
                <Paperclip size={18} />
              </button>

              <input
                ref={inputRef}
                type="text"
                placeholder="Nhập tin nhắn..."
                className="chat-input"
                value={inputMessage}
                maxLength={2000}
                onChange={(e) => {
                  setInputMessage(e.target.value);
                  setTyping(e.target.value.length > 0);
                }}
                onKeyDown={handleKeyDown}
              />

              <button
                className="btn-send"
                onClick={handleSendMessage}
                disabled={!inputMessage.trim()}
                aria-label="Gửi"
              >
                <Send size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="chat-empty-state">
            {error && (
              <div className="chat-empty-error" onClick={dismissError}>
                <AlertCircle size={14} /> {error}
              </div>
            )}
            <div className="chat-empty-icon-box">
              <Users size={32} />
            </div>
            <h3 className="chat-empty-title">CHATIWA</h3>
            <p className="chat-empty-desc">
              Chọn một cuộc hội thoại từ danh sách bên trái hoặc tạo đoạn chat mới để bắt đầu nhắn tin.
            </p>
            <button
              onClick={() => setIsNewChatOpen(true)}
              className="btn-empty-new-chat"
            >
              <Plus size={15} /> Tạo cuộc trò chuyện mới
            </button>
          </div>
        )}
      </div>

      {/* Toast thông báo tin nhắn mới trong ứng dụng */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              onClick={() => {
                openConversation(toast.conversationId);
                dismissToast(toast.id);
              }}
              className="toast-card"
            >
              <Avatar user={{ avatar: toast.avatar, name: toast.senderName || toast.title }} size={36} />
              <div className="toast-body">
                <div className="toast-title">{toast.title}</div>
                <div className="toast-text">{toast.body}</div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismissToast(toast.id);
                }}
                className="toast-close-btn"
                aria-label="Đóng thông báo"
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Modal tạo cuộc trò chuyện mới */}
      <NewChatModal
        isOpen={isNewChatOpen}
        onClose={() => setIsNewChatOpen(false)}
        onSelectDirect={createDirectChat}
        onCreateGroup={createGroupChat}
      />

      {/* Modal quản lý thành viên nhóm */}
      <GroupMembersModal
        isOpen={isMembersOpen && !!activeConversation?.isGroup}
        onClose={() => setIsMembersOpen(false)}
        conversation={activeConversation}
        onAddMember={addGroupMember}
        onRemoveMember={removeGroupMember}
      />
    </div>
  );
}
