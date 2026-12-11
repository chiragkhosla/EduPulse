import { createContext, useContext, useEffect, useState } from "react";
import { authApi } from "../services/apiClient";
const AuthContext = createContext(void 0);
const TOKEN_STORAGE_KEY = "edupulse_jwt_token";
function readStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}
function saveStoredToken(token) {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
  }
}
function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [initializing, setInitializing] = useState(() => Boolean(readStoredToken()));
  useEffect(() => {
    const token = readStoredToken();
    if (!token) {
      setInitializing(false);
      return;
    }
    const controller = new AbortController();
    authApi.me(token, controller.signal).then(({ user }) => {
      setSession({ user, accessToken: token });
    }).catch(() => {
      saveStoredToken(null);
      setSession(null);
    }).finally(() => {
      setInitializing(false);
    });
    return () => controller.abort();
  }, []);
  const login = async (email, password) => {
    const result = await authApi.login({ email, password });
    saveStoredToken(result.token);
    setSession({
      user: result.user,
      accessToken: result.token
    });
  };
  const register = async (input) => {
    const result = await authApi.register(input);
    saveStoredToken(result.token);
    setSession({
      user: result.user,
      accessToken: result.token
    });
  };
  const logout = () => {
    saveStoredToken(null);
    setSession(null);
  };
  return <AuthContext.Provider
    value={{
      session,
      initializing,
      login,
      register,
      logout
    }}
  >
      {children}
    </AuthContext.Provider>;
}
function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
export {
  AuthProvider,
  useAuth
};
