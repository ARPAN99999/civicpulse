import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, {
  refreshSession,
  setAccessToken,
  setOnAuthFailure,
} from '../lib/api.js';

const AuthContext = createContext(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}

const PUBLIC_REQUEST = { skipAuthRefresh: true };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [initializing, setInitializing] = useState(true);

  // Restore the session on page load using the HttpOnly refresh cookie.
  useEffect(() => {
    let active = true;
    setOnAuthFailure(() => {
      setAccessToken(null);
      setUser(null);
    });

    refreshSession()
      .then((data) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const response = await api.post(
      '/auth/login/',
      { email: email.trim(), password },
      PUBLIC_REQUEST,
    );
    setAccessToken(response.data.access);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const response = await api.post('/auth/register/', payload, PUBLIC_REQUEST);
    setAccessToken(response.data.access);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout/', {}, PUBLIC_REQUEST);
    } catch {
      // Even if the server call fails (e.g. offline), clear local auth state.
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const response = await api.patch('/auth/me/', payload);
    setUser(response.data);
    return response.data;
  }, []);

  const changePassword = useCallback(async (payload) => {
    await api.post('/auth/change-password/', payload);
    // The backend blacklists refresh tokens and clears the cookie.
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const response = await api.get('/auth/me/');
    setUser(response.data);
    return response.data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      role: user?.role || null,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
      updateProfile,
      changePassword,
      refreshUser,
    }),
    [user, initializing, login, register, logout, updateProfile, changePassword, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
