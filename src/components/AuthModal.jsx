import React, { useState } from 'react';
import { Sparkles, LogIn, UserPlus, Send, CheckCheck, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './AuthModal.css';

const DEMO_ACCOUNTS = [
  { name: 'Nguyễn Văn An', email: 'an@chat.test' },
  { name: 'Hoàng Tuấn', email: 'tuan@chat.test' },
  { name: 'Mai Linh', email: 'linh@chat.test' },
  { name: 'Minh Đức', email: 'duc@chat.test' },
];

export default function AuthModal() {
  const { login, register } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, name, password);
      }
    } catch (err) {
      setError(err.message || 'Thao tác không thành công');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (demoEmail) => {
    setError('');
    setLoading(true);
    try {
      await login(demoEmail, '123456');
    } catch (err) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      {/* Header / Navbar */}
      <header className="auth-header">
        <div className="auth-brand">
          <div className="auth-brand-icon">
            <Sparkles size={22} />
          </div>
          <span className="auth-brand-name">CHATIWA</span>
        </div>

        <nav className="auth-nav">
          <span className="auth-nav-subtitle">Kết nối tâm hồn</span>
          <span className="auth-nav-badge">v1.0</span>
        </nav>
      </header>

      {/* Main Content */}
      <main className="auth-main">
        {/* Quầng sáng xanh bạc hà trang trí nhẹ phía sau */}
        <div className="auth-bg-glow" />

        <div className="auth-center-box">
          <h1 className="auth-title">
            Nơi kết nối những cuộc trò chuyện ý nghĩa.
          </h1>
          <p className="auth-description">
            Nhiều người đang chờ tin nhắn của bạn hơn bạn nghĩ đấy!
          </p>

          {/* Chuyển đổi Tab Đăng nhập / Đăng ký */}
          <div className="auth-tabs">
            <button
              type="button"
              onClick={() => { setIsLogin(true); setError(''); }}
              className={`auth-tab ${isLogin ? 'active' : ''}`}
            >
              <LogIn size={16} />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => { setIsLogin(false); setError(''); }}
              className={`auth-tab ${!isLogin ? 'active' : ''}`}
            >
              <UserPlus size={16} />
              Đăng ký mới
            </button>
          </div>

          {error && (
            <div className="auth-error">
              <AlertCircle size={15} className="auth-error-icon" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {!isLogin && (
              <input
                type="text"
                required
                placeholder="Tên hiển thị của bạn"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="auth-input"
              />
            )}

            <input
              type="email"
              required
              placeholder="Địa chỉ email (vd: name@example.com)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="auth-input"
            />

            <input
              type="password"
              required
              placeholder="Mật khẩu (ít nhất 6 ký tự)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="auth-input"
            />

            <div className="auth-actions">
              <button
                type="submit"
                disabled={loading}
                className="auth-submit-btn"
              >
                {loading ? 'Đang xử lý...' : isLogin ? 'Đăng nhập ngay' : 'Tạo tài khoản'}
              </button>

              {isLogin && (
                <label className="auth-remember">
                  <input type="checkbox" defaultChecked className="auth-remember-checkbox" />
                  Duy trì đăng nhập
                </label>
              )}
            </div>
          </form>

          {/* Test Account 1-Click */}
          <div className="auth-demo-section">
            <p className="auth-demo-title">Tài khoản test nhanh (1-Click đăng nhập)</p>
            <div className="auth-demo-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => handleQuickLogin(acc.email)}
                  className="auth-demo-card"
                >
                  <div className="auth-demo-name">{acc.name}</div>
                  <div className="auth-demo-email">{acc.email}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
