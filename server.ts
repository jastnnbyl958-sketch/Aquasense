import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createAuthService } from './serverAuth.ts';
import type { AuthUserPublic } from './serverAuth.ts';

interface AuthenticatedRequest extends Request {
  authUser?: AuthUserPublic;
  authToken?: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');

const authService = createAuthService({
  envAdminPasscode: process.env.AQUASENSE_ADMIN_PASSCODE,
  envAdminEmail: process.env.AQUASENSE_ADMIN_EMAIL,
  sessionSecret: process.env.SESSION_SECRET,
});

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return undefined;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return undefined;
  return parts[1]?.trim();
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req);
  const user = authService.verifyToken(token);
  if (!user || !token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.authUser = user;
  req.authToken = token;
  next();
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/auth/status', (_req, res) => {
    res.json(authService.getStatus());
  });

  app.post('/api/auth/claim-admin', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
    const result = authService.claimAdmin(username, password, email);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    authService.appendAudit({
      username: result.user.username,
      action: 'ADMIN_CLAIMED',
      facilityId: 'MAIN',
      detail: 'Initial administrator account configured',
    });
    res.status(201).json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/register', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
    const result = authService.registerOperator(username, password, email);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    authService.appendAudit({
      username: result.user.username,
      action: 'OPERATOR_REGISTERED',
      facilityId: 'MAIN',
      detail: 'New operator account created',
    });
    res.status(201).json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/login', (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rateKey = req.ip || 'client';
    const result = authService.login(username, password, rateKey);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    authService.appendAudit({
      username: result.user.username,
      action: 'LOGIN',
      facilityId: 'MAIN',
      detail: 'Operator authenticated session',
    });
    res.json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const rateKey = req.ip || 'client';
    const result = authService.requestPasswordReset(email, rateKey);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.delivered && result.simulatedEmail) {
      authService.appendAudit({
        username: result.simulatedEmail.username,
        action: 'RECOVERY_DISPATCHED',
        facilityId: 'MAIN',
        detail: `Simulated recovery token issued to ${result.simulatedEmail.to}`,
      });
    }
    res.json({
      delivered: result.delivered,
      message: result.message,
      simulatedEmail: result.simulatedEmail,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const rateKey = req.ip || 'client';
    const result = authService.resetPasswordWithToken(
      email,
      token,
      newPassword,
      rateKey,
    );
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    authService.appendAudit({
      username: result.user.username,
      action: 'PASSWORD_RESTORED',
      facilityId: 'MAIN',
      detail: 'Account access restored via recovery token',
    });
    res.json({ token: result.token, user: result.user });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser) {
      authService.appendAudit({
        username: req.authUser.username,
        action: 'LOGOUT',
        facilityId: 'MAIN',
        detail: 'Session signed out',
      });
    }
    authService.revokeToken(req.authToken);
    res.json({ ok: true });
  });

  app.get('/api/telemetry/audit', requireAuth, (_req, res) => {
    res.json({ entries: authService.listAudits() });
  });

  app.post('/api/telemetry/audit', requireAuth, (req: AuthenticatedRequest, res) => {
    const action = typeof req.body?.action === 'string' ? req.body.action : 'EVENT';
    const facilityId =
      typeof req.body?.facilityId === 'string' ? req.body.facilityId : 'house';
    const detail = typeof req.body?.detail === 'string' ? req.body.detail : '';
    const entry = authService.appendAudit({
      username: req.authUser?.username ?? 'operator',
      action,
      facilityId,
      detail,
    });
    res.status(201).json({ entry });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AQUASENSE server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AQUASENSE server:', err);
  process.exit(1);
});
