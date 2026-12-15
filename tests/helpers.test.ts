import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBabyAge,
  formatCost,
  encryptString,
  decryptString,
  encryptPayload,
  decryptPayload,
  safeExternalUrl,
} from '../src/utils/helpers';

test('encryptString / decryptString round-trip UTF-8 content cleanly', () => {
  const sample = 'Ama Baby — Pap, Plantain & Crayfish 🍲 ₦2,500';
  const encoded = encryptString(sample);
  assert.ok(encoded.startsWith('enc_'));
  assert.notEqual(encoded, sample);
  assert.equal(decryptString(encoded), sample);
  assert.equal(decryptString('plain-text'), 'plain-text');
});

test('encryptPayload / decryptPayload preserve nested workspace objects', () => {
  const payload = { babyName: 'Amara', fluidTarget: 320, logs: [{ id: '1', ml: 120 }] };
  const encoded = encryptPayload(payload);
  assert.deepEqual(decryptPayload(encoded), payload);
});

test('safeExternalUrl accepts http/https and optional data:image while rejecting javascript URIs', () => {
  assert.equal(safeExternalUrl('https://amababy.app/guide'), 'https://amababy.app/guide');
  assert.equal(safeExternalUrl('http://example.com'), 'http://example.com/');
  assert.equal(safeExternalUrl('javascript:alert(1)'), undefined);
  assert.equal(safeExternalUrl('data:text/html,<script>alert(1)</script>', true), undefined);
  assert.equal(safeExternalUrl('data:image/png;base64,AAAA', false), undefined);
  assert.equal(safeExternalUrl('data:image/png;base64,AAAA', true), 'data:image/png;base64,AAAA');
});

test('formatCost converts currencies consistently and handles empty/non-numeric strings', () => {
  assert.equal(formatCost('', '$'), '');
  assert.equal(formatCost('Free', '$'), 'Free');
  assert.equal(formatCost('$10', '₦'), '₦15000');
  assert.equal(formatCost('₦1500', '$'), '$1.00');
});

test('calculateBabyAge handles invalid, future, infant, and toddler dates', () => {
  assert.equal(calculateBabyAge(''), '');
  assert.equal(calculateBabyAge('not-a-date'), '');

  const future = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  assert.equal(calculateBabyAge(future), 'Newborn');

  const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  assert.equal(calculateBabyAge(tenDaysAgo), '1 Week');
});
