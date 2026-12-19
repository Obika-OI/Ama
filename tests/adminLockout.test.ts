import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type http from 'node:http';
import express from 'express';
const TEST_ADMIN_EMAIL = 'admin-lockout-test@example.com';
process.env.SUPER_ADMIN_EMAILS = TEST_ADMIN_EMAIL;
process.env.AMA_DISABLE_ADMIN_FIRESTORE = '1';

import adminRouter from '../server/routes/admin';
import { hashPasswordScrypt } from '../server/auth';
import { liveStore, savePersistentStore } from '../server/store';

const TEST_PASS = 'Test-Lockout-Admin-Pass-2026!';
const TEST_DEVICE_A = 'lockout-test-device-alpha-001';
const TEST_DEVICE_B = 'lockout-test-device-beta-002';
const TEST_DEVICE_C = 'lockout-test-device-gamma-003';
const TEST_DEVICE_D = 'lockout-test-device-delta-004';
const TEST_IP_BASE = '198.51.100.';

let server: http.Server;
let baseUrl = '';
const originalAdminCredential = liveStore.adminCredential
  ? { ...liveStore.adminCredential }
  : undefined;
const originalLockouts = liveStore.adminLockouts
  ? JSON.parse(JSON.stringify(liveStore.adminLockouts))
  : {};

test.before(async () => {
  const { salt, hash } = hashPasswordScrypt(TEST_PASS);
  liveStore.adminCredential = {
    salt,
    hash,
    isCustomPassword: true,
    updatedAt: new Date().toISOString(),
  };
  if (!liveStore.adminLockouts) {
    liveStore.adminLockouts = {};
  }

  const app = express();
  app.use(express.json());
  app.use(adminRouter);

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  liveStore.adminCredential = originalAdminCredential;
  liveStore.adminLockouts = originalLockouts;
  savePersistentStore(liveStore);
});

test('POST /api/admin/login locks device after 3 failed password attempts and rejects valid password while locked', async () => {
  const headers = {
    'Content-Type': 'application/json',
    'X-Admin-Device-Id': TEST_DEVICE_A,
    'X-Forwarded-For': `${TEST_IP_BASE}11`,
  };

  // Initial status check
  const initStatusRes = await fetch(`${baseUrl}/api/admin/status`, {
    headers: { 'X-Admin-Device-Id': TEST_DEVICE_A, 'X-Forwarded-For': `${TEST_IP_BASE}11` },
  });
  assert.equal(initStatusRes.status, 200);
  const initStatus = (await initStatusRes.json()) as Record<string, unknown>;
  assert.equal(initStatus.deviceLocked, false);
  assert.equal(initStatus.failedAttempts, 0);
  assert.equal(initStatus.remainingAttempts, 3);

  // Attempt 1 (wrong)
  const r1 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ password: 'wrong-password-1' }),
  });
  assert.equal(r1.status, 401);
  const b1 = (await r1.json()) as Record<string, unknown>;
  assert.equal(b1.locked, false);
  assert.equal(b1.failedAttempts, 1);
  assert.equal(b1.remainingAttempts, 2);

  // Attempt 2 (wrong)
  const r2 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ password: 'wrong-password-2' }),
  });
  assert.equal(r2.status, 401);
  const b2 = (await r2.json()) as Record<string, unknown>;
  assert.equal(b2.locked, false);
  assert.equal(b2.failedAttempts, 2);
  assert.equal(b2.remainingAttempts, 1);

  // Attempt 3 (wrong) -> 423 Locked
  const r3 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ password: 'wrong-password-3' }),
  });
  assert.equal(r3.status, 423);
  const b3 = (await r3.json()) as Record<string, unknown>;
  assert.equal(b3.locked, true);
  assert.equal(b3.requiresVerification, true);
  assert.equal(b3.failedAttempts, 3);
  assert.equal(b3.remainingAttempts, 0);

  // Attempt 4 even with VALID password -> still 423 Locked
  const r4 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ password: TEST_PASS }),
  });
  assert.equal(r4.status, 423);
  const b4 = (await r4.json()) as Record<string, unknown>;
  assert.equal(b4.locked, true);
  assert.equal(b4.requiresVerification, true);

  // Status reflects device lockout
  const lockedStatusRes = await fetch(`${baseUrl}/api/admin/status`, {
    headers: { 'X-Admin-Device-Id': TEST_DEVICE_A, 'X-Forwarded-For': `${TEST_IP_BASE}11` },
  });
  assert.equal(lockedStatusRes.status, 200);
  const lockedStatus = (await lockedStatusRes.json()) as Record<string, unknown>;
  assert.equal(lockedStatus.deviceLocked, true);
  assert.equal(lockedStatus.failedAttempts, 3);
  assert.equal(lockedStatus.remainingAttempts, 0);
  assert.ok(lockedStatus.lockedAt);
});

test('POST /api/admin/unlock-device rejects unauthenticated or adm.* tokens and keeps device locked', async () => {
  const noAuth = await fetch(`${baseUrl}/api/admin/unlock-device`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Device-Id': TEST_DEVICE_A,
      'X-Forwarded-For': `${TEST_IP_BASE}12`,
    },
  });
  assert.equal(noAuth.status, 401);

  const admTokenRes = await fetch(`${baseUrl}/api/admin/unlock-device`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer adm.fake.token',
      'X-Admin-Device-Id': TEST_DEVICE_A,
      'X-Forwarded-For': `${TEST_IP_BASE}12`,
    },
  });
  assert.equal(admTokenRes.status, 401);

  // Device A must still be locked
  const statusAfterRejectedUnlock = await fetch(`${baseUrl}/api/admin/status`, {
    headers: { 'X-Admin-Device-Id': TEST_DEVICE_A, 'X-Forwarded-For': `${TEST_IP_BASE}12` },
  });
  const statusBody = (await statusAfterRejectedUnlock.json()) as Record<string, unknown>;
  assert.equal(statusBody.deviceLocked, true);
});

test('Successful login before 3 failed attempts resets the failed attempt counter and isolates distinct devices', async () => {
  const headersB = {
    'Content-Type': 'application/json',
    'X-Admin-Device-Id': TEST_DEVICE_B,
    'X-Forwarded-For': `${TEST_IP_BASE}21`,
  };

  // Device A being locked does not affect Device B
  const statusB = await fetch(`${baseUrl}/api/admin/status`, {
    headers: { 'X-Admin-Device-Id': TEST_DEVICE_B, 'X-Forwarded-For': `${TEST_IP_BASE}21` },
  });
  const statusBBody = (await statusB.json()) as Record<string, unknown>;
  assert.equal(statusBBody.deviceLocked, false);

  // 2 wrong attempts on Device B
  const r1 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: headersB,
    body: JSON.stringify({ password: 'bad-1' }),
  });
  assert.equal(r1.status, 401);

  const r2 = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: headersB,
    body: JSON.stringify({ password: 'bad-2' }),
  });
  assert.equal(r2.status, 401);

  // Valid login succeeds on attempt 3 and clears counter
  const rOk = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: headersB,
    body: JSON.stringify({ password: TEST_PASS }),
  });
  assert.equal(rOk.status, 200);
  const bOk = (await rOk.json()) as Record<string, unknown>;
  assert.ok(typeof bOk.token === 'string' && bOk.token.startsWith('adm.'));

  const resetStatusRes = await fetch(`${baseUrl}/api/admin/status`, {
    headers: { 'X-Admin-Device-Id': TEST_DEVICE_B, 'X-Forwarded-For': `${TEST_IP_BASE}21` },
  });
  const resetStatus = (await resetStatusRes.json()) as Record<string, unknown>;
  assert.equal(resetStatus.deviceLocked, false);
  assert.equal(resetStatus.failedAttempts, 0);
  assert.equal(resetStatus.remainingAttempts, 3);
});

test('POST /api/auth/super-admin-verify enforces 3-attempt lockout for Super Admin email', async () => {
  const headersC = {
    'Content-Type': 'application/json',
    'X-Admin-Device-Id': TEST_DEVICE_C,
    'X-Forwarded-For': `${TEST_IP_BASE}31`,
  };

  for (let i = 1; i <= 2; i += 1) {
    const res = await fetch(`${baseUrl}/api/auth/super-admin-verify`, {
      method: 'POST',
      headers: headersC,
      body: JSON.stringify({ email: TEST_ADMIN_EMAIL, password: `wrong-pw-${i}` }),
    });
    assert.equal(res.status, 401);
    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.remainingAttempts, 3 - i);
  }

  const lockedRes = await fetch(`${baseUrl}/api/auth/super-admin-verify`, {
    method: 'POST',
    headers: headersC,
    body: JSON.stringify({ email: TEST_ADMIN_EMAIL, password: 'wrong-pw-3' }),
  });
  assert.equal(lockedRes.status, 423);
  const lockedBody = (await lockedRes.json()) as Record<string, unknown>;
  assert.equal(lockedBody.locked, true);
  assert.equal(lockedBody.requiresVerification, true);

  // Even correct password is blocked on locked device via /api/auth/super-admin-verify
  const validBlockedRes = await fetch(`${baseUrl}/api/auth/super-admin-verify`, {
    method: 'POST',
    headers: headersC,
    body: JSON.stringify({ email: TEST_ADMIN_EMAIL, password: TEST_PASS }),
  });
  assert.equal(validBlockedRes.status, 423);
});

test('Browser fingerprint anti-bypass keeps same Mozilla browser locked even if X-Admin-Device-Id changes', async () => {
  const browserUa = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36';
  const ip = `${TEST_IP_BASE}41`;

  for (let i = 1; i <= 3; i += 1) {
    const res = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Device-Id': TEST_DEVICE_D,
        'X-Forwarded-For': ip,
        'User-Agent': browserUa,
      },
      body: JSON.stringify({ password: `wrong-fp-${i}` }),
    });
    assert.equal(res.status, i < 3 ? 401 : 423);
  }

  // Simulate user clearing localStorage (new X-Admin-Device-Id) from same browser IP+UA
  const bypassRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Device-Id': 'lockout-test-cleared-storage-005',
      'X-Forwarded-For': ip,
      'User-Agent': browserUa,
    },
    body: JSON.stringify({ password: TEST_PASS }),
  });
  assert.equal(bypassRes.status, 423);
});

test('SuperAdminStudio displays Device Locked Out verification screen when locked while keeping Google button off initial password login', () => {
  const studioSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SuperAdminStudio.tsx'),
    'utf-8'
  );
  assert.ok(studioSource.includes('Device Locked Out'));
  assert.ok(studioSource.includes('/api/admin/unlock-device'));
  assert.equal(studioSource.includes('Sign in with Super Admin Google Account'), false);
});
