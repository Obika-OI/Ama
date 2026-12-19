import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Router, type Request, type Response } from "express";

const router = Router();
const EXTENSION_DIR = path.resolve(process.cwd(), "extension", "ama-zk-vault");
const EXTENSION_FILES = ["manifest.json", "background.js", "content.js", "popup.html", "popup.js"];

function computeCrc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let bit = 0; bit < 8; bit++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function buildCompanionExtensionZip(): {
  zipBuffer: Buffer;
  zipSha384: string;
  fileDigests: Record<string, string>;
} {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  const fileDigests: Record<string, string> = {};
  let offset = 0;

  for (const relName of EXTENSION_FILES) {
    const resolved = path.resolve(EXTENSION_DIR, relName);
    if (!resolved.startsWith(EXTENSION_DIR + path.sep) || !fs.existsSync(resolved)) {
      throw new Error(`Missing extension file: ${relName}`);
    }
    const content = fs.readFileSync(resolved);
    fileDigests[relName] = `sha384-${crypto.createHash("sha384").update(content).digest("base64")}`;

    const nameBytes = Buffer.from(relName, "utf8");
    const crc = computeCrc32(content);
    const size = content.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBytes, content);
    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + content.length;
  }

  const centralDirBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(EXTENSION_FILES.length, 8);
  eocd.writeUInt16LE(EXTENSION_FILES.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  const zipBuffer = Buffer.concat([...localParts, centralDirBuffer, eocd]);
  const zipSha384 = `sha384-${crypto.createHash("sha384").update(zipBuffer).digest("base64")}`;
  return { zipBuffer, zipSha384, fileDigests };
}

router.get("/api/security/status", (_req: Request, res: Response) => {
  try {
    const sriManifestPath = path.resolve(process.cwd(), "dist", "sri-manifest.json");
    let sriManifest: { algorithm?: string; generatedAt?: string; assets?: Record<string, string> } = {};
    if (fs.existsSync(sriManifestPath)) {
      sriManifest = JSON.parse(fs.readFileSync(sriManifestPath, "utf-8"));
    }

    const { zipSha384, fileDigests } = buildCompanionExtensionZip();
    const sriAssets = sriManifest.assets || {};

    return res.json({
      csp: {
        mode: "strict-nonce-v1",
        unsafeInlineScriptsBlocked: true,
        unsafeEvalBlocked: true,
        objectSrcNone: true,
      },
      sri: {
        algorithm: sriManifest.algorithm || "sha384",
        builtAssetCount: Object.keys(sriAssets).length,
        generatedAt: sriManifest.generatedAt || null,
        assets: sriAssets,
      },
      webCrypto: {
        nonExtractableCipherPrefix: "enc_zk_v3:",
        extensionCipherPrefix: "enc_ext_zk_v4:",
        keyGeneration: "AES-256-GCM (extractable: false)",
      },
      companionExtension: {
        name: "Ama Baby Zero-Knowledge Vault",
        version: "1.0.0",
        manifestVersion: 3,
        downloadUrl: "/api/security/companion-extension.zip",
        zipSha384,
        fileDigests,
      },
    });
  } catch {
    return res.status(500).json({ error: "Failed to gather security posture status." });
  }
});

router.get("/api/security/companion-extension.zip", (_req: Request, res: Response) => {
  try {
    const { zipBuffer, zipSha384 } = buildCompanionExtensionZip();
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="ama-zk-vault-extension.zip"');
    res.setHeader("X-Content-SRI-SHA384", zipSha384);
    res.setHeader("Cache-Control", "no-store");
    return res.send(zipBuffer);
  } catch {
    return res.status(500).json({ error: "Failed to package companion extension bundle." });
  }
});

export default router;
