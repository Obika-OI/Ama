import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPasswordScrypt,
  verifyPasswordScrypt,
  issueAdminSessionToken,
  verifyAdminSessionToken,
  revokeAdminSessionToken,
  SUPER_ADMIN_EMAIL,
  isSuperAdminEmail,
} from '../server/auth';

test('hashPasswordScrypt and verifyPasswordScrypt validate matching and reject wrong passwords', () => {
  const { salt, hash } = hashPasswordScrypt('S3cure-AmaBaby-Pass!');
  assert.equal(verifyPasswordScrypt('S3cure-AmaBaby-Pass!', salt, hash), true);
  assert.equal(verifyPasswordScrypt('AdminAmaCare', salt, hash), false);
  assert.equal(verifyPasswordScrypt('', salt, hash), false);
  assert.equal(verifyPasswordScrypt('S3cure-AmaBaby-Pass!', salt, 'badhex'), false);
});

test('admin session tokens verify, reject tampering, and respect revocation', () => {
  const { token, expiresAt } = issueAdminSessionToken(SUPER_ADMIN_EMAIL);
  assert.ok(token.startsWith('adm.'));
  assert.ok(expiresAt > Date.now());

  const payload = verifyAdminSessionToken(token);
  assert.ok(payload);
  assert.equal(payload.email, SUPER_ADMIN_EMAIL);
  assert.equal(payload.sub, 'super-admin-ogoo');

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyAdminSessionToken(tampered), null);

  revokeAdminSessionToken(token);
  assert.equal(verifyAdminSessionToken(token), null);
});

test('isSuperAdminEmail matches configured admin email case-insensitively', () => {
  assert.equal(isSuperAdminEmail(SUPER_ADMIN_EMAIL.toUpperCase()), true);
  assert.equal(isSuperAdminEmail('parent@example.com'), false);
  assert.equal(isSuperAdminEmail(null), false);
});
