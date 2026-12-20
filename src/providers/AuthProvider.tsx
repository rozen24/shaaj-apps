import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchAdminProfile, fetchEmployeeProfile, login as loginRequest, updateAdminProfile, updateEmployeeProfile } from "@/api/client";
import type { AuthTokens, Employee, UserRole } from "@/types";

const AUTH_STORAGE_KEY = "@shaaj/auth-state";

type Credentials = {
  email: string;
  password: string;
};

type AuthState = {
  role: UserRole | null;
  tokens: AuthTokens | null;
  profile: Employee | null;
};

type AuthContextValue = AuthState & {
  initializing: boolean;
  authLoading: boolean;
  error: string | null;
  isAuthenticated: boolean;
  login: (role: UserRole, credentials: Credentials) => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (payload: { fullName?: string; phone?: string; avatar?: { uri: string; name?: string; type?: string } | null; locationConsent?: boolean }) => Promise<void>;
  logout: () => Promise<void>;
};

type ApiError = Error & { status?: number; code?: string };

const defaultState: AuthState = {
  role: null,
  tokens: null,
  profile: null,
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(defaultState);
  const [initializing, setInitializing] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef<AuthState>(defaultState);
  const authEpochRef = useRef(0);

  const isAuthExpired = useCallback((error: unknown) => {
    if (!error || !(error instanceof Error)) {
      return false;
    }
    const apiError = error as ApiError;
    if (apiError.code === "AUTH_EXPIRED" || apiError.status === 401) {
      return true;
    }
    const message = apiError.message.toLowerCase();
    return message.includes("invalid or expired token") || message.includes("unauthorized");
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const saved = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as AuthState;
          setState(parsed);
        }
      } catch (storageError) {
        console.warn("Unable to hydrate auth state", storageError);
      } finally {
        setInitializing(false);
      }
    };

    void bootstrap();
  }, []);

  const persistState = useCallback(async (next: AuthState) => {
    setState(next);
    if (!next.tokens) {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
  }, []);

  const logout = useCallback(async () => {
    // Bump epoch to cancel any in-flight login/refreshProfile writes.
    authEpochRef.current += 1;
    setError(null);
    await persistState(defaultState);
  }, [persistState]);

  const refreshProfile = useCallback(async () => {
    const token = stateRef.current.tokens?.accessToken;
    const role = stateRef.current.role;
    const epochAtStart = authEpochRef.current;

    if (!token || !role) {
      return;
    }
    try {
      const profile =
        role === "admin" ? await fetchAdminProfile(token) : await fetchEmployeeProfile(token);

      // If the user logged out / logged in again while this request was in-flight, ignore it.
      if (authEpochRef.current !== epochAtStart) {
        return;
      }
      if (stateRef.current.tokens?.accessToken !== token || stateRef.current.role !== role) {
        return;
      }

      await persistState({ ...stateRef.current, profile });
    } catch (profileError) {
      if (isAuthExpired(profileError)) {
        await logout();
        return;
      }
      console.warn("Unable to refresh profile", profileError);
    }
  }, [isAuthExpired, logout, persistState]);

  const login = useCallback(
    async (role: UserRole, credentials: Credentials) => {
      setAuthLoading(true);
      setError(null);
      const epochAtStart = ++authEpochRef.current;
      try {
        const response = await loginRequest(role, credentials);

        if (authEpochRef.current !== epochAtStart) {
          return;
        }

        await persistState({
          role: response.role,
          tokens: response.tokens,
          profile: response.profile,
        });
        // Ensure we hydrate avatar/phone/locationConsent from the authoritative /me endpoint.
        if (response.tokens?.accessToken) {
          const profile =
            response.role === "admin" ? await fetchAdminProfile(response.tokens.accessToken) : await fetchEmployeeProfile(response.tokens.accessToken);

          if (authEpochRef.current !== epochAtStart) {
            return;
          }

          await persistState({ role: response.role, tokens: response.tokens, profile });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to log in";
        setError(message);
        throw err;
      } finally {
        setAuthLoading(false);
      }
    },
    [persistState]
  );

  const updateProfile = useCallback(
    async (payload: { fullName?: string; phone?: string; avatar?: { uri: string; name?: string; type?: string } | null; locationConsent?: boolean }) => {
      if (!state.tokens?.accessToken || !state.role) {
        throw new Error("Not authenticated");
      }
      setAuthLoading(true);
      setError(null);
      try {
        const nextProfile =
          state.role === "admin"
            ? await updateAdminProfile(state.tokens.accessToken, {
                name: payload.fullName,
                phone: payload.phone ?? "",
                avatar: payload.avatar ?? null,
              })
            : await updateEmployeeProfile(state.tokens.accessToken, {
                fullName: payload.fullName,
                phone: payload.phone,
                locationConsent: payload.locationConsent,
              });

        await persistState({ ...state, profile: nextProfile });
      } catch (err) {
        if (isAuthExpired(err)) {
          const message = "Session expired. Please sign in again.";
          setError(message);
          await logout();
          throw new Error(message);
        }
        const message = err instanceof Error ? err.message : "Unable to update profile";
        setError(message);
        throw err;
      } finally {
        setAuthLoading(false);
      }
    },
    [isAuthExpired, logout, persistState, state]
  );

  useEffect(() => {
    if (!initializing && state.tokens?.accessToken && state.role) {
      void refreshProfile();
    }
  }, [initializing, refreshProfile, state.role, state.tokens?.accessToken]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      initializing,
      authLoading,
      error,
      isAuthenticated: Boolean(state.tokens && state.role),
      login,
      refreshProfile,
      updateProfile,
      logout,
    }),
    [state, initializing, authLoading, error, login, refreshProfile, updateProfile, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
