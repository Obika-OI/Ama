import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readAtomicJsonFile, writeAtomicJsonFile } from '../server/store';
import { decryptStringAsync } from '../src/utils/crypto';

test('writeAtomicJsonFile and readAtomicJsonFile survive corrupted primary file via .bak recovery', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ama-atomic-test-'));
  try {
    const filePath = path.join(tmpDir, 'snapshots.json');
    writeAtomicJsonFile(filePath, { v: 1, items: ['first'] });
    writeAtomicJsonFile(filePath, { v: 2, items: ['second'] });

    // Primary file holds v2; backup (.bak) holds v1
    assert.deepEqual(readAtomicJsonFile(filePath, { v: 0, items: [] }), {
      v: 2,
      items: ['second'],
    });

    // Simulate torn/corrupted primary write
    fs.writeFileSync(filePath, '{corrupted_json', 'utf8');
    const recovered = readAtomicJsonFile(filePath, { v: 0, items: [] });
    assert.deepEqual(recovered, { v: 1, items: ['first'] });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('decryptStringAsync supports legacy XOR migration payloads read-only', async () => {
  // Legacy obfuscation bytes match UTF-8('hi') XOR [0x41,0x6d,...] -> [0x29, 0x04]
  const legacyCipher = 'enc_' + Buffer.from([0x68 ^ 0x41, 0x69 ^ 0x6d]).toString('base64');
  const decoded = await decryptStringAsync(legacyCipher);
  assert.equal(decoded, 'hi');
});
