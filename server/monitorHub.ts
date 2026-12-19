import crypto from "crypto";
import path from "path";
import type { IncomingMessage, Server as HttpServer } from "http";
import { WebSocket, WebSocketServer } from "ws";
import { isSuperAdminEmail, verifyFirebaseIdToken } from "./auth";
import { verifyVillageMembershipViaFirestore } from "./firestoreRest";
import { logger } from "./logger";
import { createRedisPubSubBus, type RedisPubSubBus } from "./redisPubSub";
import {
  getServerDataDir,
  readAtomicJsonFile,
  writeAtomicJsonFile,
} from "./store";

const VALID_VILLAGE_TOKEN = /^[a-zA-Z0-9_-]{1,128}$/;
const MAX_RELAY_FRAME_BYTES = 260_000;
const MAX_RELAY_AUDIO_BYTES = 48_000;
const ENCRYPTED_MEDIA_PREFIX = "enc_zk_media_v1:";
const INSIGHTS_FILE = path.join(getServerDataDir(), "ama_monitor_insights.json");
const CLUSTER_CHANNEL = "ama:monitor:cluster:v1";
const INSTANCE_ID = crypto.randomUUID().slice(0, 12);
const REMOTE_PEER_TTL_MS = 65_000;
let activeRedisBus: RedisPubSubBus | null = null;

export function getMonitorClusterStatus() {
  return {
    mode: activeRedisBus?.enabled ? "redis_and_firestore_cluster" : "firestore_multi_instance",
    redisConnected: activeRedisBus ? activeRedisBus.isConnected() : false,
    firestoreSignalingEnabled: true,
    activeRooms: rooms.size,
  };
}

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
  lastFrameRelayAt: number;
  lastAudioRelayAt: number;
  isAlive: boolean;
}

interface RemotePeerSummary {
  peerId: string;
  displayName: string;
  userRole: "admin" | "family" | "nanny";
  mode: "idle" | "broadcaster" | "viewer";
  instanceId: string;
  lastSeenAt: number;
}

interface MonitorRoom {
  peers: Map<string, MonitorPeer>;
  remotePeers: Map<string, RemotePeerSummary>;
  recentInsights: MonitorInsightEvent[];
}

const persistedInsightsByVillage = readAtomicJsonFile<Record<string, MonitorInsightEvent[]>>(
  INSIGHTS_FILE,
  {}
);
const rooms = new Map<string, MonitorRoom>();

function savePersistedInsights(): void {
  writeAtomicJsonFile(INSIGHTS_FILE, persistedInsightsByVillage, 0o600);
}

function getOrCreateRoom(villageToken: string): MonitorRoom {
  let room = rooms.get(villageToken);
  if (!room) {
    const saved = Array.isArray(persistedInsightsByVillage[villageToken])
      ? persistedInsightsByVillage[villageToken].slice(0, 20)
      : [];
    room = { peers: new Map(), remotePeers: new Map(), recentInsights: saved };
    rooms.set(villageToken, room);
  }
  return room;
}

function pruneRemotePeers(room: MonitorRoom): void {
  const cutoff = Date.now() - REMOTE_PEER_TTL_MS;
  room.remotePeers.forEach((remote, peerId) => {
    if (remote.lastSeenAt < cutoff) {
      room.remotePeers.delete(peerId);
    }
  });
}

function publishClusterEvent(event: Record<string, unknown>): void {
  if (!activeRedisBus?.enabled) return;
  activeRedisBus.publish(
    CLUSTER_CHANNEL,
    JSON.stringify({ ...event, originInstanceId: INSTANCE_ID })
  );
}

function sendJson(socket: WebSocket, payload: Record<string, unknown>): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function serializeRoomState(villageToken: string) {
  const room = rooms.get(villageToken);
  if (!room) {
    return {
      broadcasters: [],
      viewers: [],
      onlineCount: 0,
      recentInsights: persistedInsightsByVillage[villageToken] || [],
    };
  }
  pruneRemotePeers(room);
  const broadcasters: Array<{ peerId: string; displayName: string; userRole: string }> = [];
  const viewers: Array<{ peerId: string; displayName: string; userRole: string }> = [];
  const seenPeerIds = new Set<string>();
  const addPeerSummary = (p: { peerId: string; displayName: string; userRole: string; mode: string }) => {
    if (seenPeerIds.has(p.peerId)) return;
    seenPeerIds.add(p.peerId);
    const info = { peerId: p.peerId, displayName: p.displayName, userRole: p.userRole };
    if (p.mode === "broadcaster") broadcasters.push(info);
    else if (p.mode === "viewer") viewers.push(info);
  };
  room.peers.forEach(addPeerSummary);
  room.remotePeers.forEach(addPeerSummary);
  return {
    broadcasters,
    viewers,
    onlineCount: room.peers.size + room.remotePeers.size,
    recentInsights: room.recentInsights,
  };
}

function broadcastRoomLocal(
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

function broadcastRoom(
  villageToken: string,
  payload: Record<string, unknown>,
  excludePeerId?: string,
  skipCluster = false
): void {
  broadcastRoomLocal(villageToken, payload, excludePeerId);
  if (!skipCluster) {
    publishClusterEvent({ kind: "room-broadcast", villageToken, excludePeerId, payload });
  }
}

function broadcastRoomState(villageToken: string, skipCluster = false): void {
  broadcastRoomLocal(villageToken, {
    type: "room-state",
    ...serializeRoomState(villageToken),
  });
  if (!skipCluster) {
    const room = rooms.get(villageToken);
    if (!room) return;
    const localPeers = Array.from(room.peers.values()).map((p) => ({
      peerId: p.peerId,
      displayName: p.displayName,
      userRole: p.userRole,
      mode: p.mode,
    }));
    publishClusterEvent({ kind: "presence-sync", villageToken, peers: localPeers });
  }
}

async function verifyVillageMembership(
  villageToken: string,
  uid: string,
  idToken: string
): Promise<{ allowed: boolean; reason?: string }> {
  const res = await verifyVillageMembershipViaFirestore(villageToken, uid, idToken);
  if (res.allowed) {
    return { allowed: true };
  }
  if (res.notFound) {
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
  return { allowed: false, reason: res.reason || "Unable to verify Care Village membership right now." };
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
  if (room.peers.size === 0 && room.remotePeers.size === 0) {
    rooms.delete(peer.villageToken);
  } else {
    broadcastRoomState(peer.villageToken);
  }
}

function handleClusterEnvelope(raw: string): void {
  let evt: Record<string, any>;
  try {
    evt = JSON.parse(raw);
  } catch {
    return;
  }
  if (!evt || evt.originInstanceId === INSTANCE_ID) return;
  const villageToken = String(evt.villageToken || "");
  if (!VALID_VILLAGE_TOKEN.test(villageToken)) return;

  if (evt.kind === "presence-sync" && Array.isArray(evt.peers)) {
    const room = getOrCreateRoom(villageToken);
    const origin = String(evt.originInstanceId || "");
    room.remotePeers.forEach((rp, id) => {
      if (rp.instanceId === origin) room.remotePeers.delete(id);
    });
    const now = Date.now();
    for (const p of evt.peers) {
      if (!p?.peerId) continue;
      room.remotePeers.set(String(p.peerId), {
        peerId: String(p.peerId),
        displayName: String(p.displayName || "Family Member").slice(0, 60),
        userRole: p.userRole === "admin" || p.userRole === "nanny" ? p.userRole : "family",
        mode: p.mode === "broadcaster" || p.mode === "viewer" ? p.mode : "idle",
        instanceId: origin,
        lastSeenAt: now,
      });
    }
    broadcastRoomState(villageToken, true);
    return;
  }

  if (evt.kind === "direct-signal" && evt.targetPeerId && evt.payload) {
    const room = rooms.get(villageToken);
    const target = room?.peers.get(String(evt.targetPeerId));
    if (target) {
      sendJson(target.socket, evt.payload as Record<string, unknown>);
    }
    return;
  }

  if (evt.kind === "room-broadcast" && evt.payload) {
    if (evt.payload.type === "ai-insight" && evt.payload.insight) {
      const room = getOrCreateRoom(villageToken);
      const incoming = evt.payload.insight as MonitorInsightEvent;
      if (!room.recentInsights.some((i) => i.id === incoming.id)) {
        room.recentInsights = [incoming, ...room.recentInsights].slice(0, 20);
        persistedInsightsByVillage[villageToken] = room.recentInsights;
        savePersistedInsights();
      }
    }
    broadcastRoomLocal(villageToken, evt.payload as Record<string, unknown>, evt.excludePeerId);
  }
}

export function attachBabyMonitorWebSocket(server: HttpServer): WebSocketServer {
  activeRedisBus = createRedisPubSubBus(process.env.REDIS_URL, CLUSTER_CHANNEL, handleClusterEnvelope);
  if (activeRedisBus.enabled) {
    logger.info("monitor", "Multi-instance Redis cluster signaling enabled");
  }

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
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
    activeRedisBus?.close();
    activeRedisBus = null;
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
            lastFrameRelayAt: 0,
            lastAudioRelayAt: 0,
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
        const packet = {
          type: "signal",
          fromPeerId: authedPeer.peerId,
          fromName: authedPeer.displayName,
          fromRole: authedPeer.userRole,
          signalType,
          payload: msg.payload,
        };
        const target = room.peers.get(targetPeerId);
        if (target) {
          sendJson(target.socket, packet);
        } else if (room.remotePeers.has(targetPeerId)) {
          publishClusterEvent({
            kind: "direct-signal",
            villageToken: authedPeer.villageToken,
            targetPeerId,
            payload: packet,
          });
        }
        return;
      }

      if (msg.type === "relay-frame") {
        if (authedPeer.mode !== "broadcaster") return;
        const now = Date.now();
        if (now - authedPeer.lastFrameRelayAt < 140) {
          return;
        }
        const encryptedMedia = String(msg.encryptedMedia || "");
        if (
          !encryptedMedia.startsWith(ENCRYPTED_MEDIA_PREFIX) ||
          encryptedMedia.length > MAX_RELAY_FRAME_BYTES
        ) {
          return;
        }
        authedPeer.lastFrameRelayAt = now;
        broadcastRoom(
          authedPeer.villageToken,
          {
            type: "relay-frame",
            fromPeerId: authedPeer.peerId,
            fromName: authedPeer.displayName,
            encryptedMedia,
            timestamp: now,
          },
          authedPeer.peerId
        );
        return;
      }

      if (msg.type === "relay-audio") {
        if (authedPeer.mode !== "broadcaster") return;
        const now = Date.now();
        if (now - authedPeer.lastAudioRelayAt < 65) {
          return;
        }
        const encryptedMedia = String(msg.encryptedMedia || "");
        if (
          !encryptedMedia.startsWith(ENCRYPTED_MEDIA_PREFIX) ||
          encryptedMedia.length > MAX_RELAY_AUDIO_BYTES
        ) {
          return;
        }
        authedPeer.lastAudioRelayAt = now;
        broadcastRoom(
          authedPeer.villageToken,
          {
            type: "relay-audio",
            fromPeerId: authedPeer.peerId,
            encryptedMedia,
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
        room.recentInsights = [event, ...room.recentInsights].slice(0, 20);
        persistedInsightsByVillage[authedPeer.villageToken] = room.recentInsights;
        savePersistedInsights();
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
