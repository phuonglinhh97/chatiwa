import React, { useState, useEffect } from 'react';
import { apiFetch } from '../lib/chatApi';
import { useAuth } from '../context/AuthContext';
import { X, Search, Users, User, Check, Plus } from 'lucide-react';
import './NewChatModal.css';

export default function NewChatModal({ isOpen, onClose, onSelectDirect, onCreateGroup }) {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState('direct'); // 'direct' | 'group'
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const [groupTitle, setGroupTitle] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    apiFetch(`/api/users?q=${encodeURIComponent(search)}`, { auth: { token } })
      .then((data) => setUsers(data || []))
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, [isOpen, search, token]);

  if (!isOpen) return null;

  const toggleSelectUser = (id) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((uid) => uid !== id) : [...prev, id]
    );
  };

  const handleCreateGroup = (e) => {
    e.preventDefault();
    if (!groupTitle.trim()) return;
    onCreateGroup({
      title: groupTitle.trim(),
      memberIds: selectedUserIds,
    });
    setGroupTitle('');
    setSelectedUserIds([]);
    onClose();
  };

  return (
    <div className="modal-overlay">
      <div className="new-chat-modal">
        {/* Header */}
        <div className="new-chat-header">
          <h3 className="new-chat-title">Tạo cuộc trò chuyện mới</h3>
          <button onClick={onClose} className="modal-close-btn" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {/* Tabs */}
        <div className="new-chat-tabs">
          <button
            onClick={() => setActiveTab('direct')}
            className={`new-chat-tab ${activeTab === 'direct' ? 'active' : ''}`}
          >
            <User size={14} /> Nhắn tin 1-1
          </button>
          <button
            onClick={() => setActiveTab('group')}
            className={`new-chat-tab ${activeTab === 'group' ? 'active' : ''}`}
          >
            <Users size={14} /> Tạo nhóm chat
          </button>
        </div>

        {/* Content */}
        <div className="new-chat-body">
          {activeTab === 'group' && (
            <div>
              <label className="new-chat-label">Tên nhóm</label>
              <input
                type="text"
                placeholder="Ví dụ: Team Thiết Kế, Hội Bạn Thân..."
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                className="new-chat-group-input"
              />
            </div>
          )}

          {/* Search bar */}
          <div className="modal-search-box">
            <Search size={15} className="modal-search-icon" />
            <input
              type="text"
              placeholder="Tìm theo tên hoặc email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="modal-search-input"
            />
          </div>

          {/* User List */}
          <div className="new-chat-user-list">
            {loading && <p className="modal-empty-text">Đang tìm...</p>}
            {!loading && users.length === 0 && (
              <p className="modal-empty-text">Không tìm thấy người dùng nào</p>
            )}
            {users.map((u) => {
              const isSelected = selectedUserIds.includes(u.id);
              return (
                <div
                  key={u.id}
                  onClick={() => {
                    if (activeTab === 'direct') {
                      onSelectDirect(u.id);
                      onClose();
                    } else {
                      toggleSelectUser(u.id);
                    }
                  }}
                  className={`new-chat-user-item ${isSelected ? 'selected' : ''}`}
                >
                  <div className="new-chat-user-info">
                    <img
                      src={u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.id}`}
                      alt={u.name}
                      className="new-chat-user-avatar"
                    />
                    <div>
                      <div className="new-chat-user-name">{u.name}</div>
                      <div className="new-chat-user-email">{u.email}</div>
                    </div>
                  </div>

                  {activeTab === 'group' && (
                    <div className={`new-chat-checkbox ${isSelected ? 'checked' : ''}`}>
                      {isSelected && <Check size={12} />}
                    </div>
                  )}

                  {activeTab === 'direct' && (
                    <button type="button" className="new-chat-direct-btn">
                      Nhắn tin
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer for group tab */}
        {activeTab === 'group' && (
          <div className="new-chat-footer">
            <span className="new-chat-selected-count">
              Đã chọn: <strong>{selectedUserIds.length}</strong> thành viên
            </span>
            <button
              onClick={handleCreateGroup}
              disabled={!groupTitle.trim() || selectedUserIds.length === 0}
              className="new-chat-create-btn"
            >
              <Plus size={14} /> Tạo nhóm ngay
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
