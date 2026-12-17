import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../lib/chatApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('chat_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    return localStorage.getItem('chat_token') || null;
  });

  const [loading, setLoading] = useState(true);

  // Kiểm tra token khi khởi động
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    apiFetch('/api/auth/me', { auth: { token } })
      .then((data) => {
        if (data.user) {
          setUser(data.user);
          localStorage.setItem('chat_user', JSON.stringify(data.user));
        }
      })
      .catch(() => {
        // Token hết hạn
        logout();
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  const login = useCallback(async (email, password) => {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });

    setToken(data.token);
    setUser(data.user);
    localStorage.setItem('chat_token', data.token);
    localStorage.setItem('chat_user', JSON.stringify(data.user));
    return data.user;
  }, []);

  const register = useCallback(async (email, name, password, avatar) => {
    const data = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: { email, name, password, avatar },
    });

    setToken(data.token);
    setUser(data.user);
    localStorage.setItem('chat_token', data.token);
    localStorage.setItem('chat_user', JSON.stringify(data.user));
    return data.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('chat_token');
    localStorage.removeItem('chat_user');
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
