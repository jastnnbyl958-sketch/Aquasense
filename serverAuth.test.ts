import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthService, hashPassword, verifyPassword } from './serverAuth.ts';

test('scrypt password hashing and timing-safe verification', () => {
  const { salt, hash } = hashPassword('Aquasense!2026');
  assert.ok(salt.length === 32);
  assert.ok(hash.length === 128);
  assert.equal(verifyPassword('Aquasense!2026', salt, hash), true);
  assert.equal(verifyPassword('WrongPasscode', salt, hash), false);
});

test('first-run claim-admin initializes once and locks subsequent claim calls', () => {
  const auth = createAuthService();
  assert.equal(auth.getStatus().initialized, false);

  const first = auth.claimAdmin('ChiefEngineer', 'StrongPass99');
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.user.username, 'chiefengineer');
    assert.equal(first.user.role, 'admin');
    assert.ok(first.token.length >= 32);
    assert.equal(auth.verifyToken(first.token)?.username, 'chiefengineer');
  }

  assert.equal(auth.getStatus().initialized, true);
  const second = auth.claimAdmin('attacker', 'AnotherPass99');
  assert.equal(second.ok, false);
  if (!second.ok) {
    assert.equal(second.status, 409);
  }
});

test('register operator, reject bad login, enforce rate limit, and revoke session on logout', () => {
  const auth = createAuthService({ envAdminPasscode: 'AdminSecret2026' });
  assert.equal(auth.getStatus().initialized, true);
  assert.equal(auth.getStatus().envPasscodeConfigured, true);

  const reg = auth.registerOperator('operator_one', 'OpPass2026!');
  assert.equal(reg.ok, true);

  const bad1 = auth.login('operator_one', 'wrong1', '127.0.0.1');
  assert.equal(bad1.ok, false);
  for (let i = 0; i < 4; i++) {
    auth.login('operator_one', `wrong-${i}`, '127.0.0.1');
  }
  const locked = auth.login('operator_one', 'OpPass2026!', '127.0.0.1');
  assert.equal(locked.ok, false);
  if (!locked.ok) {
    assert.equal(locked.status, 429);
  }

  // Admin login on separate account still works cleanly
  const adminOk = auth.login('admin', 'AdminSecret2026', '127.0.0.1');
  assert.equal(adminOk.ok, true);
  if (adminOk.ok) {
    assert.equal(auth.verifyToken(adminOk.token)?.role, 'admin');
    auth.revokeToken(adminOk.token);
    assert.equal(auth.verifyToken(adminOk.token), null);
  }
});

test('email registration, duplicate rejection, and simulated forgot-password restoration', () => {
  const auth = createAuthService({ envAdminPasscode: 'AdminSecret2026' });

  const invalidEmail = auth.registerOperator('ops_bad', 'Pass2026!', 'not-an-email');
  assert.equal(invalidEmail.ok, false);
  if (!invalidEmail.ok) assert.equal(invalidEmail.status, 400);

  const reg = auth.registerOperator(
    'ops_water',
    'OldPass2026!',
    'Ops.Water@AquaSense.io',
  );
  assert.equal(reg.ok, true);
  let oldSessionToken = '';
  if (reg.ok) {
    assert.equal(reg.user.email, 'ops.water@aquasense.io');
    oldSessionToken = reg.token;
    assert.equal(auth.verifyToken(oldSessionToken)?.username, 'ops_water');
  }

  const dupEmail = auth.registerOperator(
    'ops_water_2',
    'Pass2026!',
    'ops.water@aquasense.io',
  );
  assert.equal(dupEmail.ok, false);
  if (!dupEmail.ok) assert.equal(dupEmail.status, 409);

  // Unknown email does not dispatch simulated recovery email
  const unknownReq = auth.requestPasswordReset('nobody@aquasense.io', '10.0.0.2');
  assert.equal(unknownReq.ok, true);
  if (unknownReq.ok) {
    assert.equal(unknownReq.delivered, false);
    assert.equal(unknownReq.simulatedEmail, undefined);
  }

  // Registered email receives simulated recovery token
  const req = auth.requestPasswordReset('OPS.WATER@AQUASENSE.IO', '10.0.0.3');
  assert.equal(req.ok, true);
  let issuedToken = '';
  if (req.ok) {
    assert.equal(req.delivered, true);
    assert.ok(req.simulatedEmail);
    assert.equal(req.simulatedEmail.to, 'ops.water@aquasense.io');
    assert.equal(req.simulatedEmail.username, 'ops_water');
    assert.ok(req.simulatedEmail.token.startsWith('AQ-'));
    issuedToken = req.simulatedEmail.token;
  }

  // Wrong recovery token fails
  const wrongReset = auth.resetPasswordWithToken(
    'ops.water@aquasense.io',
    'AQ-00000000',
    'NewPass2026!',
    '10.0.0.3',
  );
  assert.equal(wrongReset.ok, false);
  if (!wrongReset.ok) assert.equal(wrongReset.status, 401);

  // Valid recovery token (case-insensitive) restores access and revokes old session
  const resetOk = auth.resetPasswordWithToken(
    'ops.water@aquasense.io',
    issuedToken.toLowerCase(),
    'NewPass2026!',
    '10.0.0.3',
  );
  assert.equal(resetOk.ok, true);
  if (resetOk.ok) {
    assert.equal(resetOk.user.username, 'ops_water');
    assert.equal(auth.verifyToken(oldSessionToken), null);
    assert.equal(auth.verifyToken(resetOk.token)?.username, 'ops_water');
  }

  // Token cannot be reused
  const reuse = auth.resetPasswordWithToken(
    'ops.water@aquasense.io',
    issuedToken,
    'AnotherPass2026!',
    '10.0.0.3',
  );
  assert.equal(reuse.ok, false);

  // Old password rejected, new password accepted
  const oldLogin = auth.login('ops_water', 'OldPass2026!', '10.0.0.4');
  assert.equal(oldLogin.ok, false);
  const newLogin = auth.login('ops_water', 'NewPass2026!', '10.0.0.4');
  assert.equal(newLogin.ok, true);
});

