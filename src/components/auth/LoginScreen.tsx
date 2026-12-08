import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  Palette,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth, type SimulatedRecoveryEmail } from '../../context/AuthContext';
import { useSimulation } from '../../context/SimulationContext';
import { THEME_LIST } from '../themes/themes';
import { AquaSenseLogo } from '../ui/SharedUI';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function LoginScreen() {
  const {
    initialized,
    loadingStatus,
    envPasscodeConfigured,
    claimAdmin,
    registerOperator,
    login,
    requestPasswordReset,
    resetPasswordWithToken,
  } = useAuth();
  const { themeId, setThemeId } = useSimulation();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password flow state
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryToken, setRecoveryToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'verify'>('request');
  const [simulatedEmail, setSimulatedEmail] =
    useState<SimulatedRecoveryEmail | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFirstRunSetup = !loadingStatus && !initialized;

  const switchMode = (nextMode: 'login' | 'register' | 'forgot') => {
    setMode(nextMode);
    setError(null);
    setRecoveryNotice(null);
    if (nextMode !== 'forgot') {
      setForgotStep('request');
      setSimulatedEmail(null);
      setRecoveryToken('');
      setNewPassword('');
      setConfirmNewPassword('');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUser = username.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedUser.length < 2) {
      setError('Enter a username (at least 2 characters).');
      return;
    }
    if ((isFirstRunSetup || mode === 'register') && !EMAIL_PATTERN.test(trimmedEmail)) {
      setError('Enter a valid email address (e.g. operator@aquasense.io).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if ((isFirstRunSetup || mode === 'register') && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    let err: string | null = null;
    if (isFirstRunSetup) {
      err = await claimAdmin(trimmedUser, password, trimmedEmail);
    } else if (mode === 'register') {
      err = await registerOperator(trimmedUser, password, trimmedEmail);
    } else {
      err = await login(trimmedUser, password);
    }
    setSubmitting(false);

    if (err) {
      setError(err);
    }
  };

  const handleRequestToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRecoveryNotice(null);

    const trimmed = recoveryEmail.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setError('Enter the registered email address for your account.');
      return;
    }

    setSubmitting(true);
    const res = await requestPasswordReset(trimmed);
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? 'Unable to dispatch recovery token.');
      return;
    }

    if (res.delivered && res.simulatedEmail) {
      setSimulatedEmail(res.simulatedEmail);
      setForgotStep('verify');
      setRecoveryToken('');
      setNewPassword('');
      setConfirmNewPassword('');
    } else {
      setSimulatedEmail(null);
      setRecoveryNotice(
        res.message ??
          'No registered account matches that email address in this session.',
      );
    }
  };

  const handleRestoreAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = recoveryEmail.trim().toLowerCase();
    const trimmedToken = recoveryToken.trim().toUpperCase();

    if (trimmedToken.length < 6) {
      setError('Enter the recovery token from the simulated email.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSubmitting(true);
    const err = await resetPasswordWithToken(trimmedEmail, trimmedToken, newPassword);
    setSubmitting(false);

    if (err) {
      setError(err);
    }
  };

  return (
    <div
      data-testid="login-screen"
      className="min-h-screen w-screen flex flex-col items-center justify-center p-4 overflow-y-auto"
      style={{
        backgroundColor: 'var(--aqua-bg-primary)',
        color: 'var(--aqua-text-primary)',
      }}
    >
      {/* Top quick theme bar */}
      <div className="mb-5 flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-2xl border border-[var(--aqua-border)] bg-[var(--aqua-bg-secondary)] shadow-md">
        <Palette className="w-3.5 h-3.5 text-[var(--aqua-cyan)] mr-1" />
        {THEME_LIST.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setThemeId(t.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition-colors ${
              themeId === t.id
                ? 'bg-[var(--aqua-cyan)] text-[#07111F]'
                : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/30"
              style={{ backgroundColor: t.accent }}
            />
            <span>{t.shortName}</span>
          </button>
        ))}
      </div>

      <div className="w-full max-w-md rounded-3xl border border-[var(--aqua-border)] bg-[var(--aqua-bg-secondary)] p-6 sm:p-7 shadow-2xl space-y-5">
        {/* Brand Header */}
        <div className="flex items-center gap-3.5">
          <AquaSenseLogo className="w-11 h-11 shrink-0" />
          <div>
            <h1 className="text-xl font-display font-extrabold tracking-tight text-[var(--aqua-text-primary)]">
              AQUASENSE
            </h1>
            <p className="text-xs font-mono text-[var(--aqua-cyan)]">
              3D Digital Twin &amp; Sensor Telemetry Console
            </p>
          </div>
        </div>

        {/* Mode Banner / Switcher */}
        {loadingStatus ? (
          <div className="rounded-xl border border-[var(--aqua-border)] bg-[var(--aqua-panel)] px-3.5 py-2.5 text-xs font-mono text-[var(--aqua-text-secondary)]">
            Checking access state...
          </div>
        ) : isFirstRunSetup ? (
          <div className="rounded-2xl border border-[var(--aqua-cyan)]/45 bg-[var(--aqua-panel)] p-3.5 flex items-start gap-2.5">
            <KeyRound className="w-4 h-4 text-[var(--aqua-cyan)] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-[var(--aqua-text-primary)]">
                First-Run Admin Setup
              </div>
              <div className="text-[var(--aqua-text-secondary)] mt-0.5">
                Create the administrator username, recovery email, and passcode to lock and enter the simulation console.
              </div>
            </div>
          </div>
        ) : mode === 'forgot' ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--aqua-border)] bg-[var(--aqua-surface)] px-3 py-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--aqua-text-primary)]">
              <Mail className="w-4 h-4 text-[var(--aqua-cyan)]" />
              <span>Account Access Restoration</span>
            </div>
            <button
              type="button"
              data-testid="forgot-back-btn"
              onClick={() => switchMode('login')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--aqua-cyan)] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)]">
            <button
              type="button"
              data-testid="auth-mode-login"
              onClick={() => switchMode('login')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)] border border-[var(--aqua-cyan)]/40'
                  : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
            <button
              type="button"
              data-testid="auth-mode-register"
              onClick={() => switchMode('register')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-[var(--aqua-panel)] text-[var(--aqua-cyan)] border border-[var(--aqua-cyan)]/40'
                  : 'text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Operator</span>
            </button>
          </div>
        )}

        {/* Forgot Password Flow */}
        {!loadingStatus && !isFirstRunSetup && mode === 'forgot' ? (
          forgotStep === 'request' ? (
            <form onSubmit={handleRequestToken} className="space-y-3.5">
              <p className="text-xs text-[var(--aqua-text-secondary)] leading-relaxed">
                Enter your registered email address to dispatch a simulated single-use recovery token and restore account access.
              </p>

              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  Registered Email Address
                </label>
                <input
                  id="forgot-email"
                  data-testid="forgot-email-input"
                  type="email"
                  autoComplete="email"
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="operator@aquasense.io"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
              </div>

              {recoveryNotice && (
                <div
                  data-testid="forgot-not-found-box"
                  className="rounded-xl border border-[var(--aqua-amber)]/50 bg-[var(--aqua-amber)]/10 p-3 text-xs space-y-2"
                >
                  <p className="text-[var(--aqua-text-primary)] leading-relaxed">
                    {recoveryNotice}
                  </p>
                  {envPasscodeConfigured && (
                    <p className="text-[var(--aqua-text-secondary)] leading-relaxed">
                      Built-in administrator username is <span className="font-mono text-[var(--aqua-cyan)]">admin</span> (configured via environment secret).
                    </p>
                  )}
                  <button
                    type="button"
                    data-testid="forgot-create-with-email-btn"
                    onClick={() => {
                      setEmail(recoveryEmail.trim().toLowerCase());
                      switchMode('register');
                    }}
                    className="w-full min-h-[36px] rounded-lg border border-[var(--aqua-cyan)]/50 bg-[var(--aqua-surface)] text-[var(--aqua-cyan)] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--aqua-cyan)]/10 transition-colors"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Create Operator with This Email</span>
                  </button>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  data-testid="auth-error-box"
                  className="rounded-xl border border-[var(--aqua-red)]/55 bg-[var(--aqua-red)]/12 px-3 py-2 text-xs text-[var(--aqua-red)] font-medium"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                data-testid="forgot-send-btn"
                className="w-full min-h-[46px] rounded-xl bg-[var(--aqua-cyan)] text-[#07111F] font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Dispatching Token...' : 'Send Recovery Token'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleRestoreAccess} className="space-y-3.5">
              {/* Simulated Email Dispatch Preview */}
              {simulatedEmail && (
                <div
                  data-testid="simulated-email-inbox"
                  className="rounded-2xl border border-[var(--aqua-cyan)]/45 bg-[var(--aqua-panel)] p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--aqua-green)] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Simulated Email Dispatched</span>
                    </span>
                    <span className="font-mono text-[10px] text-[var(--aqua-text-secondary)]">
                      Expires {simulatedEmail.expiresInMinutes}m
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] border-t border-[var(--aqua-border)] pt-2">
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--aqua-text-secondary)]">To:</span>
                      <span className="font-mono text-[var(--aqua-text-primary)] truncate">
                        {simulatedEmail.to}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--aqua-text-secondary)]">Username:</span>
                      <span
                        data-testid="simulated-email-username"
                        className="font-mono font-semibold text-[var(--aqua-cyan)]"
                      >
                        {simulatedEmail.username}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] px-3 py-2">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[var(--aqua-text-secondary)]">
                        Recovery Token
                      </div>
                      <div
                        data-testid="simulated-email-token"
                        className="font-mono text-sm font-bold tracking-wider text-[var(--aqua-text-primary)] select-all"
                      >
                        {simulatedEmail.token}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="use-simulated-token-btn"
                      onClick={() => {
                        setRecoveryToken(simulatedEmail.token);
                        setError(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--aqua-cyan)]/15 border border-[var(--aqua-cyan)]/50 text-[var(--aqua-cyan)] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[var(--aqua-cyan)]/25 transition-colors"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Use Token</span>
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="forgot-token"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  Recovery Token
                </label>
                <input
                  id="forgot-token"
                  data-testid="forgot-token-input"
                  type="text"
                  autoComplete="one-time-code"
                  value={recoveryToken}
                  onChange={(e) => setRecoveryToken(e.target.value)}
                  placeholder="AQ-XXXXXXXX"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 font-mono text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
              </div>

              <div>
                <label
                  htmlFor="forgot-new-password"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="forgot-new-password"
                    data-testid="forgot-new-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 6 characters"
                    className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none pl-3.5 pr-11 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="forgot-confirm-password"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  Confirm New Password
                </label>
                <input
                  id="forgot-confirm-password"
                  data-testid="forgot-confirm-password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  data-testid="auth-error-box"
                  className="rounded-xl border border-[var(--aqua-red)]/55 bg-[var(--aqua-red)]/12 px-3 py-2 text-xs text-[var(--aqua-red)] font-medium"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                data-testid="forgot-restore-btn"
                className="w-full min-h-[46px] rounded-xl bg-[var(--aqua-cyan)] text-[#07111F] font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {submitting ? 'Restoring Access...' : 'Restore Access & Sign In'}
                </span>
              </button>

              <div className="flex justify-center">
                <button
                  type="button"
                  data-testid="forgot-resend-btn"
                  onClick={() => {
                    setForgotStep('request');
                    setError(null);
                  }}
                  className="text-[11px] font-medium text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-cyan)]"
                >
                  Use a different email or request new token
                </button>
              </div>
            </form>
          )
        ) : (
          /* Standard Sign In / Create Operator / First-Run Form */
          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="auth-username"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
              >
                {isFirstRunSetup ? 'Admin Username' : 'Username'}
              </label>
              <input
                id="auth-username"
                data-testid="auth-username-input"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={envPasscodeConfigured && mode === 'login' ? 'admin' : 'operator_01'}
                className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
              />
            </div>

            {(isFirstRunSetup || mode === 'register') && (
              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  Recovery Email Address
                </label>
                <input
                  id="auth-email"
                  data-testid="auth-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@aquasense.io"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  data-testid="auth-password-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={
                    isFirstRunSetup || mode === 'register'
                      ? 'new-password'
                      : 'current-password'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none pl-3.5 pr-11 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[var(--aqua-text-secondary)] hover:text-[var(--aqua-text-primary)]"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {!loadingStatus && !isFirstRunSetup && mode === 'login' && (
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="auth-forgot-toggle"
                  onClick={() => switchMode('forgot')}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--aqua-cyan)] hover:underline"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Forgot Password?</span>
                </button>
              </div>
            )}

            {(isFirstRunSetup || mode === 'register') && (
              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-[11px] font-mono uppercase tracking-wider text-[var(--aqua-text-secondary)] mb-1.5"
                >
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  data-testid="auth-confirm-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] rounded-xl bg-[var(--aqua-surface)] border border-[var(--aqua-border)] focus:border-[var(--aqua-cyan)] focus:outline-none px-3.5 text-sm text-[var(--aqua-text-primary)] placeholder:text-[var(--aqua-text-secondary)]/60"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                data-testid="auth-error-box"
                className="rounded-xl border border-[var(--aqua-red)]/55 bg-[var(--aqua-red)]/12 px-3 py-2 text-xs text-[var(--aqua-red)] font-medium"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || loadingStatus}
              data-testid="auth-submit-btn"
              className="w-full min-h-[46px] rounded-xl bg-[var(--aqua-cyan)] text-[#07111F] font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              <Lock className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Authenticating...'
                  : isFirstRunSetup
                    ? 'Initialize & Enter Digital Twin'
                    : mode === 'register'
                      ? 'Create Account & Enter'
                      : 'Unlock Digital Twin'}
              </span>
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-[var(--aqua-border)] flex items-center justify-between text-[11px] font-mono text-[var(--aqua-text-secondary)]">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--aqua-green)]" />
            <span>Password-Protected Session</span>
          </span>
          <span>Phone &amp; Laptop Modes</span>
        </div>
      </div>
    </div>
  );
}
