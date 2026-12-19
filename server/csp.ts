import crypto from "crypto";

export interface BuildCspOptions {
  nonce: string;
  isPublicContentPage: boolean;
}

export function generateCspNonce(): string {
  return crypto.randomBytes(16).toString("base64");
}

function sanitizeNonce(rawNonce: string): string {
  const cleaned = String(rawNonce || "").replace(/[^A-Za-z0-9+/=_-]/g, "");
  return cleaned || crypto.randomBytes(16).toString("base64");
}

export function buildStrictCspHeader(options: BuildCspOptions): string {
  const nonce = sanitizeNonce(options.nonce);

  const scriptSources = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    "https://apis.google.com",
    "https://www.gstatic.com",
    "https://maps.googleapis.com",
  ];

  const connectSources = [
    "'self'",
    "ws:",
    "wss:",
    "https://*.googleapis.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    "https://firestore.googleapis.com",
    "https://firebaseinstallations.googleapis.com",
  ];

  const frameSources = [
    "'self'",
    "https://*.firebaseapp.com",
    "https://maps.google.com",
    "https://www.google.com",
  ];

  if (options.isPublicContentPage) {
    scriptSources.push(
      "https://pagead2.googlesyndication.com",
      "https://googleads.g.doubleclick.net",
      "https://ep1.adtrafficquality.google",
      "https://ep2.adtrafficquality.google"
    );
    connectSources.push(
      "https://pagead2.googlesyndication.com",
      "https://googleads.g.doubleclick.net",
      "https://ep1.adtrafficquality.google",
      "https://ep2.adtrafficquality.google"
    );
    frameSources.push(
      "https://googleads.g.doubleclick.net",
      "https://tpc.googlesyndication.com",
      "https://ep1.adtrafficquality.google",
      "https://ep2.adtrafficquality.google"
    );
  }

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(" ")}`,
    "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: mediastream:",
    "worker-src 'self' blob:",
    `connect-src ${connectSources.join(" ")}`,
    `frame-src ${frameSources.join(" ")}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self' https://aistudio.google.com https://*.usercontent.goog https://*.google.com",
  ].join("; ");
}

export function applyCspNonceToHtml(html: string, rawNonce: string): string {
  const nonce = sanitizeNonce(rawNonce);
  let out = html.replace(/<script\b(?![^>]*\bnonce=)([^>]*)>/gi, `<script nonce="${nonce}"$1>`);
  if (!out.includes('name="ama-csp-mode"')) {
    out = out.replace(
      "</head>",
      '    <meta name="ama-csp-mode" content="strict-nonce-v1" />\n  </head>'
    );
  }
  return out;
}
