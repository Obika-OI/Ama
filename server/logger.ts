type LogLevel = "info" | "warn" | "error";

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  component: string;
  message: string;
  requestId?: string;
  meta?: Record<string, unknown>;
}

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "idtoken",
  "authorization",
  "secret",
  "apikey",
  "encryptedmedia",
  "key",
  "passphrase",
  "cookie",
]);

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 3) return "[truncated]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 400 ? `${value.slice(0, 400)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return { name: value.name, message: value.message.slice(0, 300) };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => sanitizeMeta(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = "[redacted]";
      } else {
        out[k] = sanitizeMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value).slice(0, 200);
}

let lastAlertSentAt = 0;
const ALERT_COOLDOWN_MS = 60_000;

function sendAlertWebhook(entry: LogEntry): void {
  const webhookUrl = String(process.env.ALERT_WEBHOOK_URL || "").trim();
  if (!webhookUrl || !/^https:\/\//i.test(webhookUrl)) return;
  const now = Date.now();
  if (now - lastAlertSentAt < ALERT_COOLDOWN_MS) return;
  lastAlertSentAt = now;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  void fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: `[Ama Baby ${entry.level.toUpperCase()}] ${entry.component}: ${entry.message}`,
      entry,
    }),
    signal: controller.signal,
  })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

export function formatLogEntry(
  level: LogLevel,
  component: string,
  message: string,
  meta?: Record<string, unknown>,
  requestId?: string
): LogEntry {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    component: component.slice(0, 64),
    message: message.slice(0, 500),
  };
  if (requestId) entry.requestId = requestId.slice(0, 64);
  if (meta && Object.keys(meta).length > 0) {
    entry.meta = sanitizeMeta(meta) as Record<string, unknown>;
  }
  return entry;
}

let serverErrorAlertSink: ((component: string, message: string, meta?: Record<string, unknown>) => void) | null = null;

export function setServerErrorAlertSink(
  sink: ((component: string, message: string, meta?: Record<string, unknown>) => void) | null
): void {
  serverErrorAlertSink = sink;
}

function emit(level: LogLevel, component: string, message: string, meta?: Record<string, unknown>, requestId?: string): void {
  const entry = formatLogEntry(level, component, message, meta, requestId);
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
    if (serverErrorAlertSink) {
      try {
        serverErrorAlertSink(entry.component, entry.message, entry.meta);
      } catch {
        // Ignore alert sink errors
      }
    }
    sendAlertWebhook(entry);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info: (component: string, message: string, meta?: Record<string, unknown>, requestId?: string) =>
    emit("info", component, message, meta, requestId),
  warn: (component: string, message: string, meta?: Record<string, unknown>, requestId?: string) =>
    emit("warn", component, message, meta, requestId),
  error: (component: string, message: string, meta?: Record<string, unknown>, requestId?: string) =>
    emit("error", component, message, meta, requestId),
};
