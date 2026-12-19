import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  resolveSafeApiUrl,
  sanitizeStorageDate,
  sanitizeStorageText,
  sanitizeStorageToken,
} from "../src/utils/safeStorage";

test("resolveSafeApiUrl allows only same-origin /api/ paths and rejects external or traversal URLs", () => {
  assert.equal(resolveSafeApiUrl("/api/health"), "/api/health");
  assert.equal(resolveSafeApiUrl("/api/community/posts?limit=10"), "/api/community/posts?limit=10");

  assert.throws(() => resolveSafeApiUrl("https://evil.example/api/health"));
  assert.throws(() => resolveSafeApiUrl("//evil.example/api/health"));
  assert.throws(() => resolveSafeApiUrl("/api/../admin"));
  assert.throws(() => resolveSafeApiUrl("/other/path"));
});

test("storage sanitizers strip control chars and enforce token/date formats", () => {
  assert.equal(sanitizeStorageText("  Baby\u0000 Ama \n "), "Baby Ama");
  assert.equal(sanitizeStorageToken("abc_123-XYZ"), "abc_123-XYZ");
  assert.equal(sanitizeStorageToken("bad/token!"), "");
  assert.equal(sanitizeStorageDate("2026-05-10"), "2026-05-10");
  assert.equal(sanitizeStorageDate("10/05/2026"), "");
});

test("zero Math.random calls remain across src/, server/, and extension/", () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        if (content.includes("Math.random(")) {
          hits.push(full);
        }
      }
    }
  };
  walk("src");
  walk("server");
  walk("extension");
  assert.deepEqual(hits, []);
});

test("every <label> in src/**/*.tsx is associated via htmlFor or wraps a form control", () => {
  const unassociated: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".tsx")) {
        const content = fs.readFileSync(full, "utf8");
        const labelRegex = /<label\b([\s\S]*?)>([\s\S]*?)<\/label>/g;
        let match: RegExpExecArray | null;
        while ((match = labelRegex.exec(content)) !== null) {
          const attrs = match[1];
          const body = match[2];
          if (/htmlFor=/.test(attrs)) continue;
          if (/<(input|select|textarea)\b/.test(body)) continue;
          unassociated.push(`${full}: ${body.trim().slice(0, 40)}`);
        }
      }
    }
  };
  walk("src");
  assert.deepEqual(unassociated, []);
});

test("no hardcoded personal Super Admin email remains in src/ or server/", () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        const content = fs.readFileSync(full, "utf8");
        if (content.includes("mrs.okoli.ogoo@gmail.com")) {
          hits.push(full);
        }
      }
    }
  };
  walk("src");
  walk("server");
  assert.deepEqual(hits, []);
});

test("package-lock.json stays synced with qrcode and @types/qrcode for Render builds", () => {
  const lock = fs.readFileSync("package-lock.json", "utf8");
  assert.ok(lock.includes('"node_modules/qrcode"'));
  assert.ok(lock.includes('"node_modules/@types/qrcode"'));
});

test("BabyMonitor auto-downloads recordings permanently and displays clear non-liability notice", () => {
  const src = fs.readFileSync("src/components/BabyMonitor.tsx", "utf8");
  assert.ok(src.includes("triggerPermanentClipDownload("));
  assert.ok(src.includes("Ama Baby bears no loss or liability for recordings"));
  assert.ok(src.includes("doc(db, 'monitors', normalizedToken)"));
});

test("SettingsScreen clarifies built-in Web Crypto is primary and extension is optional desktop-only", () => {
  const src = fs.readFileSync("src/components/SettingsScreen.tsx", "utf8");
  assert.ok(src.includes("Built-In Web Crypto (All Devices)"));
  assert.ok(src.includes("not published on Chrome, Edge, or Firefox stores"));
  assert.ok(src.includes("does not run on mobile Safari or mobile Chrome"));
});

