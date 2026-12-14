import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      // Clear any persistent localStorage session so reopening the site always starts logged out
      localStorage.removeItem('foodresq_token');
      localStorage.removeItem('foodresq_user');

      const token = sessionStorage.getItem('foodresq_token');
      const savedUser = sessionStorage.getItem('foodresq_user');
      if (token && savedUser) {
        try {
          setUser(JSON.parse(savedUser));
          const res = await api.get('/auth/me');
          if (res.data.success) {
            setUser(res.data.user);
            sessionStorage.setItem('foodresq_user', JSON.stringify(res.data.user));
          }
        } catch (err) {
          console.warn('Session expired', err);
          logout();
        }
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  const login = async (email, password) => {
    try {
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanPassword = (password || '').trim();
      const res = await api.post('/auth/login', { email: cleanEmail, password: cleanPassword });
      if (res.data.success) {
        sessionStorage.setItem('foodresq_token', res.data.token);
        sessionStorage.setItem('foodresq_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        return res.data;
      }
      throw new Error(res.data.message || 'Login failed');
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      if (serverMsg === "Protected deployment" || serverMsg === "Protected by Vercel Authentication") {
        throw new Error("You are viewing a private preview URL. Please access the live portal at https://food-res-q-jf52.vercel.app/login");
      }
      throw new Error(serverMsg || err.message || 'Invalid email or password');
    }
  };

  const register = async (formData) => {
    try {
      const sanitized = {
        ...formData,
        email: (formData.email || '').trim().toLowerCase(),
        password: (formData.password || '').trim(),
        name: (formData.name || '').trim(),
        otp: formData.otp ? String(formData.otp).trim() : undefined
      };
      const res = await api.post('/auth/register', sanitized);
      if (res.data.success) {
        sessionStorage.setItem('foodresq_token', res.data.token);
        sessionStorage.setItem('foodresq_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        return res.data;
      }
      throw new Error(res.data.message || 'Registration failed');
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      if (serverMsg === "Protected deployment" || serverMsg === "Protected by Vercel Authentication") {
        throw new Error("You are viewing a private preview URL. Please access the live portal at https://food-res-q-jf52.vercel.app/register");
      }
      throw new Error(serverMsg || err.message || 'Registration failed');
    }
  };

  const sendOtp = async (params) => {
    try {
      // Support both object params { email, phone, channel, name, purpose } and legacy (email, name, purpose)
      const payload = typeof params === 'object' && params !== null
        ? {
            email: (params.email || '').trim().toLowerCase(),
            phone: (params.phone || '').trim(),
            channel: params.channel || 'email',
            name: params.name || '',
            purpose: params.purpose || 'registration'
          }
        : {
            email: (arguments[0] || '').trim().toLowerCase(),
            name: arguments[1] || '',
            purpose: arguments[2] || 'registration',
            channel: 'email'
          };

      const res = await api.post('/auth/send-otp', payload);
      return res.data;
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      throw new Error(serverMsg || err.message || 'Failed to send verification code');
    }
  };

  const verifyOtpCode = async (params, maybeOtp, maybePurpose) => {
    try {
      const payload = typeof params === 'object' && params !== null
        ? {
            email: (params.email || '').trim().toLowerCase(),
            phone: (params.phone || '').trim(),
            otp: String(params.otp || '').trim(),
            purpose: params.purpose || 'registration'
          }
        : {
            email: (params || '').trim().toLowerCase(),
            otp: String(maybeOtp || '').trim(),
            purpose: maybePurpose || 'registration'
          };

      const res = await api.post('/auth/verify-otp', payload);
      return res.data;
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      throw new Error(serverMsg || err.message || 'Failed to verify code');
    }
  };

  const quickDemoLogin = async (role) => {
    if (role === 'admin') {
      throw new Error('Quick demo bypass is disabled for Administrator accounts. Please log in with credentials.');
    }
    try {
      const res = await api.post('/auth/demo-login', { role });
      if (res.data.success) {
        sessionStorage.setItem('foodresq_token', res.data.token);
        sessionStorage.setItem('foodresq_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        return res.data;
      }
      throw new Error(res.data.message || 'Demo login failed');
    } catch (err) {
      throw new Error(err.response?.data?.message || err.message || 'Demo login failed');
    }
  };

  const adminLogin = async (email, password, securityCode) => {
    try {
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanPassword = (password || '').trim();
      const res = await api.post('/auth/admin-login', { email: cleanEmail, password: cleanPassword, securityCode });
      if (res.data.success) {
        sessionStorage.setItem('foodresq_token', res.data.token);
        sessionStorage.setItem('foodresq_user', JSON.stringify(res.data.user));
        setUser(res.data.user);
        return res.data;
      }
      throw new Error(res.data.message || 'Administrator authentication failed');
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      if (serverMsg === "Protected deployment" || serverMsg === "Protected by Vercel Authentication") {
        throw new Error("You are viewing a private preview URL. Please access the live admin portal at https://food-res-q-jf52.vercel.app/admin/login");
      }
      throw new Error(serverMsg || err.message || 'Administrator authentication failed');
    }
  };

  const resetPassword = async (email, newPassword) => {
    try {
      const cleanEmail = (email || '').trim().toLowerCase();
      const cleanPassword = (newPassword || '').trim();
      const res = await api.post('/auth/reset-password', { email: cleanEmail, newPassword: cleanPassword });
      return res.data;
    } catch (err) {
      const serverMsg = err.response?.data?.message || err.response?.data?.error?.message;
      throw new Error(serverMsg || err.message || 'Password reset failed');
    }
  };

  const updateUser = (updated) => {
    setUser(updated);
    sessionStorage.setItem('foodresq_user', JSON.stringify(updated));
  };

  const logout = () => {
    localStorage.removeItem('foodresq_token');
    localStorage.removeItem('foodresq_user');
    sessionStorage.removeItem('foodresq_token');
    sessionStorage.removeItem('foodresq_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, sendOtp, verifyOtpCode, resetPassword, quickDemoLogin, adminLogin, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
