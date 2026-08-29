import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api';

const AuthContext = createContext(null);

// Temporary: the login page is disabled, so the app signs in as the default
// admin automatically. Re-enable a login screen by removing this auto-login.
const DEFAULT_CREDS = { username: 'admin', password: 'Admin@123' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')) || null; } catch { return null; }
  });
  const [loading, setLoading] = useState(false);
  const [authing, setAuthing] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (user || localStorage.getItem('token')) { setAuthing(false); return; }
    setAuthing(true);
    (async () => {
      try {
        const { data } = await api.post('/auth/login', DEFAULT_CREDS);
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        setUser(data.user);
      } catch (_) {
        setFailed(true);
      } finally {
        setAuthing(false);
      }
    })();
  }, []);

  const login = async (username, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { username, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setUser(data.user);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.response?.data?.error || 'Login failed' };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const hasRole = (...roles) => user && roles.includes(user.role);

  return <AuthContext.Provider value={{ user, loading, authing, failed, login, logout, hasRole, setUser }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
