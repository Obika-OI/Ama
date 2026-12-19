import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  mlToDisplay,
  inputToMl,
  computeNursingDisplaySeconds,
} from '../src/utils/fluidUnits.ts';

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

test('No source file sends Care Village invite links to external api.qrserver.com', () => {
  const files = walkFiles(path.join(process.cwd(), 'src'));
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      content.includes('https://api.qrserver.com'),
      false,
      `Found external api.qrserver.com URL in ${file}`
    );
  }
});

test('App.tsx getSyncLink includes the #k= village encryption key fragment', () => {
  const appSource = fs.readFileSync(path.join(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.match(appSource, /getOrCreateVillageEncryptionKey\(token\)/);
  assert.match(appSource, /&k=\$\{encodeURIComponent\(villageKey\)\}/);
  assert.doesNotMatch(appSource, /lastSleepStr="1h 30m nap logged"/);
});

test('Fluid unit conversions work accurately for ml and oz', () => {
  assert.equal(mlToDisplay(120, 'ml'), '120 ml');
  assert.equal(mlToDisplay(120, 'oz'), '4 oz');
  assert.equal(mlToDisplay(150, 'oz'), '5 oz');
  assert.equal(inputToMl(4, 'oz'), 120);
  assert.equal(inputToMl(120, 'ml'), 120);
  assert.equal(inputToMl(-5, 'ml'), 0);
});

test('Nursing timer computes elapsed seconds across pauses and tab switches', () => {
  const paused = computeNursingDisplaySeconds(
    { leftAccum: 90, rightAccum: 45, activeSide: null, startedAtMs: null },
    10000
  );
  assert.deepEqual(paused, { left: 90, right: 45 });

  const runningLeft = computeNursingDisplaySeconds(
    { leftAccum: 90, rightAccum: 45, activeSide: 'left', startedAtMs: 5000 },
    17000
  );
  assert.deepEqual(runningLeft, { left: 102, right: 45 });

  const runningRight = computeNursingDisplaySeconds(
    { leftAccum: 90, rightAccum: 45, activeSide: 'right', startedAtMs: 10000 },
    25000
  );
  assert.deepEqual(runningRight, { left: 90, right: 60 });
});

test('BabyMonitor defers camera banner to camera mode and links to Settings', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/components/BabyMonitor.tsx'), 'utf8');
  assert.match(src, /mode === 'camera' && cameraPermission !== 'granted'/);
  assert.match(src, /Set Up Care Village/);
});
