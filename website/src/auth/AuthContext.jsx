import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { authenticate, getCurrentUser, logout } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCurrentUser()
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch((error) => {
        if (error.status !== 401) {
          console.error("Could not restore the signed-in user:", error);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function signIn(path, values) {
    const result = await authenticate(path, values);
    setUser(result.user);
    return result;
  }

  async function signOut() {
    await logout();
    setUser(null);
  }

  const value = useMemo(
    () => ({ user, loading, signIn, signOut }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return context;
}
