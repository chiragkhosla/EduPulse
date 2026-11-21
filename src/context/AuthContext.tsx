import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../services/apiClient';
import type { AuthSession, UserRole } from '../types';

interface AuthContextValue {
  session: AuthSession | null;
  initializing: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
  }) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'edupulse_jwt_token';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveStoredToken(token: string | null) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [initializing, setInitializing] = useState<boolean>(() => Boolean(readStoredToken()));

  useEffect(() => {
    const token = readStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }

    const controller = new AbortController();
    authApi
      .me(token, controller.signal)
      .then(({ user }) => {
        setSession({ user, accessToken: token });
      })
      .catch(() => {
        saveStoredToken(null);
        setSession(null);
      })
      .finally(() => {
        setInitializing(false);
      });

    return () => controller.abort();
  }, []);

  const login = async (email: string, password: string) => {
    const result = await authApi.login({ email, password });
    saveStoredToken(result.token);
    setSession({
      user: result.user,
      accessToken: result.token,
    });
  };

  const register = async (input: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    department?: string;
  }) => {
    const result = await authApi.register(input);
    saveStoredToken(result.token);
    setSession({
      user: result.user,
      accessToken: result.token,
    });
  };

  const logout = () => {
    saveStoredToken(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        initializing,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
