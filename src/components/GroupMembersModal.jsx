import React, { useEffect, useState } from 'react';
import { X, Search, UserPlus, UserMinus, LogOut, Shield, Users } from 'lucide-react';
import { apiFetch } from '../lib/chatApi';
import { useAuth } from '../context/AuthContext';
import './GroupMembersModal.css';

export default function GroupMembersModal({
  isOpen,
  onClose,
  conversation,
  onAddMember,
  onRemoveMember,
}) {
  const { token, user: currentUser } = useAuth();
  const [search, setSearch] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [busyUserId, setBusyUserId] = useState(null);

  const members = conversation?.members || [];
  const memberIds = new Set(members.map((m) => m.id));
  const myMember = members.find((m) => m.id === currentUser?.id);
  const isAdmin = myMember?.role === 'admin';

  useEffect(() => {
    if (!isOpen) return;
    setLoadingUsers(true);
    apiFetch(`/api/users?q=${encodeURIComponent(search)}`, { auth: { token } })
      .then((list) => {
        setCandidates((list || []).filter((u) => !memberIds.has(u.id)));
      })
      .catch((err) => console.error(err))
      .finally(() => setLoadingUsers(false));
  }, [isOpen, search, token, members.length]);

  if (!isOpen || !conversation) return null;

  const handleAdd = async (userId) => {
    setBusyUserId(userId);
    try {
      await onAddMember(conversation.id, userId);
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRemove = async (userId) => {
    setBusyUserId(userId);
    try {
      await onRemoveMember(conversation.id, userId);
      if (userId === currentUser?.id) {
        onClose();
      }
    } finally {
      setBusyUserId(null);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="group-modal">
        {/* Header */}
        <div className="group-modal-header">
          <div className="group-modal-header-left">
            <Users size={18} className="group-modal-icon" />
            <div>
              <h3 className="group-modal-title">Thành viên nhóm</h3>
              <p className="group-modal-subtitle">
                {conversation.title} ({members.length} thành viên)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="modal-close-btn" aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        {/* Nội dung */}
        <div className="group-modal-body">
          {/* Danh sách thành viên hiện tại */}
          <div>
            <h4 className="group-section-title">Đang trong nhóm ({members.length})</h4>
            <div className="group-card-list">
              {members.map((m) => {
                const isMe = m.id === currentUser?.id;
                return (
                  <div key={m.id} className="group-member-row">
                    <div className="group-member-left">
                      <div className="group-member-avatar-wrap">
                        <img
                          src={m.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${m.id}`}
                          alt={m.name}
                          className="group-member-avatar"
                        />
                        {m.isOnline && <span className="group-member-online-dot"></span>}
                      </div>
                      <div className="group-member-info">
                        <div className="group-member-name-row">
                          <span>{m.name}{isMe ? ' (Bạn)' : ''}</span>
                          {m.role === 'admin' && (
                            <span className="group-admin-badge">
                              <Shield size={10} /> Trưởng nhóm
                            </span>
                          )}
                        </div>
                        <div className="group-member-email">{m.email}</div>
                      </div>
                    </div>

                    {isAdmin && !isMe && (
                      <button
                        type="button"
                        disabled={busyUserId === m.id}
                        onClick={() => handleRemove(m.id)}
                        title="Xóa khỏi nhóm"
                        className="group-remove-btn"
                      >
                        <UserMinus size={13} /> Xóa
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Thêm thành viên mới */}
          <div>
            <h4 className="group-section-title">Thêm thành viên mới</h4>
            <div className="modal-search-box group-search-wrap">
              <Search size={14} className="modal-search-icon" />
              <input
                type="text"
                placeholder="Tìm người dùng để thêm vào nhóm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="modal-search-input"
              />
            </div>

            <div className="group-card-list">
              {loadingUsers && <p className="modal-empty-text">Đang tải...</p>}
              {!loadingUsers && candidates.length === 0 && (
                <p className="modal-empty-text">Không còn người dùng nào phù hợp để thêm</p>
              )}
              {candidates.map((u) => (
                <div key={u.id} className="group-member-row">
                  <div className="group-member-left">
                    <img
                      src={u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.id}`}
                      alt={u.name}
                      className="group-member-avatar-sm"
                    />
                    <div className="group-member-info">
                      <div className="group-member-name-row">{u.name}</div>
                      <div className="group-member-email">{u.email}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyUserId === u.id}
                    onClick={() => handleAdd(u.id)}
                    className="group-add-btn"
                  >
                    <UserPlus size={13} /> Thêm
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer rời nhóm */}
        <div className="group-modal-footer">
          <span className="group-role-note">
            {isAdmin ? 'Bạn là trưởng nhóm' : 'Bạn là thành viên'}
          </span>
          <button
            type="button"
            disabled={busyUserId === currentUser?.id}
            onClick={() => handleRemove(currentUser.id)}
            className="group-leave-btn"
          >
            <LogOut size={14} /> Rời nhóm
          </button>
        </div>
      </div>
    </div>
  );
}
