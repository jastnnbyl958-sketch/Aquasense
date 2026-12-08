import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

export interface AuthenticatedUser {
  username: string;
  email?: string;
  role: 'admin' | 'operator';
  createdAt: string;
}

export interface SimulatedRecoveryEmail {
  to: string;
  username: string;
  subject: string;
  token: string;
  expiresInMinutes: number;
  sentAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  username: string;
  action: string;
  facilityId: string;
  detail: string;
}

export interface ForgotPasswordResult {
  ok: boolean;
  delivered?: boolean;
  message?: string;
  simulatedEmail?: SimulatedRecoveryEmail;
  error?: string;
}

interface AuthContextValue {
  user: AuthenticatedUser | null;
  token: string | null;
  initialized: boolean;
  loadingStatus: boolean;
  envPasscodeConfigured: boolean;
  auditLogs: AuditLogEntry[];
  claimAdmin: (username: string, password: string, email: string) => Promise<string | null>;
  registerOperator: (
    username: string,
    password: string,
    email: string,
  ) => Promise<string | null>;
  login: (username: string, password: string) => Promise<string | null>;
  requestPasswordReset: (email: string) => Promise<ForgotPasswordResult>;
  resetPasswordWithToken: (
    email: string,
    recoveryToken: string,
    newPassword: string,
  ) => Promise<string | null>;
  logout: () => Promise<void>;
  recordAudit: (action: string, facilityId: string, detail: string) => Promise<void>;
  refreshAuditLogs: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [initialized, setInitialized] = useState<boolean>(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState<boolean>(false);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as {
          initialized: boolean;
          envPasscodeConfigured: boolean;
        };
        setInitialized(Boolean(data.initialized));
        setEnvPasscodeConfigured(Boolean(data.envPasscodeConfigured));
      }
    } catch {
      // keep safe default state
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  const refreshAuditLogs = useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? token;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/telemetry/audit', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (res.ok) {
        const data = (await res.json()) as { entries: AuditLogEntry[] };
        setAuditLogs(data.entries ?? []);
      }
    } catch {
      // ignore transient network error
    }
  }, [token]);

  const claimAdmin = useCallback(
    async (username: string, password: string, email: string): Promise<string | null> => {
      try {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, email }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthenticatedUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          return data.error ?? 'Unable to complete initial setup.';
        }
        setToken(data.token);
        setUser(data.user);
        setInitialized(true);
        void refreshAuditLogs(data.token);
        return null;
      } catch {
        return 'Network error while reaching authentication server.';
      }
    },
    [refreshAuditLogs],
  );

  const registerOperator = useCallback(
    async (username: string, password: string, email: string): Promise<string | null> => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password, email }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthenticatedUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          return data.error ?? 'Unable to create operator account.';
        }
        setToken(data.token);
        setUser(data.user);
        setInitialized(true);
        void refreshAuditLogs(data.token);
        return null;
      } catch {
        return 'Network error while creating account.';
      }
    },
    [refreshAuditLogs],
  );

  const login = useCallback(
    async (username: string, password: string): Promise<string | null> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthenticatedUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          return data.error ?? 'Invalid username or password.';
        }
        setToken(data.token);
        setUser(data.user);
        void refreshAuditLogs(data.token);
        return null;
      } catch {
        return 'Network error while signing in.';
      }
    },
    [refreshAuditLogs],
  );

  const requestPasswordReset = useCallback(
    async (email: string): Promise<ForgotPasswordResult> => {
      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const data = (await res.json()) as {
          delivered?: boolean;
          message?: string;
          simulatedEmail?: SimulatedRecoveryEmail;
          error?: string;
        };
        if (!res.ok) {
          return {
            ok: false,
            error: data.error ?? 'Unable to process recovery request.',
          };
        }
        return {
          ok: true,
          delivered: Boolean(data.delivered),
          message: data.message,
          simulatedEmail: data.simulatedEmail,
        };
      } catch {
        return {
          ok: false,
          error: 'Network error while dispatching recovery token.',
        };
      }
    },
    [],
  );

  const resetPasswordWithToken = useCallback(
    async (
      email: string,
      recoveryToken: string,
      newPassword: string,
    ): Promise<string | null> => {
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, token: recoveryToken, newPassword }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthenticatedUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          return data.error ?? 'Unable to restore account access.';
        }
        setToken(data.token);
        setUser(data.user);
        void refreshAuditLogs(data.token);
        return null;
      } catch {
        return 'Network error while restoring account access.';
      }
    },
    [refreshAuditLogs],
  );

  const logout = useCallback(async () => {
    const activeToken = token;
    setToken(null);
    setUser(null);
    setAuditLogs([]);
    if (activeToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // already cleared locally
      }
    }
    void fetchStatus();
  }, [token, fetchStatus]);

  const recordAudit = useCallback(
    async (action: string, facilityId: string, detail: string) => {
      if (!token) return;
      try {
        const res = await fetch('/api/telemetry/audit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action, facilityId, detail }),
        });
        if (res.ok) {
          const data = (await res.json()) as { entry?: AuditLogEntry };
          if (data.entry) {
            setAuditLogs((prev) => [data.entry!, ...prev].slice(0, 50));
          }
        }
      } catch {
        // ignore transient error
      }
    },
    [token],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        initialized,
        loadingStatus,
        envPasscodeConfigured,
        auditLogs,
        claimAdmin,
        registerOperator,
        login,
        requestPasswordReset,
        resetPasswordWithToken,
        logout,
        recordAudit,
        refreshAuditLogs,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
