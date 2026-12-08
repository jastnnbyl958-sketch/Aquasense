import crypto from 'node:crypto';

export type UserRole = 'admin' | 'operator';

export interface AuthUserPublic {
  username: string;
  email?: string;
  role: UserRole;
  createdAt: string;
}

interface StoredUserRecord {
  username: string;
  email?: string;
  role: UserRole;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface SessionRecord {
  tokenHash: string;
  username: string;
  role: UserRole;
  expiresAtMs: number;
}

interface RecoveryTokenRecord {
  tokenHash: string;
  email: string;
  username: string;
  expiresAtMs: number;
  failedAttempts: number;
}

export interface SimulatedRecoveryEmail {
  to: string;
  username: string;
  subject: string;
  token: string;
  expiresInMinutes: number;
  sentAt: string;
}

interface RateLimitEntry {
  failures: number;
  lockedUntilMs: number;
}

export interface AuthAuditEntry {
  id: string;
  timestamp: string;
  username: string;
  action: string;
  facilityId: string;
  detail: string;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const RECOVERY_TTL_MS = 10 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const MAX_RECOVERY_FAILURES = 5;
const LOCKOUT_MS = 60 * 1000;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmail(
  emailRaw: string,
): { ok: true; email: string } | { ok: false; error: string } {
  const email = normalizeEmail(emailRaw);
  if (
    email.length < 5 ||
    email.length > 120 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)
  ) {
    return {
      ok: false,
      error: 'Enter a valid email address (e.g. operator@aquasense.io).',
    };
  }
  return { ok: true, email };
}

export function validateCredentials(
  usernameRaw: string,
  password: string,
): { ok: true; username: string } | { ok: false; error: string } {
  const username = normalizeUsername(usernameRaw);
  if (!/^[a-z0-9._-]{2,32}$/.test(username)) {
    return {
      ok: false,
      error: 'Username must be 2-32 characters (letters, numbers, ., _, -).',
    };
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    return {
      ok: false,
      error: 'Password must be between 6 and 128 characters.',
    };
  }
  return { ok: true, username };
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHashHex: string,
): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createAuthService(options?: {
  envAdminPasscode?: string;
  envAdminEmail?: string;
  sessionSecret?: string;
}) {
  const users = new Map<string, StoredUserRecord>();
  const emailToUsername = new Map<string, string>();
  const sessions = new Map<string, SessionRecord>();
  const recoveryTokens = new Map<string, RecoveryTokenRecord>();
  const rateLimits = new Map<string, RateLimitEntry>();
  const recoveryRateLimits = new Map<string, RateLimitEntry>();
  const auditLogs: AuthAuditEntry[] = [];

  const sessionSecret =
    options?.sessionSecret && options.sessionSecret.length >= 16
      ? options.sessionSecret
      : crypto.randomBytes(32).toString('hex');

  const trimmedPasscode = options?.envAdminPasscode?.trim() ?? '';
  const trimmedAdminEmail = options?.envAdminEmail?.trim() ?? '';
  const validAdminEmail = trimmedAdminEmail ? validateEmail(trimmedAdminEmail) : null;
  let envPasscodeConfigured = false;
  if (trimmedPasscode.length >= 6) {
    const { salt, hash } = hashPassword(trimmedPasscode);
    const adminEmail = validAdminEmail?.ok ? validAdminEmail.email : undefined;
    users.set('admin', {
      username: 'admin',
      email: adminEmail,
      role: 'admin',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    });
    if (adminEmail) {
      emailToUsername.set(adminEmail, 'admin');
    }
    envPasscodeConfigured = true;
  }

  function signToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', sessionSecret)
      .update(rawToken)
      .digest('hex');
  }

  function issueSession(user: StoredUserRecord): {
    token: string;
    user: AuthUserPublic;
  } {
    const raw = crypto.randomBytes(32).toString('hex');
    const tokenHash = signToken(raw);
    sessions.set(tokenHash, {
      tokenHash,
      username: user.username,
      role: user.role,
      expiresAtMs: Date.now() + SESSION_TTL_MS,
    });
    return {
      token: raw,
      user: {
        username: user.username,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
    };
  }

  function revokeUserSessions(username: string): void {
    for (const [tokenHash, session] of sessions.entries()) {
      if (session.username === username) {
        sessions.delete(tokenHash);
      }
    }
  }

  function isInitialized(): boolean {
    return users.size > 0;
  }

  function getStatus(): { initialized: boolean; envPasscodeConfigured: boolean } {
    return {
      initialized: isInitialized(),
      envPasscodeConfigured,
    };
  }

  function claimAdmin(
    usernameRaw: string,
    password: string,
    emailRaw?: string,
  ):
    | { ok: true; token: string; user: AuthUserPublic }
    | { ok: false; status: number; error: string } {
    if (isInitialized()) {
      return {
        ok: false,
        status: 409,
        error: 'System already initialized. Please sign in.',
      };
    }
    const valid = validateCredentials(usernameRaw, password);
    if (!valid.ok) {
      return { ok: false, status: 400, error: valid.error };
    }
    let email: string | undefined;
    if (emailRaw !== undefined) {
      const emailCheck = validateEmail(emailRaw);
      if (!emailCheck.ok) {
        return { ok: false, status: 400, error: emailCheck.error };
      }
      email = emailCheck.email;
    }
    const { salt, hash } = hashPassword(password);
    const record: StoredUserRecord = {
      username: valid.username,
      email,
      role: 'admin',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    users.set(record.username, record);
    if (email) {
      emailToUsername.set(email, record.username);
    }
    return { ok: true, ...issueSession(record) };
  }

  function registerOperator(
    usernameRaw: string,
    password: string,
    emailRaw?: string,
  ):
    | { ok: true; token: string; user: AuthUserPublic }
    | { ok: false; status: number; error: string } {
    if (!isInitialized()) {
      return {
        ok: false,
        status: 400,
        error: 'Initial admin setup must be completed first.',
      };
    }
    const valid = validateCredentials(usernameRaw, password);
    if (!valid.ok) {
      return { ok: false, status: 400, error: valid.error };
    }
    let email: string | undefined;
    if (emailRaw !== undefined) {
      const emailCheck = validateEmail(emailRaw);
      if (!emailCheck.ok) {
        return { ok: false, status: 400, error: emailCheck.error };
      }
      if (emailToUsername.has(emailCheck.email)) {
        return {
          ok: false,
          status: 409,
          error: 'Email address is already registered.',
        };
      }
      email = emailCheck.email;
    }
    if (users.has(valid.username)) {
      return {
        ok: false,
        status: 409,
        error: 'Username is already registered.',
      };
    }
    const { salt, hash } = hashPassword(password);
    const record: StoredUserRecord = {
      username: valid.username,
      email,
      role: 'operator',
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    users.set(record.username, record);
    if (email) {
      emailToUsername.set(email, record.username);
    }
    return { ok: true, ...issueSession(record) };
  }

  function login(
    usernameRaw: string,
    password: string,
    rateKey = 'global',
  ):
    | { ok: true; token: string; user: AuthUserPublic }
    | { ok: false; status: number; error: string } {
    if (!isInitialized()) {
      return {
        ok: false,
        status: 400,
        error: 'No accounts configured yet. Complete initial setup first.',
      };
    }
    const username = normalizeUsername(usernameRaw);
    const compositeKey = `${rateKey}:${username}`;
    const now = Date.now();
    const limit = rateLimits.get(compositeKey);
    if (limit && limit.lockedUntilMs > now) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed attempts. Please wait a moment and try again.',
      };
    }

    const user = users.get(username);
    const ok =
      Boolean(user) &&
      typeof password === 'string' &&
      verifyPassword(password, user!.passwordSalt, user!.passwordHash);

    if (!ok || !user) {
      const nextFailures = (limit?.failures ?? 0) + 1;
      rateLimits.set(compositeKey, {
        failures: nextFailures,
        lockedUntilMs: nextFailures >= MAX_LOGIN_FAILURES ? now + LOCKOUT_MS : 0,
      });
      return {
        ok: false,
        status: 401,
        error: 'Invalid username or password.',
      };
    }

    rateLimits.delete(compositeKey);
    return { ok: true, ...issueSession(user) };
  }

  function verifyToken(rawToken: string | undefined): AuthUserPublic | null {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenHash = signToken(rawToken);
    const session = sessions.get(tokenHash);
    if (!session) return null;
    if (session.expiresAtMs <= Date.now()) {
      sessions.delete(tokenHash);
      return null;
    }
    const user = users.get(session.username);
    if (!user) return null;
    return {
      username: user.username,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
  }

  function revokeToken(rawToken: string | undefined): void {
    if (!rawToken) return;
    const tokenHash = signToken(rawToken);
    sessions.delete(tokenHash);
  }

  function requestPasswordReset(
    emailRaw: string,
    rateKey = 'global',
  ):
    | {
        ok: true;
        delivered: boolean;
        message: string;
        simulatedEmail?: SimulatedRecoveryEmail;
      }
    | { ok: false; status: number; error: string } {
    const emailCheck = validateEmail(emailRaw);
    if (!emailCheck.ok) {
      return { ok: false, status: 400, error: emailCheck.error };
    }

    const now = Date.now();
    const limitKey = `req:${rateKey}`;
    const limit = recoveryRateLimits.get(limitKey);
    if (limit && limit.lockedUntilMs > now) {
      return {
        ok: false,
        status: 429,
        error: 'Too many recovery requests. Please wait a moment and try again.',
      };
    }

    const nextCount = (limit?.failures ?? 0) + 1;
    recoveryRateLimits.set(limitKey, {
      failures: nextCount,
      lockedUntilMs: nextCount >= MAX_RECOVERY_FAILURES ? now + LOCKOUT_MS : 0,
    });

    const email = emailCheck.email;
    const username = emailToUsername.get(email);
    const user = username ? users.get(username) : undefined;

    if (!user) {
      return {
        ok: true,
        delivered: false,
        message:
          'No registered account matches that email address in this session. Verify the email or create a new operator account.',
      };
    }

    const rawToken = `AQ-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    recoveryTokens.set(email, {
      tokenHash: signToken(rawToken),
      email,
      username: user.username,
      expiresAtMs: now + RECOVERY_TTL_MS,
      failedAttempts: 0,
    });

    return {
      ok: true,
      delivered: true,
      message: `Simulated recovery token dispatched to ${email}.`,
      simulatedEmail: {
        to: email,
        username: user.username,
        subject: 'AQUASENSE — Account Access Restoration Token',
        token: rawToken,
        expiresInMinutes: Math.round(RECOVERY_TTL_MS / 60000),
        sentAt: new Date(now).toISOString(),
      },
    };
  }

  function resetPasswordWithToken(
    emailRaw: string,
    tokenRaw: string,
    newPassword: string,
    rateKey = 'global',
  ):
    | { ok: true; token: string; user: AuthUserPublic }
    | { ok: false; status: number; error: string } {
    const emailCheck = validateEmail(emailRaw);
    if (!emailCheck.ok) {
      return { ok: false, status: 400, error: emailCheck.error };
    }
    if (
      typeof newPassword !== 'string' ||
      newPassword.length < 6 ||
      newPassword.length > 128
    ) {
      return {
        ok: false,
        status: 400,
        error: 'New password must be between 6 and 128 characters.',
      };
    }

    const normalizedToken = tokenRaw.trim().toUpperCase();
    if (normalizedToken.length < 6) {
      return { ok: false, status: 400, error: 'Enter the recovery token sent to your email.' };
    }

    const email = emailCheck.email;
    const now = Date.now();
    const limitKey = `reset:${rateKey}:${email}`;
    const limit = recoveryRateLimits.get(limitKey);
    if (limit && limit.lockedUntilMs > now) {
      return {
        ok: false,
        status: 429,
        error: 'Too many failed recovery attempts. Please wait and try again.',
      };
    }

    const record = recoveryTokens.get(email);
    if (!record || record.expiresAtMs <= now) {
      recoveryTokens.delete(email);
      return {
        ok: false,
        status: 400,
        error: 'Recovery token is invalid or expired. Request a new token.',
      };
    }

    const presentedHash = Buffer.from(signToken(normalizedToken), 'hex');
    const expectedHash = Buffer.from(record.tokenHash, 'hex');
    const matches =
      presentedHash.length === expectedHash.length &&
      crypto.timingSafeEqual(presentedHash, expectedHash);

    if (!matches) {
      record.failedAttempts += 1;
      const nextFailures = (limit?.failures ?? 0) + 1;
      recoveryRateLimits.set(limitKey, {
        failures: nextFailures,
        lockedUntilMs: nextFailures >= MAX_RECOVERY_FAILURES ? now + LOCKOUT_MS : 0,
      });
      if (record.failedAttempts >= MAX_RECOVERY_FAILURES) {
        recoveryTokens.delete(email);
      }
      return {
        ok: false,
        status: 401,
        error: 'Invalid recovery token. Check the simulated email and try again.',
      };
    }

    const user = users.get(record.username);
    if (!user) {
      recoveryTokens.delete(email);
      return { ok: false, status: 404, error: 'Account no longer exists.' };
    }

    // Consume single-use token, update salted hash, and revoke prior sessions
    recoveryTokens.delete(email);
    recoveryRateLimits.delete(limitKey);
    const { salt, hash } = hashPassword(newPassword);
    user.passwordSalt = salt;
    user.passwordHash = hash;
    revokeUserSessions(user.username);

    return { ok: true, ...issueSession(user) };
  }

  function appendAudit(entry: Omit<AuthAuditEntry, 'id' | 'timestamp'>): AuthAuditEntry {
    const rec: AuthAuditEntry = {
      id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      timestamp: new Date().toISOString(),
      username: entry.username,
      action: entry.action.slice(0, 64),
      facilityId: entry.facilityId.slice(0, 24),
      detail: entry.detail.slice(0, 160),
    };
    auditLogs.unshift(rec);
    if (auditLogs.length > 50) auditLogs.length = 50;
    return rec;
  }

  function listAudits(): AuthAuditEntry[] {
    return [...auditLogs];
  }

  return {
    getStatus,
    claimAdmin,
    registerOperator,
    login,
    verifyToken,
    revokeToken,
    requestPasswordReset,
    resetPasswordWithToken,
    appendAudit,
    listAudits,
  };
}
