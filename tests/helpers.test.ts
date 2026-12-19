import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBabyAge,
  formatCost,
  encryptStringAsync,
  decryptStringAsync,
  encryptPayloadAsync,
  decryptPayloadAsync,
  safeExternalUrl,
  stripHeavyMemoryImagesForSummary,
  mergeMemoryRecords,
} from '../src/utils/helpers';

test('encryptStringAsync / decryptStringAsync round-trip UTF-8 content with AES-256-GCM and random IVs', async () => {
  const sample = 'Ama Baby — Pap, Plantain & Crayfish 🍲 ₦2,500';
  const encoded1 = await encryptStringAsync(sample);
  const encoded2 = await encryptStringAsync(sample);
  assert.ok(encoded1.startsWith('enc_gcm_v2:'));
  assert.notEqual(encoded1, sample);
  assert.notEqual(encoded1, encoded2, 'Each encryption must use a fresh random salt and IV');
  assert.equal(await decryptStringAsync(encoded1), sample);
  assert.equal(await decryptStringAsync(encoded2), sample);
  assert.equal(await decryptStringAsync('plain-text'), 'plain-text');
});

test('encryptStringAsync rejects tampered ciphertext and wrong passphrase keys', async () => {
  const encoded = await encryptStringAsync('Sensitive infant record', { secret: 'secret-alpha' });
  const parts = encoded.split(':');
  assert.equal(parts.length, 4);
  const flippedChar = parts[3][0] === 'A' ? 'B' : 'A';
  const tamperedCipher = `${flippedChar}${parts[3].slice(1)}`;
  const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${tamperedCipher}`;

  await assert.rejects(
    () => decryptStringAsync(tampered, { secret: 'secret-alpha' }),
    /AES-256-GCM decryption failed/
  );
  await assert.rejects(
    () => decryptStringAsync(encoded, { secret: 'wrong-secret' }),
    /AES-256-GCM decryption failed/
  );
});

test('encryptPayloadAsync / decryptPayloadAsync preserve nested workspace objects', async () => {
  const payload = { babyName: 'Amara', fluidTarget: 320, logs: [{ id: '1', ml: 120 }] };
  const encoded = await encryptPayloadAsync(payload);
  assert.ok(encoded.startsWith('enc_gcm_v2:'));
  assert.deepEqual(await decryptPayloadAsync(encoded), payload);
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

test('stripHeavyMemoryImagesForSummary strips base64 data URLs while preserving metadata', () => {
  const input = [
    { id: 'm1', url: 'data:image/jpeg;base64,/9j/4AAQ', date: '2026-12-10T10:00:00.000Z', note: 'First smile' },
    { id: 'm2', url: 'https://cdn.example.com/pic.jpg', date: '2026-12-11T10:00:00.000Z', note: 'Park walk' },
  ];
  const stripped = stripHeavyMemoryImagesForSummary(input);
  assert.equal(stripped[0].url, '');
  assert.equal(stripped[0].hasImage, true);
  assert.equal(stripped[0].note, 'First smile');
  assert.equal(stripped[1].url, 'https://cdn.example.com/pic.jpg');
});

test('mergeMemoryRecords preserves valid base64 links when incoming summary metadata has empty url', () => {
  const localWithPhoto = [
    { id: 'm1', url: 'data:image/jpeg;base64,/9j/4AAQ', date: '2026-12-10T10:00:00.000Z', note: 'First smile' },
  ];
  const incomingSummary = [
    { id: 'm1', url: '', hasImage: true, date: '2026-12-10T10:00:00.000Z', note: 'First smile edited', updatedAt: '2026-12-12T10:00:00.000Z' },
    { id: 'm2', url: 'data:image/png;base64,iVBOR', date: '2026-12-11T10:00:00.000Z', note: 'Tummy time' },
  ];
  const merged = mergeMemoryRecords(localWithPhoto, incomingSummary);
  assert.equal(merged.length, 2);
  const m1 = merged.find((item) => item.id === 'm1');
  const m2 = merged.find((item) => item.id === 'm2');
  assert.equal(m1?.url, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(m1?.note, 'First smile edited');
  assert.equal(m2?.url, 'data:image/png;base64,iVBOR');
});

