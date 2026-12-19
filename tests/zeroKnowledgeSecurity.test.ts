import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { applyCspNonceToHtml, buildStrictCspHeader, generateCspNonce } from '../server/csp';
import { renderPublicOrGatedHtml } from '../server/ssrPublicPages';
import { buildCompanionExtensionZip } from '../server/routes/security';
import {
  decryptMonitorMediaPayload,
  decryptStringAsync,
  decryptWithNonExtractableKey,
  deriveNonExtractableMonitorMediaKey,
  encryptMonitorMediaPayload,
  encryptStringAsync,
  encryptWithNonExtractableKey,
  getOrCreateNonExtractableDeviceKey,
  isEncryptedMonitorMedia,
  isNonExtractableKeyVerified,
  rotateNonExtractableDeviceKey,
  wrapKeysWithPassphrase,
  unwrapKeysWithPassphrase,
  isWrappedKeyEnvelope,
} from '../src/utils/crypto';

const templatePath = path.resolve(process.cwd(), 'index.html');
const templateHtml = fs.readFileSync(templatePath, 'utf-8');

test('Strict Nonce CSP blocks unsafe-inline/unsafe-eval scripts and excludes ad networks on gated routes', () => {
  const nonce = generateCspNonce();
  const gatedCsp = buildStrictCspHeader({ nonce, isPublicContentPage: false });
  assert.ok(gatedCsp.includes(`'nonce-${nonce}'`));
  assert.ok(gatedCsp.includes("object-src 'none'"));
  assert.ok(gatedCsp.includes("script-src-attr 'none'"));
  assert.ok(gatedCsp.includes("base-uri 'self'"));

  const scriptDirective = gatedCsp.split(';').find((d) => d.trim().startsWith('script-src ')) || '';
  assert.equal(scriptDirective.includes("'unsafe-inline'"), false);
  assert.equal(scriptDirective.includes("'unsafe-eval'"), false);
  assert.equal(gatedCsp.includes('googlesyndication.com'), false);
  assert.equal(gatedCsp.includes('doubleclick.net'), false);

  const publicCsp = buildStrictCspHeader({ nonce, isPublicContentPage: true });
  assert.ok(publicCsp.includes('https://pagead2.googlesyndication.com'));
});

test('applyCspNonceToHtml and SSR renderer stamp nonce on every script tag without duplication', () => {
  for (const nonce of [generateCspNonce(), 'ab+cd/ef123456==']) {
    const rendered = renderPublicOrGatedHtml({
      templateHtml,
      reqPath: '/privacy',
      origin: 'https://amababycare.com',
      cspNonce: nonce,
    });

    assert.ok(rendered.html.includes('name="ama-csp-mode" content="strict-nonce-v1"'));
    const scriptTags = rendered.html.match(/<script\b[^>]*>/gi) || [];
    assert.ok(scriptTags.length >= 2);
    for (const tag of scriptTags) {
      assert.ok(tag.includes(`nonce="${nonce}"`), `Expected nonce on script tag: ${tag}`);
    }

    // Re-applying should not duplicate nonce attributes
    const reapplied = applyCspNonceToHtml(rendered.html, nonce);
    const matchCount = reapplied.split(`nonce="${nonce}"`).length - 1;
    assert.equal(matchCount, scriptTags.length);
  }
});

test('Web Crypto non-extractable keys enforce extractable=false, cannot be exported, and survive rotation', async () => {
  const key = await getOrCreateNonExtractableDeviceKey();
  assert.equal(key.extractable, false);

  const verified = await isNonExtractableKeyVerified();
  assert.equal(verified.verified, true);
  assert.equal(verified.extractable, false);

  // Attempting to export key material must fail in Web Crypto engine
  await assert.rejects(() => globalThis.crypto.subtle.exportKey('raw', key));

  const secret = 'Private baby cry acoustic log & growth weight 6.8kg';
  const sealed = await encryptWithNonExtractableKey(secret);
  assert.ok(sealed.startsWith('enc_zk_v3:'));
  assert.equal(await decryptWithNonExtractableKey(sealed), secret);
  assert.equal(await decryptStringAsync(sealed), secret);

  // Encrypt via encryptStringAsync({ nonExtractableOnly: true })
  const sealedViaAsync = await encryptStringAsync(secret, { nonExtractableOnly: true });
  assert.ok(sealedViaAsync.startsWith('enc_zk_v3:'));
  assert.equal(await decryptStringAsync(sealedViaAsync), secret);

  // Rotate non-extractable key; old payload must still decrypt via rotated key history
  const rotatedKey = await rotateNonExtractableDeviceKey();
  assert.equal(rotatedKey.extractable, false);
  assert.notEqual(rotatedKey, key);
  assert.equal(await decryptWithNonExtractableKey(sealed), secret);

  // Tamper rejection
  const parts = sealed.split(':');
  const flipped = parts[2][0] === 'A' ? 'B' : 'A';
  const tampered = `${parts[0]}:${parts[1]}:${flipped}${parts[2].slice(1)}`;
  await assert.rejects(() => decryptWithNonExtractableKey(tampered), /AES-256-GCM decryption failed/);
});

test('Companion browser extension manifests MV3 least privilege and packages into a valid SHA-384 verified ZIP', () => {
  const manifestRaw = fs.readFileSync(
    path.resolve(process.cwd(), 'extension/ama-zk-vault/manifest.json'),
    'utf-8'
  );
  const manifest = JSON.parse(manifestRaw);
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.content_security_policy.extension_pages, "script-src 'self'; object-src 'none';");

  const { zipBuffer, zipSha384, fileDigests } = buildCompanionExtensionZip();
  assert.equal(zipBuffer.readUInt32LE(0), 0x04034b50); // PKZIP local file header magic
  assert.ok(zipSha384.startsWith('sha384-'));
  assert.equal(Object.keys(fileDigests).length, 5);
  for (const digest of Object.values(fileDigests)) {
    assert.ok(digest.startsWith('sha384-'));
  }

  // Verify dist/index.html & dist/sri-manifest.json if already built
  const distManifestPath = path.resolve(process.cwd(), 'dist/sri-manifest.json');
  if (fs.existsSync(distManifestPath)) {
    const manifestJson = JSON.parse(fs.readFileSync(distManifestPath, 'utf-8'));
    assert.equal(manifestJson.algorithm, 'sha384');
    const distHtml = fs.readFileSync(path.resolve(process.cwd(), 'dist/index.html'), 'utf-8');
    for (const [assetPath, expectedIntegrity] of Object.entries(manifestJson.assets as Record<string, string>)) {
      const resolvedAsset = path.resolve(process.cwd(), 'dist', `.${assetPath}`);
      assert.ok(fs.existsSync(resolvedAsset), `Expected built asset ${assetPath}`);
      const actualIntegrity = `sha384-${crypto
        .createHash('sha384')
        .update(fs.readFileSync(resolvedAsset))
        .digest('base64')}`;
      assert.equal(expectedIntegrity, actualIntegrity);
      if (distHtml.includes(assetPath)) {
        assert.ok(distHtml.includes(`integrity="${expectedIntegrity}"`));
      }
    }
  }
});

test('Zero-config Baby Monitor eliminates TURN env vars while enforcing non-extractable E2EE media packets', async () => {
  const envExample = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf-8');
  assert.equal(envExample.includes('TURN_URLS'), false);
  assert.equal(envExample.includes('TURN_USERNAME'), false);
  assert.equal(envExample.includes('TURN_CREDENTIAL'), false);

  const hubSource = fs.readFileSync(path.resolve(process.cwd(), 'server/monitorHub.ts'), 'utf-8');
  assert.ok(hubSource.includes('enc_zk_media_v1:'));
  assert.equal(hubSource.includes('msg.frameData'), false);
  assert.equal(hubSource.includes('msg.pcmB64'), false);

  const villageA = 'VILLAGE_TEST_ROOM_A';
  const villageB = 'VILLAGE_TEST_ROOM_B';
  const mediaKeyA = await deriveNonExtractableMonitorMediaKey(villageA, 'shared-village-secret-value-123456');
  const mediaKeySame = await deriveNonExtractableMonitorMediaKey(villageA, 'shared-village-secret-value-123456');
  const mediaKeyB = await deriveNonExtractableMonitorMediaKey(villageB, 'shared-village-secret-value-123456');

  assert.equal(mediaKeyA.extractable, false);
  await assert.rejects(() => globalThis.crypto.subtle.exportKey('raw', mediaKeyA));

  const sealedFrame = await encryptMonitorMediaPayload(mediaKeyA, villageA, {
    k: 'v',
    frameData: 'data:image/jpeg;base64,/9j/4AAQ',
    motionScore: 14,
    audioDb: 38,
  });
  assert.ok(isEncryptedMonitorMedia(sealedFrame));

  const decoded = await decryptMonitorMediaPayload(mediaKeySame, villageA, sealedFrame);
  assert.equal(decoded.k, 'v');
  assert.equal(decoded.frameData, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(decoded.motionScore, 14);

  // Room AAD mismatch or wrong key must fail authentication cleanly
  await assert.rejects(() => decryptMonitorMediaPayload(mediaKeyB, villageB, sealedFrame));
  await assert.rejects(() => decryptMonitorMediaPayload(mediaKeyA, villageB, sealedFrame));
});

test('Passphrase-wrapped zero-knowledge key vault seals bundle server-blind and rejects wrong passphrase or tampering', async () => {
  const sampleBundle = {
    workspaceKey: 'ws_test_secret_material_0123456789abcdef',
    keyHistory: ['ws_prev_key_material_0123456789abcdef'],
    villageKeys: { VILLAGE_DEMO_1: 'vk_demo_secret_material_0123456789' },
  };
  const passphrase = 'correct-horse-battery-staple';
  const envelope = await wrapKeysWithPassphrase(passphrase, sampleBundle);
  assert.ok(isWrappedKeyEnvelope(envelope));
  assert.ok(envelope.startsWith('enc_wrap_v1:'));
  assert.equal(envelope.includes(sampleBundle.workspaceKey), false);
  assert.equal(envelope.includes('vk_demo_secret_material'), false);

  const restored = await unwrapKeysWithPassphrase(passphrase, envelope, false);
  assert.deepEqual(restored, sampleBundle);

  await assert.rejects(
    () => unwrapKeysWithPassphrase('wrong-passphrase-123', envelope, false),
    /Incorrect recovery passphrase/
  );

  const segs = envelope.split(':');
  const flippedChar = segs[3][0] === 'A' ? 'B' : 'A';
  const tampered = `${segs[0]}:${segs[1]}:${segs[2]}:${flippedChar}${segs[3].slice(1)}`;
  await assert.rejects(
    () => unwrapKeysWithPassphrase(passphrase, tampered, false),
    /Incorrect recovery passphrase/
  );
});

