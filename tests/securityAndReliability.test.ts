import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  isAllowedStorageKey,
  resolveSafeApiUrl,
  sanitizeStorageDate,
  sanitizeStorageText,
  sanitizeStorageToken,
  setSafeStorageItem,
} from "../src/utils/safeStorage";
import { generateQrMatrix } from "../src/utils/qrCodeGenerator";

function collectCodeFiles(dirs: string[], extensions: RegExp): string[] {
  const files: string[] = [];
  const walk = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (extensions.test(entry.name)) {
        files.push(full);
      }
    }
  };
  for (const dir of dirs) walk(dir);
  return files;
}

test("resolveSafeApiUrl allows only same-origin /api/ paths and rejects external or traversal URLs", () => {
  assert.equal(resolveSafeApiUrl("/api/health"), "/api/health");
  assert.equal(resolveSafeApiUrl("/api/community/posts?limit=10"), "/api/community/posts?limit=10");

  assert.throws(() => resolveSafeApiUrl("https://evil.example/api/health"));
  assert.throws(() => resolveSafeApiUrl("//evil.example/api/health"));
  assert.throws(() => resolveSafeApiUrl("/api/../admin"));
  assert.throws(() => resolveSafeApiUrl("/other/path"));
});

test("storage sanitizers strip control chars, enforce allowlist, and validate token/date formats", () => {
  assert.equal(sanitizeStorageText("  Baby\u0000 Ama \n "), "Baby Ama");
  assert.equal(sanitizeStorageToken("abc_123-XYZ"), "abc_123-XYZ");
  assert.equal(sanitizeStorageToken("bad/token!"), "");
  assert.equal(sanitizeStorageDate("2026-05-10"), "2026-05-10");
  assert.equal(sanitizeStorageDate("10/05/2026"), "");
  assert.equal(isAllowedStorageKey("ama_baby_name"), true);
  assert.equal(isAllowedStorageKey("untrusted_key"), false);
  assert.equal(setSafeStorageItem("untrusted_key", "value"), false);
});

test("localStorage.setItem is confined strictly to src/utils/safeStorage.ts", () => {
  const files = collectCodeFiles(["src"], /\.(ts|tsx|js|jsx)$/);
  const hits = files.filter((full) => {
    if (full.endsWith(path.join("src", "utils", "safeStorage.ts"))) return false;
    return fs.readFileSync(full, "utf8").includes("localStorage.setItem(");
  });
  assert.deepEqual(hits, []);
});

test("zero Math.random calls remain across src/, server/, and extension/", () => {
  const files = collectCodeFiles(["src", "server", "extension"], /\.(ts|tsx|js|jsx)$/);
  const hits = files.filter((full) => fs.readFileSync(full, "utf8").includes("Math.random("));
  assert.deepEqual(hits, []);
});

test("every <label> in src/**/*.tsx is associated via htmlFor or wraps a form control", () => {
  const unassociated: string[] = [];
  for (const full of collectCodeFiles(["src"], /\.tsx$/)) {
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
  assert.deepEqual(unassociated, []);
});

test("no hardcoded personal Super Admin email remains in src/ or server/", () => {
  const files = collectCodeFiles(["src", "server"], /\.(ts|tsx|js|jsx)$/);
  const hits = files.filter((full) => fs.readFileSync(full, "utf8").includes("mrs.okoli.ogoo@gmail.com"));
  assert.deepEqual(hits, []);
});

test("qrCodeGenerator builds valid square QR matrices without mutating loop counters", () => {
  const matrix = generateQrMatrix("https://amababy.app/village/demo-token");
  assert.ok(matrix.size >= 21);
  assert.equal(matrix.modules.length, matrix.size * matrix.size);
  assert.equal(matrix.modules[0], 1);
});

test("package-lock.json stays synced with qrcode and @types/qrcode for Render builds", () => {
  const lock = fs.readFileSync("package-lock.json", "utf8");
  assert.ok(lock.includes('"node_modules/qrcode"'));
  assert.ok(lock.includes('"node_modules/@types/qrcode"'));
});

test("BabyMonitor auto-downloads recordings permanently, sanitizes prefixes linearly, and shows clear notice", () => {
  const src = fs.readFileSync("src/components/BabyMonitor.tsx", "utf8");
  assert.ok(src.includes("triggerPermanentClipDownload("));
  assert.ok(src.includes("export function sanitizeClipFilePrefix("));
  assert.ok(src.includes("Ama Baby bears no loss or liability for recordings"));
  assert.ok(src.includes("doc(db, 'monitors', normalizedToken)"));
});

test("SettingsScreen clarifies built-in Web Crypto is primary and extension is optional desktop-only", () => {
  const src = fs.readFileSync("src/components/SettingsScreen.tsx", "utf8");
  assert.ok(src.includes("Built-In Web Crypto (All Devices)"));
  assert.ok(src.includes("not published on Chrome, Edge, or Firefox stores"));
  assert.ok(src.includes("does not run on mobile Safari or mobile Chrome"));
});

test("Super Admin Studio renders exclusively outside AnimatePresence and clears stale admin URLs", () => {
  const src = fs.readFileSync("src/App.tsx", "utf8");
  const adminBranchIndex = src.indexOf("{activeScreen === 'admin-studio' ? (");
  const animateWaitIndex = src.indexOf('<AnimatePresence mode="wait">');
  const animateWaitCloseIndex = src.indexOf("</AnimatePresence>", animateWaitIndex);
  const landingBranchIndex = src.indexOf("activeScreen === 'landing' && (");
  const suspenseSection = src.slice(adminBranchIndex, animateWaitCloseIndex + "</AnimatePresence>".length);

  assert.ok(adminBranchIndex > -1, "Expected isolated admin-studio ternary branch");
  assert.ok(animateWaitIndex > adminBranchIndex, "Expected single AnimatePresence mode=\"wait\" after admin-studio branch");
  assert.ok(landingBranchIndex > animateWaitIndex && landingBranchIndex < animateWaitCloseIndex, "Expected landing branch inside AnimatePresence mode=\"wait\"");
  assert.equal((suspenseSection.match(/<AnimatePresence\b/g) || []).length, 1, "Expected no second un-moded AnimatePresence in main screen router");
  assert.ok(src.includes("home: '/'"), "Expected publicPathMap to map home to '/'");
  assert.ok(src.includes("screenParam === 'admin-studio'"), "Expected stale ?screen=admin-studio query cleanup");
  assert.ok(src.includes("window.history.replaceState({}, '', '/')"), "Expected stale admin URL cleanup");
  assert.ok(src.includes("window.scrollTo({ top: 0, behavior: 'auto' })"), "Expected scroll reset on screen change");
});

