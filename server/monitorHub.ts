import crypto from "crypto";
import type { IncomingMessage, Server as HttpServer } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { FIRESTORE_DATABASE_ID, firebaseConfig } from "../src/firebaseConfig";
import { isSuperAdminEmail, verifyFirebaseIdToken } from "./auth";

const VALID_VILLAGE_TOKEN = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_RELAY_FRAME_BYTES = 180_000;

export interface MonitorInsightEvent {
  id: string;
  timestamp: string;
  authorName: string;
  authorRole: "admin" | "family" | "nanny";
  state: string;
  severity: "calm" | "attention" | "urgent";
  title: string;
  summary: string;
  safetyCheck: string;
  soothingTip: string;
  motionScore?: number;
  audioDb?: number;
}

interface MonitorPeer {
  peerId: string;
  uid: string;
  displayName: string;
  userRole: "admin" | "family" | "nanny";
  mode: "idle" | "broadcaster" | "viewer";
  villageToken: string;
  socket: WebSocket;
  lastRelayAt: number;
  isAlive: boolean;
}

interface MonitorRoom {
  peers: Map<string, MonitorPeer>;
  recentInsights: MonitorInsightEvent[];
}

const rooms = new Map<string, MonitorRoom>();

function getOrCreateRoom(villageToken: string): MonitorRoom {
  let room = rooms.get(villageToken);
  if (!room) {
    room = { peers: new Map(), recentInsights: [] };
    rooms.set(villageToken, room);
  }
  return room;
}

function sendJson(socket: WebSocket, payload: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function serializeRoomState(villageToken: string) {
  const room = rooms.get(villageToken);
  if (!room) {
    return { broadcasters: [], viewers: [], onlineCount: 0, recentInsights: [] };
  }
  const broadcasters: Array<{ peerId: string; displayName: string; userRole: string }> = [];
  const viewers: Array<{ peerId: string; displayName: string; userRole: string }> = [];
  room.peers.forEach((peer) => {
    const info = { peerId: peer.peerId, displayName: peer.displayName, userRole: peer.userRole };
    if (peer.mode === "broadcaster") {
      broadcasters.push(info);
    } else if (peer.mode === "viewer") {
      viewers.push(info);
    }
  });
  return {
    broadcasters,
    viewers,
    onlineCount: room.peers.size,
    recentInsights: room.recentInsights,
  };
}

function broadcastRoom(
  villageToken: string,
  payload: Record<string, unknown>,
  excludePeerId?: string
): void {
  const room = rooms.get(villageToken);
  if (!room) return;
  const serialized = JSON.stringify(payload);
  room.peers.forEach((peer) => {
    if (peer.peerId !== excludePeerId && peer.socket.readyState === WebSocket.OPEN) {
      peer.socket.send(serialized);
    }
  });
}

function broadcastRoomState(villageToken: string): void {
  broadcastRoom(villageToken, {
    type: "room-state",
    ...serializeRoomState(villageToken),
  });
}

function extractStringArray(field: any): string[] {
  const values = field?.arrayValue?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((entry: any) => (typeof entry?.stringValue === "string" ? entry.stringValue : ""))
    .filter(Boolean);
}

async function verifyVillageMembership(
  villageToken: string,
  uid: string,
  idToken: string
): Promise<{ allowed: boolean; reason?: string }> {
  const projectId = String(firebaseConfig.projectId || "");
  if (!projectId) {
    return { allowed: false, reason: "Firebase project is not configured." };
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(FIRESTORE_DATABASE_ID)}/documents/villages/${encodeURIComponent(villageToken)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (response.status === 200) {
      const doc = (await response.json()) as { fields?: Record<string, any> };
      const fields = doc?.fields || {};
      const ownerId = typeof fields.ownerId?.stringValue === "string" ? fields.ownerId.stringValue : "";
      const memberUids = extractStringArray(fields.memberUids);
      const familyUids = extractStringArray(fields.familyUids);
      if (ownerId === uid || memberUids.includes(uid) || familyUids.includes(uid)) {
        return { allowed: true };
      }
      return { allowed: false, reason: "You are not an authorized member of this Care Village." };
    }

    if (response.status === 403) {
      return { allowed: false, reason: "Care Village access denied." };
    }

    if (response.status === 404) {
      // Allow same-account multi-device connection before initial village doc flush,
      // while blocking cross-account access until the village membership doc exists.
      const existingRoom = rooms.get(villageToken);
      const hasOtherUser = existingRoom
        ? Array.from(existingRoom.peers.values()).some((peer) => peer.uid !== uid)
        : false;
      if (hasOtherUser) {
        return { allowed: false, reason: "Care Village record not found for multi-user streaming." };
      }
      return { allowed: true };
    }

    return { allowed: false, reason: "Unable to verify Care Village membership right now." };
  } catch {
    return { allowed: false, reason: "Care Village membership verification timed out." };
  }
}

function removePeer(peer: MonitorPeer): void {
  const room = rooms.get(peer.villageToken);
  if (!room) return;
  const deleted = room.peers.delete(peer.peerId);
  if (!deleted) return;
  broadcastRoom(peer.villageToken, {
    type: "peer-left",
    peerId: peer.peerId,
    mode: peer.mode,
    displayName: peer.displayName,
    userRole: peer.userRole,
  });
  if (room.peers.size === 0) {
    rooms.delete(peer.villageToken);
  } else {
    broadcastRoomState(peer.villageToken);
  }
}

export function attachBabyMonitorWebSocket(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 300 * 1024,
  });

  server.on("upgrade", (req: IncomingMessage, socket, head) => {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      if (url.pathname !== "/ws/monitor") {
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    } catch {
      socket.destroy();
    }
  });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      const peer = (client as WebSocket & { monitorPeer?: MonitorPeer }).monitorPeer;
      if (peer) {
        if (!peer.isAlive) {
          removePeer(peer);
          client.terminate();
          return;
        }
        peer.isAlive = false;
      }
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    });
  }, 25_000);

  wss.on("close", () => {
    clearInterval(heartbeatInterval);
  });

  wss.on("connection", (ws: WebSocket) => {
    let authedPeer: MonitorPeer | null = null;

    const authTimeout = setTimeout(() => {
      if (!authedPeer && ws.readyState === WebSocket.OPEN) {
        sendJson(ws, { type: "error", error: "Authentication timeout." });
        ws.close(4001, "Authentication timeout");
      }
    }, 10_000);

    ws.on("pong", () => {
      if (authedPeer) {
        authedPeer.isAlive = true;
      }
    });

    ws.on("message", async (rawData) => {
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(String(rawData || "{}"));
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== "string") return;

      if (msg.type === "auth") {
        try {
          const idToken = String(msg.token || "").trim();
          const villageToken = String(msg.villageToken || "").trim();
          const rawRole = String(msg.userRole || "family");
          const userRole: "admin" | "family" | "nanny" =
            rawRole === "admin" || rawRole === "nanny" ? rawRole : "family";
          const displayName = String(msg.displayName || "Family Member").trim().slice(0, 60) || "Family Member";
          const mode: "idle" | "broadcaster" | "viewer" =
            msg.mode === "broadcaster" || msg.mode === "viewer" ? msg.mode : "idle";

          if (
            !VALID_VILLAGE_TOKEN.test(villageToken) ||
            villageToken === "DEMO_VILLAGE" ||
            villageToken === "demo-village"
          ) {
            sendJson(ws, { type: "error", error: "Valid Care Village token is required." });
            ws.close(4002, "Invalid village token");
            return;
          }

          const verified = await verifyFirebaseIdToken(idToken);
          if (!verified) {
            sendJson(ws, { type: "error", error: "Sign in with an authorized account to access Village Monitor." });
            ws.close(4001, "Unauthorized");
            return;
          }
          if (isSuperAdminEmail(verified.email)) {
            sendJson(ws, { type: "error", error: "Super Admin cannot join Care Village video feeds." });
            ws.close(4003, "Forbidden");
            return;
          }

          const membership = await verifyVillageMembership(villageToken, verified.uid, idToken);
          if (!membership.allowed) {
            sendJson(ws, { type: "error", error: membership.reason || "Care Village access denied." });
            ws.close(4003, "Forbidden");
            return;
          }

          clearTimeout(authTimeout);
          if (authedPeer) {
            removePeer(authedPeer);
          }

          const peer: MonitorPeer = {
            peerId: crypto.randomUUID().slice(0, 12),
            uid: verified.uid,
            displayName,
            userRole,
            mode,
            villageToken,
            socket: ws,
            lastRelayAt: 0,
            isAlive: true,
          };
          authedPeer = peer;
          (ws as WebSocket & { monitorPeer?: MonitorPeer }).monitorPeer = peer;

          const room = getOrCreateRoom(villageToken);
          room.peers.set(peer.peerId, peer);

          sendJson(ws, {
            type: "authenticated",
            peerId: peer.peerId,
            ...serializeRoomState(villageToken),
          });

          broadcastRoomState(villageToken);
        } catch {
          sendJson(ws, { type: "error", error: "Authentication check failed." });
          ws.close(4001, "Auth failed");
        }
        return;
      }

      if (!authedPeer) {
        sendJson(ws, { type: "error", error: "Authenticate first." });
        return;
      }

      authedPeer.isAlive = true;
      const room = rooms.get(authedPeer.villageToken);
      if (!room) return;

      if (msg.type === "set-mode") {
        const nextMode: "idle" | "broadcaster" | "viewer" =
          msg.mode === "broadcaster" || msg.mode === "viewer" ? msg.mode : "idle";
        authedPeer.mode = nextMode;
        broadcastRoomState(authedPeer.villageToken);
        return;
      }

      if (msg.type === "signal") {
        const targetPeerId = String(msg.targetPeerId || "").trim();
        const signalType = String(msg.signalType || "").trim();
        if (!targetPeerId || !["offer", "answer", "ice"].includes(signalType) || !msg.payload) {
          return;
        }
        const target = room.peers.get(targetPeerId);
        if (!target) return;
        sendJson(target.socket, {
          type: "signal",
          fromPeerId: authedPeer.peerId,
          fromName: authedPeer.displayName,
          fromRole: authedPeer.userRole,
          signalType,
          payload: msg.payload,
        });
        return;
      }

      if (msg.type === "relay-frame") {
        if (authedPeer.mode !== "broadcaster") return;
        const now = Date.now();
        if (now - authedPeer.lastRelayAt < 350) {
          return;
        }
        const frameData = String(msg.frameData || "");
        if (!frameData.startsWith("data:image/jpeg;base64,") || frameData.length > MAX_RELAY_FRAME_BYTES) {
          return;
        }
        authedPeer.lastRelayAt = now;
        broadcastRoom(
          authedPeer.villageToken,
          {
            type: "relay-frame",
            fromPeerId: authedPeer.peerId,
            fromName: authedPeer.displayName,
            frameData,
            motionScore: typeof msg.motionScore === "number" ? Math.round(msg.motionScore) : 0,
            audioDb: typeof msg.audioDb === "number" ? Math.round(msg.audioDb) : 0,
            timestamp: now,
          },
          authedPeer.peerId
        );
        return;
      }

      if (msg.type === "ai-insight" && msg.insight && typeof msg.insight === "object") {
        const raw = msg.insight as Record<string, unknown>;
        const severity: "calm" | "attention" | "urgent" =
          raw.severity === "urgent" || raw.severity === "attention" ? raw.severity : "calm";
        const event: MonitorInsightEvent = {
          id: String(raw.id || crypto.randomUUID().slice(0, 10)).slice(0, 64),
          timestamp: String(raw.timestamp || new Date().toISOString()).slice(0, 64),
          authorName: authedPeer.displayName,
          authorRole: authedPeer.userRole,
          state: String(raw.state || "observing").slice(0, 48),
          severity,
          title: String(raw.title || "Nursery Update").slice(0, 120),
          summary: String(raw.summary || "").slice(0, 500),
          safetyCheck: String(raw.safetyCheck || "").slice(0, 300),
          soothingTip: String(raw.soothingTip || "").slice(0, 300),
          motionScore: typeof raw.motionScore === "number" ? Math.round(raw.motionScore) : undefined,
          audioDb: typeof raw.audioDb === "number" ? Math.round(raw.audioDb) : undefined,
        };
        room.recentInsights = [event, ...room.recentInsights].slice(0, 15);
        broadcastRoom(authedPeer.villageToken, {
          type: "ai-insight",
          insight: event,
        });
        return;
      }

      if (msg.type === "request-ai-check") {
        broadcastRoom(
          authedPeer.villageToken,
          {
            type: "request-ai-check",
            fromPeerId: authedPeer.peerId,
            fromName: authedPeer.displayName,
            question: String(msg.question || "").trim().slice(0, 200),
          },
          authedPeer.peerId
        );
        return;
      }

      if (msg.type === "village-note") {
        const note = String(msg.note || "").trim().slice(0, 240);
        if (!note) return;
        broadcastRoom(authedPeer.villageToken, {
          type: "village-note",
          id: crypto.randomUUID().slice(0, 10),
          fromPeerId: authedPeer.peerId,
          fromName: authedPeer.displayName,
          fromRole: authedPeer.userRole,
          note,
          timestamp: new Date().toISOString(),
        });
      }
    });

    ws.on("close", () => {
      clearTimeout(authTimeout);
      if (authedPeer) {
        removePeer(authedPeer);
        authedPeer = null;
      }
    });

    ws.on("error", () => {
      clearTimeout(authTimeout);
      if (authedPeer) {
        removePeer(authedPeer);
        authedPeer = null;
      }
    });
  });

  return wss;
}
