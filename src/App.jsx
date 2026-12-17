import React from 'react';
import { useAuth } from './context/AuthContext';
import Messages from './pages/Messages/Messages';
import AuthModal from './components/AuthModal';
import './App.css';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-loading">
        <div className="app-loading-box">
          <div className="app-spinner"></div>
          <p className="app-loading-text">Đang khởi động ứng dụng chat...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {!user && <AuthModal />}
      {user && <Messages />}
    </>
  );
}
