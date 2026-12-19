import net from "node:net";
import tls from "node:tls";
import { logger } from "./logger";

export interface ParsedRedisUrl {
  host: string;
  port: number;
  password?: string;
  username?: string;
  useTls: boolean;
}

export function parseRedisUrl(rawUrl: string): ParsedRedisUrl | null {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "redis:" && parsed.protocol !== "rediss:") return null;
    if (!parsed.hostname) return null;
    return {
      host: parsed.hostname,
      port: parsed.port ? Number.parseInt(parsed.port, 10) : parsed.protocol === "rediss:" ? 6380 : 6379,
      username: parsed.username ? decodeURIComponent(parsed.username) : undefined,
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      useTls: parsed.protocol === "rediss:",
    };
  } catch {
    return null;
  }
}

export function encodeRespCommand(parts: string[]): string {
  let out = `*${parts.length}\r\n`;
  for (const part of parts) {
    const byteLen = Buffer.byteLength(part, "utf8");
    out += `$${byteLen}\r\n${part}\r\n`;
  }
  return out;
}

export interface DecodedPubSubMessage {
  channel: string;
  payload: string;
}

export function extractPubSubMessages(buffer: Buffer): {
  messages: DecodedPubSubMessage[];
  remaining: Buffer;
} {
  const messages: DecodedPubSubMessage[] = [];
  let offset = 0;

  while (offset < buffer.length) {
    const first = buffer[offset];
    if (first !== 0x2a) {
      // Skip non-array single-line responses (+OK, -ERR, :1, etc.)
      const lineEnd = buffer.indexOf("\r\n", offset);
      if (lineEnd === -1) break;
      offset = lineEnd + 2;
      continue;
    }

    const headerEnd = buffer.indexOf("\r\n", offset);
    if (headerEnd === -1) break;
    const count = Number.parseInt(buffer.subarray(offset + 1, headerEnd).toString("utf8"), 10);
    if (!Number.isFinite(count) || count < 0) {
      offset = headerEnd + 2;
      continue;
    }

    let cursor = headerEnd + 2;
    const elements: Array<string | null> = [];
    let incomplete = false;

    for (let i = 0; i < count; i += 1) {
      if (cursor >= buffer.length) {
        incomplete = true;
        break;
      }
      const prefix = buffer[cursor];
      if (prefix === 0x24) {
        const lenEnd = buffer.indexOf("\r\n", cursor);
        if (lenEnd === -1) {
          incomplete = true;
          break;
        }
        const len = Number.parseInt(buffer.subarray(cursor + 1, lenEnd).toString("utf8"), 10);
        if (len === -1) {
          elements.push(null);
          cursor = lenEnd + 2;
          continue;
        }
        const payloadStart = lenEnd + 2;
        const payloadEnd = payloadStart + len;
        if (payloadEnd + 2 > buffer.length) {
          incomplete = true;
          break;
        }
        elements.push(buffer.subarray(payloadStart, payloadEnd).toString("utf8"));
        cursor = payloadEnd + 2;
      } else {
        const lineEnd = buffer.indexOf("\r\n", cursor);
        if (lineEnd === -1) {
          incomplete = true;
          break;
        }
        elements.push(buffer.subarray(cursor + 1, lineEnd).toString("utf8"));
        cursor = lineEnd + 2;
      }
    }

    if (incomplete) break;
    offset = cursor;

    if (
      elements.length === 3 &&
      elements[0] === "message" &&
      typeof elements[1] === "string" &&
      typeof elements[2] === "string"
    ) {
      messages.push({ channel: elements[1], payload: elements[2] });
    }
  }

  return { messages, remaining: buffer.subarray(offset) };
}

export interface RedisPubSubBus {
  enabled: boolean;
  publish: (channel: string, message: string) => void;
  close: () => void;
  isConnected: () => boolean;
}

export function createRedisPubSubBus(
  rawUrl: string | undefined,
  channel: string,
  onMessage: (payload: string) => void
): RedisPubSubBus {
  const config = rawUrl ? parseRedisUrl(rawUrl) : null;
  if (!config) {
    return {
      enabled: false,
      publish: () => {},
      close: () => {},
      isConnected: () => false,
    };
  }

  let closed = false;
  let pubSocket: net.Socket | tls.TLSSocket | null = null;
  let subSocket: net.Socket | tls.TLSSocket | null = null;
  let pubReady = false;
  let subReady = false;
  let pubTimer: NodeJS.Timeout | null = null;
  let subTimer: NodeJS.Timeout | null = null;
  let subBuffer: Buffer = Buffer.alloc(0);

  const openSocket = (): net.Socket | tls.TLSSocket => {
    if (config.useTls) {
      return tls.connect({
        host: config.host,
        port: config.port,
        servername: config.host,
      });
    }
    return net.createConnection({ host: config.host, port: config.port });
  };

  const sendAuth = (sock: net.Socket | tls.TLSSocket) => {
    if (config.password) {
      if (config.username) {
        sock.write(encodeRespCommand(["AUTH", config.username, config.password]));
      } else {
        sock.write(encodeRespCommand(["AUTH", config.password]));
      }
    }
  };

  const connectPub = () => {
    if (closed) return;
    const sock = openSocket();
    pubSocket = sock;
    sock.setKeepAlive(true, 15_000);
    sock.on("connect", () => {
      sendAuth(sock);
      pubReady = true;
      logger.info("redis", "Monitor publisher connected", { host: config.host, tls: config.useTls });
    });
    sock.on("error", (err) => {
      logger.warn("redis", "Monitor publisher socket error", { error: err });
    });
    sock.on("close", () => {
      pubReady = false;
      if (!closed) {
        pubTimer = setTimeout(connectPub, 3000);
      }
    });
  };

  const connectSub = () => {
    if (closed) return;
    subBuffer = Buffer.alloc(0);
    const sock = openSocket();
    subSocket = sock;
    sock.setKeepAlive(true, 15_000);
    sock.on("connect", () => {
      sendAuth(sock);
      sock.write(encodeRespCommand(["SUBSCRIBE", channel]));
      subReady = true;
      logger.info("redis", "Monitor subscriber connected", { host: config.host, channel });
    });
    sock.on("data", (chunk) => {
      subBuffer = Buffer.concat([subBuffer, Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)]);
      const parsed = extractPubSubMessages(subBuffer);
      subBuffer = parsed.remaining;
      for (const msg of parsed.messages) {
        if (msg.channel === channel) {
          onMessage(msg.payload);
        }
      }
    });
    sock.on("error", (err) => {
      logger.warn("redis", "Monitor subscriber socket error", { error: err });
    });
    sock.on("close", () => {
      subReady = false;
      if (!closed) {
        subTimer = setTimeout(connectSub, 3000);
      }
    });
  };

  connectPub();
  connectSub();

  return {
    enabled: true,
    publish: (targetChannel: string, message: string) => {
      if (closed || !pubReady || !pubSocket || pubSocket.destroyed) return;
      try {
        pubSocket.write(encodeRespCommand(["PUBLISH", targetChannel, message]));
      } catch (err) {
        logger.warn("redis", "Failed to publish monitor event", { error: err });
      }
    },
    close: () => {
      closed = true;
      if (pubTimer) clearTimeout(pubTimer);
      if (subTimer) clearTimeout(subTimer);
      pubSocket?.destroy();
      subSocket?.destroy();
    },
    isConnected: () => pubReady && subReady,
  };
}
