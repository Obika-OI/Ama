import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createSecureId } from '../utils/ids';
import {
  Video,
  VideoOff,
  ChevronLeft,
  Camera,
  Monitor as MonitorIcon,
  Circle,
  Square,
  ShieldCheck,
  Info,
  Loader2,
  Wifi,
  AlertCircle,
  Eye,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  RefreshCw,
  Download,
  Trash2,
  Play,
  X,
  Users,
  Send,
  HardDrive,
  Activity,
} from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, collection, db, doc, getDoc, onSnapshot, setDoc } from '../firebase';
import { apiFetch } from '../utils/apiClient';
import { upsertVillageBabyLog } from '../utils/villageSync';
import {
  deriveNonExtractableMonitorMediaKey,
  encryptMonitorMediaPayload,
  decryptMonitorMediaPayload,
  isEncryptedMonitorMedia,
  getVillageEncryptionKey,
  getOrCreateVillageEncryptionKey,
  setVillageEncryptionKey,
  getZeroKnowledgeWrappedMode,
} from '../utils/helpers';
import {
  listLocalMonitorClips,
  saveLocalMonitorClip,
  getLocalMonitorClipBlob,
  deleteLocalMonitorClip,
  formatBytesCompact,
  type LocalMonitorClipMeta,
} from '../utils/monitorClipStore';

interface BabyMonitorProps {
  onBack: () => void;
  onOpenSettings?: () => void;
  villageToken?: string;
  babyName?: string;
  babyAge?: string;
  parentName?: string;
  userRole?: 'admin' | 'family' | 'nanny';
  isSuperAdmin?: boolean;
}

interface RoomPeerSummary {
  peerId: string;
  displayName: string;
  userRole: 'admin' | 'family' | 'nanny' | string;
}

interface MonitorInsightEvent {
  id: string;
  timestamp: string;
  authorName: string;
  authorRole: 'admin' | 'family' | 'nanny' | string;
  state: string;
  severity: 'calm' | 'attention' | 'urgent';
  title: string;
  summary: string;
  safetyCheck: string;
  soothingTip: string;
  motionScore?: number;
  audioDb?: number;
}

interface VillageNoteEvent {
  id: string;
  fromName: string;
  fromRole: string;
  note: string;
  timestamp: string;
}

const DEFAULT_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 6,
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require',
};

function encodeInt16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64ToInt16(b64: string): Int16Array | null {
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer);
  } catch {
    return null;
  }
}

function downsampleTo16kInt16(floatSamples: Float32Array, inputRate: number): Int16Array {
  const targetRate = 16000;
  if (inputRate <= targetRate) {
    const out = new Int16Array(floatSamples.length);
    for (let i = 0; i < floatSamples.length; i++) {
      const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / targetRate;
  const newLength = Math.max(1, Math.floor(floatSamples.length / ratio));
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(floatSamples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += floatSamples[j];
      count++;
    }
    const sample = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

const ROLE_DISPLAY: Record<string, string> = {
  admin: 'Parent',
  family: 'Family Circle',
  nanny: 'Caregiver',
};

function getSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

function isIosSafariBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari;
}

export function sanitizeClipFilePrefix(rawName: string): string {
  const lower = (rawName || 'baby').toLowerCase();
  let collapsed = '';
  let lastWasUnderscore = true;
  for (let i = 0; i < lower.length && collapsed.length < 64; i++) {
    const code = lower.charCodeAt(i);
    const isAlphaNum = (code >= 97 && code <= 122) || (code >= 48 && code <= 57);
    if (isAlphaNum) {
      collapsed += lower[i];
      lastWasUnderscore = false;
    } else if (!lastWasUnderscore) {
      collapsed += '_';
      lastWasUnderscore = true;
    }
  }
  while (collapsed.endsWith('_')) {
    collapsed = collapsed.slice(0, -1);
  }
  return collapsed || 'baby';
}

function triggerPermanentClipDownload(blob: Blob, babyName: string, clipId: string, mimeType: string): boolean {
  if (typeof document === 'undefined' || !blob || blob.size === 0) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const ext = (mimeType || blob.type || '').includes('mp4') ? 'mp4' : 'webm';
  const safeName = sanitizeClipFilePrefix(babyName);
  a.download = `${safeName}_${clipId}.${ext}`;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return isIosSafariBrowser();
}

export const BabyMonitor: React.FC<BabyMonitorProps> = ({
  onBack,
  onOpenSettings,
  villageToken = localStorage.getItem('ama_village_sync_token') || '',
  babyName = 'Baby',
  babyAge = '',
  parentName = '',
  userRole = 'admin',
  isSuperAdmin = false,
}) => {
  const normalizedToken = (villageToken || '').trim();
  const hasValidVillageToken =
    /^[a-zA-Z0-9_-]{1,128}$/.test(normalizedToken) &&
    normalizedToken !== 'DEMO_VILLAGE' &&
    normalizedToken !== 'demo-village';

  const resolvedDisplayName =
    parentName.trim() ||
    auth.currentUser?.displayName?.trim() ||
    ROLE_DISPLAY[userRole] ||
    'Family Member';

  const [mode, setMode] = useState<'selection' | 'camera' | 'monitor'>('selection');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isViewerMuted, setIsViewerMuted] = useState(true);
  const [isActive, setIsActive] = useState(false);
  const [isLocalVideoReady, setIsLocalVideoReady] = useState(false);
  const [isRemoteVideoReady, setIsRemoteVideoReady] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'relay' | 'disconnected'>('idle');
  const [wsConnected, setWsConnected] = useState(false);
  const [authUid, setAuthUid] = useState<string>(() => auth.currentUser?.uid || '');
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraPermission, setCameraPermission] = useState<'granted' | 'prompt' | 'denied' | 'unknown'>('unknown');
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);

  // Room presence & live relay
  const [broadcasters, setBroadcasters] = useState<RoomPeerSummary[]>([]);
  const [viewers, setViewers] = useState<RoomPeerSummary[]>([]);
  const [onlineCount, setOnlineCount] = useState(0);
  const [relayFrameUrl, setRelayFrameUrl] = useState<string>('');
  const [forceRelayMode, setForceRelayMode] = useState(false);

  // On-device sensor meters & optional room check
  const [motionScore, setMotionScore] = useState(0);
  const [audioDb, setAudioDb] = useState(0);
  const [autoRoomCheckEnabled, setAutoRoomCheckEnabled] = useState(true);
  const [autoSaveAlertClips, setAutoSaveAlertClips] = useState(true);
  const [isAnalyzingFrame, setIsAnalyzingFrame] = useState(false);
  const [roomCheckErrorMsg, setRoomCheckErrorMsg] = useState('');
  const [roomQuestion, setRoomQuestion] = useState('');
  const [insights, setInsights] = useState<MonitorInsightEvent[]>([]);
  const [villageNotes, setVillageNotes] = useState<VillageNoteEvent[]>([]);
  const [noteInput, setNoteInput] = useState('');

  // Multi-instance Firestore signaling presence & Care Village metadata
  const villageMetaRef = useRef<{ ownerId: string; viewerUids: string[] } | null>(null);
  const [remoteMonitorActive, setRemoteMonitorActive] = useState(false);

  // Local IndexedDB Video Vault
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordingTag, setRecordingTag] = useState<'manual' | 'ai_alert'>('manual');
  const [localClips, setLocalClips] = useState<LocalMonitorClipMeta[]>([]);
  const [playingClip, setPlayingClip] = useState<{ meta: LocalMonitorClipMeta; url: string } | null>(null);
  const [toastNotice, setToastNotice] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const myPeerIdRef = useRef<string>('');
  const modeRef = useRef<'selection' | 'camera' | 'monitor'>('selection');
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const relayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const relayRecordCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevMotionPixelsRef = useRef<Uint8ClampedArray | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const broadcasterPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerTargetBroadcasterRef = useRef<string>('');
  const pendingViewerCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingBroadcasterCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const peerConnStatusRef = useRef<Map<string, string>>(new Map());

  // Cross-instance Firestore WebRTC fallback signaling (works without REDIS_URL)
  const firestoreCameraPcRef = useRef<RTCPeerConnection | null>(null);
  const firestoreViewerPcRef = useRef<RTCPeerConnection | null>(null);
  const firestoreHandshakeTimerRef = useRef<number | null>(null);
  const firestoreOfferHandledRef = useRef<string>('');
  const firestoreAnswerHandledRef = useRef<string>('');
  const pendingFsCameraCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingFsViewerCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const seenFsCandidateIdsRef = useRef<Set<string>>(new Set());
  const fsSessionStartMsRef = useRef<number>(Date.now());
  const initiateFirestoreViewerHandshakeRef = useRef<() => void>(() => {});

  const iceConfigRef = useRef<RTCConfiguration>(DEFAULT_ICE_CONFIG);
  const iceRestartCountsRef = useRef<Map<string, number>>(new Map());
  const monitorMediaKeyRef = useRef<CryptoKey | null>(null);
  const monitorMediaKeyPromiseRef = useRef<Promise<CryptoKey | null> | null>(null);
  const lastMediaKeyRefreshAtRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const broadcasterAudioProcRef = useRef<ScriptProcessorNode | null>(null);
  const broadcasterPcmBufferRef = useRef<number[]>([]);
  const viewerAudioCtxRef = useRef<AudioContext | null>(null);
  const viewerAudioGainRef = useRef<GainNode | null>(null);
  const viewerRelayAudioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const viewerAudioNextPlayAtRef = useRef<number>(0);

  const motionTimerRef = useRef<number | null>(null);
  const relayTimerRef = useRef<number | null>(null);
  const roomCheckHeartbeatTimerRef = useRef<number | null>(null);
  const lastRoomCheckAtRef = useRef<number>(0);
  const lastAutoClipAtRef = useRef<number>(0);
  const motionScoreRef = useRef<number>(0);
  const audioDbRef = useRef<number>(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingStartMsRef = useRef<number>(0);
  const recordingTickTimerRef = useRef<number | null>(null);
  const autoClipStopTimerRef = useRef<number | null>(null);
  const activeRecordingContextRef = useRef<{
    triggerType: 'manual' | 'ai_alert';
    aiTitle?: string;
    aiSummary?: string;
    severity?: 'calm' | 'attention' | 'urgent';
  }>({ triggerType: 'manual' });

  const autoRoomCheckRef = useRef(autoRoomCheckEnabled);
  autoRoomCheckRef.current = autoRoomCheckEnabled;
  const autoSaveRef = useRef(autoSaveAlertClips);
  autoSaveRef.current = autoSaveAlertClips;
  const forceRelayRef = useRef(forceRelayMode);
  forceRelayRef.current = forceRelayMode;
  const broadcastersRef = useRef(broadcasters);
  broadcastersRef.current = broadcasters;
  const viewersRef = useRef(viewers);
  viewersRef.current = viewers;
  const isViewerMutedRef = useRef(isViewerMuted);
  isViewerMutedRef.current = isViewerMuted;
  const isMicMutedRef = useRef(isMicMuted);
  isMicMutedRef.current = isMicMuted;
  const latestInsight = insights[0] || null;

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUid(user && !user.isAnonymous ? user.uid : '');
    });
    return () => unsub();
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? '' : prev));
    }, 3500);
  }, []);

  const refreshLocalClips = useCallback(async () => {
    const clips = await listLocalMonitorClips(hasValidVillageToken ? normalizedToken : undefined);
    setLocalClips(clips);
  }, [hasValidVillageToken, normalizedToken]);

  useEffect(() => {
    void refreshLocalClips();
  }, [refreshLocalClips]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const captureSnapshotFromActiveStage = useCallback(
    (maxWidth = 640, quality = 0.72): string | null => {
      const canvas = relayCanvasRef.current || document.createElement('canvas');
      relayCanvasRef.current = canvas;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      if (modeRef.current === 'camera' && localVideoRef.current && localVideoRef.current.videoWidth > 0) {
        const vw = localVideoRef.current.videoWidth;
        const vh = localVideoRef.current.videoHeight;
        const scale = Math.min(1, maxWidth / vw);
        canvas.width = Math.max(160, Math.round(vw * scale));
        canvas.height = Math.max(120, Math.round(vh * scale));
        ctx.drawImage(localVideoRef.current, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', quality);
      }

      if (modeRef.current === 'monitor') {
        if (remoteVideoRef.current && remoteVideoRef.current.videoWidth > 0) {
          const vw = remoteVideoRef.current.videoWidth;
          const vh = remoteVideoRef.current.videoHeight;
          const scale = Math.min(1, maxWidth / vw);
          canvas.width = Math.max(160, Math.round(vw * scale));
          canvas.height = Math.max(120, Math.round(vh * scale));
          ctx.drawImage(remoteVideoRef.current, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', quality);
        }
        if (relayFrameUrl.startsWith('data:image/')) {
          return relayFrameUrl;
        }
      }
      return null;
    },
    [relayFrameUrl]
  );

  const ensureMonitorMediaKey = useCallback(async (forceRefresh = false): Promise<CryptoKey | null> => {
    if (!forceRefresh && monitorMediaKeyRef.current) {
      return monitorMediaKeyRef.current;
    }
    if (!normalizedToken) return null;
    const pendingKeyPromise = monitorMediaKeyPromiseRef.current;
    if (!forceRefresh && pendingKeyPromise !== null) {
      return pendingKeyPromise;
    }

    const work = (async () => {
      try {
        let keyStr = getVillageEncryptionKey(normalizedToken);
        if ((!keyStr || forceRefresh) && auth.currentUser) {
          try {
            const keyRes = await apiFetch(`/api/crypto/village-key/${encodeURIComponent(normalizedToken)}`);
            if (keyRes.ok) {
              const keyJson = await keyRes.json().catch(() => null);
              if (!keyJson?.isZeroKnowledgeWrapped && typeof keyJson?.key === 'string' && keyJson.key.length >= 20) {
                setVillageEncryptionKey(normalizedToken, keyJson.key);
                keyStr = keyJson.key;
              }
            }
          } catch {
            // Fall through cleanly
          }
        }
        if (!keyStr && modeRef.current === 'camera' && auth.currentUser) {
          keyStr = getOrCreateVillageEncryptionKey(normalizedToken);
          if (!getZeroKnowledgeWrappedMode()) {
            void apiFetch(`/api/crypto/village-key/${encodeURIComponent(normalizedToken)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ key: keyStr }),
            }).catch(() => {});
          }
        }
        const derived = await deriveNonExtractableMonitorMediaKey(normalizedToken, keyStr || undefined);
        monitorMediaKeyRef.current = derived;
        return derived;
      } catch {
        return null;
      } finally {
        monitorMediaKeyPromiseRef.current = null;
      }
    })();

    monitorMediaKeyPromiseRef.current = work;
    return work;
  }, [normalizedToken]);

  const decryptMonitorPacketWithRetry = useCallback(
    async (encryptedMedia: string): Promise<any | null> => {
      if (!normalizedToken || !isEncryptedMonitorMedia(encryptedMedia)) return null;
      const key = await ensureMonitorMediaKey(false);
      if (!key) return null;
      try {
        return await decryptMonitorMediaPayload(key, normalizedToken, encryptedMedia);
      } catch {
        const now = Date.now();
        if (now - lastMediaKeyRefreshAtRef.current > 3000) {
          lastMediaKeyRefreshAtRef.current = now;
          monitorMediaKeyRef.current = null;
          const refreshedKey = await ensureMonitorMediaKey(true);
          if (refreshedKey) {
            return await decryptMonitorMediaPayload(refreshedKey, normalizedToken, encryptedMedia).catch(() => null);
          }
        }
        return null;
      }
    },
    [ensureMonitorMediaKey, normalizedToken]
  );

  const pushRelayFrameNow = useCallback(async () => {
    if (modeRef.current !== 'camera' || viewersRef.current.length === 0) return;
    const anyPeerPendingOrFailed =
      forceRelayRef.current ||
      viewersRef.current.some((v) => peerConnStatusRef.current.get(v.peerId) !== 'connected');
    if (!anyPeerPendingOrFailed) return;

    const mediaKey = await ensureMonitorMediaKey(false);
    if (!mediaKey || !normalizedToken) return;

    let frame = captureSnapshotFromActiveStage(480, 0.6);
    if (frame && frame.length >= 165_000) {
      frame = captureSnapshotFromActiveStage(360, 0.44);
    }
    if (!frame || frame.length >= 175_000) return;

    const encryptedMedia = await encryptMonitorMediaPayload(mediaKey, normalizedToken, {
      k: 'v',
      frameData: frame,
      motionScore: motionScoreRef.current,
      audioDb: audioDbRef.current,
    }).catch(() => '');

    if (encryptedMedia && encryptedMedia.length < 255_000) {
      sendWs({
        type: 'relay-frame',
        encryptedMedia,
      });
    }
  }, [captureSnapshotFromActiveStage, ensureMonitorMediaKey, normalizedToken, sendWs]);

  const stopRecordingInternal = useCallback(() => {
    if (autoClipStopTimerRef.current) {
      window.clearTimeout(autoClipStopTimerRef.current);
      autoClipStopTimerRef.current = null;
    }
    if (recordingTickTimerRef.current) {
      window.clearInterval(recordingTickTimerRef.current);
      recordingTickTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  const startLocalRecording = useCallback(
    (options?: {
      triggerType?: 'manual' | 'ai_alert';
      durationLimitMs?: number;
      aiTitle?: string;
      aiSummary?: string;
      severity?: 'calm' | 'attention' | 'urgent';
    }) => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

      let streamToRecord: MediaStream | null = null;
      if (modeRef.current === 'camera') {
        streamToRecord = localStreamRef.current;
      } else if (modeRef.current === 'monitor') {
        if (remoteStreamRef.current && remoteStreamRef.current.getTracks().length > 0 && !forceRelayRef.current) {
          streamToRecord = remoteStreamRef.current;
        } else if (relayRecordCanvasRef.current) {
          const canvasStream = relayRecordCanvasRef.current.captureStream(6);
          const relayAudioTracks = viewerRelayAudioDestRef.current?.stream?.getAudioTracks() || [];
          if (relayAudioTracks.length > 0) {
            streamToRecord = new MediaStream([
              ...canvasStream.getVideoTracks(),
              ...relayAudioTracks,
            ]);
          } else {
            streamToRecord = canvasStream;
          }
        }
      }

      if (!streamToRecord || typeof MediaRecorder === 'undefined') {
        setErrorMsg('No active video stream is available to record locally yet.');
        return;
      }

      const triggerType = options?.triggerType || 'manual';
      const thumbnail = captureSnapshotFromActiveStage(320, 0.65) || undefined;
      activeRecordingContextRef.current = {
        triggerType,
        aiTitle: options?.aiTitle,
        aiSummary: options?.aiSummary,
        severity: options?.severity,
      };

      try {
        const mimeType = getSupportedRecorderMimeType();
        const recorder = mimeType
          ? new MediaRecorder(streamToRecord, { mimeType })
          : new MediaRecorder(streamToRecord);

        recordedChunksRef.current = [];
        recordingStartMsRef.current = Date.now();
        setRecordingTag(triggerType);
        setRecordingSeconds(0);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = recordedChunksRef.current;
          recordedChunksRef.current = [];
          if (chunks.length === 0) return;

          const resolvedMime = mimeType || 'video/webm';
          const blob = new Blob(chunks, { type: resolvedMime });
          const durationSec = Math.max(1, Math.round((Date.now() - recordingStartMsRef.current) / 1000));
          const ctxMeta = activeRecordingContextRef.current;
          let savedId = createSecureId('clip');
          let savedMime = resolvedMime;
          try {
            const savedMeta = await saveLocalMonitorClip({
              blob,
              villageToken: normalizedToken,
              babyName,
              capturedByMode: modeRef.current === 'camera' ? 'camera' : 'monitor',
              durationSec,
              triggerType: ctxMeta.triggerType,
              aiTitle: ctxMeta.aiTitle,
              aiSummary: ctxMeta.aiSummary,
              severity: ctxMeta.severity,
              thumbnailDataUrl: thumbnail,
            });
            savedId = savedMeta.id;
            savedMime = savedMeta.mimeType;
            await refreshLocalClips();
            showToast(
              ctxMeta.triggerType === 'ai_alert'
                ? 'Alert clip downloaded to your device permanently.'
                : 'Recording downloaded to your device permanently.'
            );
          } catch {
            setErrorMsg('Browser storage is full — downloading recording directly to your device for safekeeping.');
          } finally {
            // Always trigger a permanent device download so recordings are never lost when browser storage clears
            triggerPermanentClipDownload(blob, babyName, savedId, savedMime);
          }
        };

        recorder.start(1000);
        mediaRecorderRef.current = recorder;
        setIsRecording(true);

        recordingTickTimerRef.current = window.setInterval(() => {
          setRecordingSeconds((prev) => prev + 1);
        }, 1000);

        if (options?.durationLimitMs && options.durationLimitMs > 0) {
          autoClipStopTimerRef.current = window.setTimeout(() => {
            stopRecordingInternal();
          }, options.durationLimitMs);
        }
      } catch {
        setErrorMsg('Video recording is not supported on this browser configuration.');
      }
    },
    [babyName, captureSnapshotFromActiveStage, normalizedToken, refreshLocalClips, showToast, stopRecordingInternal]
  );

  const runRoomCheck = useCallback(
    async (customQuestion = '', requestedBy?: string) => {
      if (isAnalyzingFrame) return;
      const dataUrl = captureSnapshotFromActiveStage(640, 0.72);
      if (!dataUrl) {
        setRoomCheckErrorMsg('Waiting for live video before checking the room.');
        return;
      }

      lastRoomCheckAtRef.current = Date.now();
      setIsAnalyzingFrame(true);
      setRoomCheckErrorMsg('');
      try {
        const res = await apiFetch('/api/ai/baby-monitor-analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: 'image/jpeg',
            babyName,
            babyAge,
            motionScore: motionScoreRef.current,
            audioDb: audioDbRef.current,
            question: customQuestion || (requestedBy ? `Requested live check by ${requestedBy}` : ''),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setRoomCheckErrorMsg(data?.error || 'Room check could not run right now. Live video remains active.');
          return;
        }

        const event: MonitorInsightEvent = {
          id: createSecureId('chk'),
          timestamp: data.timestamp || new Date().toISOString(),
          authorName: resolvedDisplayName,
          authorRole: userRole,
          state: data.state || 'observing',
          severity: data.severity === 'urgent' || data.severity === 'attention' ? data.severity : 'calm',
          title: data.title || 'Nursery Update',
          summary: data.summary || '',
          safetyCheck: data.safetyCheck || '',
          soothingTip: data.soothingTip || '',
          motionScore: data.motionScore,
          audioDb: data.audioDb,
        };

        setInsights((prev) => [event, ...prev.filter((item) => item.id !== event.id)].slice(0, 15));
        sendWs({ type: 'ai-insight', insight: event });
        const meta = villageMetaRef.current;
        if (hasValidVillageToken && authUid && meta?.ownerId && !isSuperAdmin) {
          void upsertVillageBabyLog({
            villageToken: normalizedToken,
            villageOwnerId: meta.ownerId,
            userId: authUid,
            authorName: resolvedDisplayName,
            authorRole: userRole,
            logType: 'observation',
            logId: event.id,
            date: event.timestamp.slice(0, 10),
            timestamp: event.timestamp,
            viewerUids: meta.viewerUids.slice(0, 25),
            payload: {
              source: 'baby_monitor',
              state: event.state,
              severity: event.severity,
              title: event.title,
              summary: event.summary,
              safetyCheck: event.safetyCheck,
              soothingTip: event.soothingTip,
              ...(typeof event.motionScore === 'number' ? { motionScore: event.motionScore } : {}),
              ...(typeof event.audioDb === 'number' ? { audioDb: event.audioDb } : {}),
            },
          }).catch(() => {});
        }

        // Auto-save short local alert clip on attention/urgent if enabled
        if (
          autoSaveRef.current &&
          (event.severity === 'attention' || event.severity === 'urgent') &&
          Date.now() - lastAutoClipAtRef.current > 45_000 &&
          (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive')
        ) {
          lastAutoClipAtRef.current = Date.now();
          startLocalRecording({
            triggerType: 'ai_alert',
            durationLimitMs: 10_000,
            aiTitle: event.title,
            aiSummary: event.summary,
            severity: event.severity,
          });
        }
      } catch {
        setRoomCheckErrorMsg('Could not reach room check service right now. Live video remains active.');
      } finally {
        setIsAnalyzingFrame(false);
      }
    },
    [
      authUid,
      babyAge,
      babyName,
      captureSnapshotFromActiveStage,
      hasValidVillageToken,
      isAnalyzingFrame,
      isSuperAdmin,
      normalizedToken,
      resolvedDisplayName,
      sendWs,
      startLocalRecording,
      userRole,
    ]
  );

  const runRoomCheckRef = useRef(runRoomCheck);
  runRoomCheckRef.current = runRoomCheck;

  const acquireCameraMediaStream = async (targetFacing: 'environment' | 'user' = facingMode): Promise<MediaStream> => {
    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('Camera access is not supported in this browser or requires a secure HTTPS connection.');
    }

    const attempts: MediaStreamConstraints[] = [
      { video: { facingMode: targetFacing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true },
      { video: { facingMode: targetFacing }, audio: true },
      { video: true, audio: true },
      { video: true, audio: false },
    ];

    let lastErr: any = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream.getVideoTracks().length > 0) {
          return stream;
        }
        stream.getTracks().forEach((t) => t.stop());
      } catch (err: any) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Could not open camera video track.');
  };

  const requestCameraPermissionPrompt = async (
    keepStream = false,
    targetFacing: 'environment' | 'user' = facingMode
  ): Promise<MediaStream | null> => {
    setIsRequestingCamera(true);
    setErrorMsg('');
    try {
      const stream = keepStream
        ? await acquireCameraMediaStream(targetFacing)
        : await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setCameraPermission('granted');
      if (!keepStream) {
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }
      return stream;
    } catch (err: any) {
      const errName = err?.name || '';
      const denied = errName === 'NotAllowedError' || errName === 'PermissionDeniedError';
      const notFound = errName === 'NotFoundError' || errName === 'DevicesNotFoundError';
      const inUse = errName === 'NotReadableError' || errName === 'TrackStartError' || errName === 'AbortError';
      setCameraPermission(denied ? 'denied' : 'unknown');
      setErrorMsg(
        denied
          ? 'Camera permission is blocked. Allow Camera & Microphone access in your browser address bar, then try again.'
          : notFound
          ? 'No camera was found on this device.'
          : inUse
          ? 'Camera is busy in another tab or app. Close the other camera app and try again.'
          : err?.message || 'Could not access camera or microphone. Please check device permissions.'
      );
      return null;
    } finally {
      setIsRequestingCamera(false);
    }
  };

  const closeBroadcasterPeer = useCallback((peerId: string) => {
    const pc = broadcasterPcsRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // Ignore
      }
      broadcasterPcsRef.current.delete(peerId);
    }
    pendingBroadcasterCandidatesRef.current.delete(peerId);
    peerConnStatusRef.current.delete(peerId);
  }, []);

  const stopSession = useCallback(
    async (stayConnectedRoom = true) => {
      stopRecordingInternal();
      setIsActive(false);
      setIsLocalVideoReady(false);
      setIsRemoteVideoReady(false);
      setConnectionStatus('idle');
      setRelayFrameUrl('');
      setMotionScore(0);
      setAudioDb(0);
      motionScoreRef.current = 0;
      audioDbRef.current = 0;
      prevMotionPixelsRef.current = null;

      if (motionTimerRef.current) {
        window.clearInterval(motionTimerRef.current);
        motionTimerRef.current = null;
      }
      if (relayTimerRef.current) {
        window.clearInterval(relayTimerRef.current);
        relayTimerRef.current = null;
      }
      if (roomCheckHeartbeatTimerRef.current) {
        window.clearInterval(roomCheckHeartbeatTimerRef.current);
        roomCheckHeartbeatTimerRef.current = null;
      }
      if (broadcasterAudioProcRef.current) {
        try {
          broadcasterAudioProcRef.current.disconnect();
        } catch {
          // Ignore
        }
        broadcasterAudioProcRef.current = null;
      }
      broadcasterPcmBufferRef.current = [];
      if (audioCtxRef.current) {
        try {
          await audioCtxRef.current.close();
        } catch {
          // Ignore
        }
        audioCtxRef.current = null;
        analyserRef.current = null;
      }
      if (viewerAudioCtxRef.current) {
        try {
          await viewerAudioCtxRef.current.close();
        } catch {
          // Ignore
        }
        viewerAudioCtxRef.current = null;
        viewerAudioGainRef.current = null;
        viewerRelayAudioDestRef.current = null;
        viewerAudioNextPlayAtRef.current = 0;
      }
      iceRestartCountsRef.current.clear();

      broadcasterPcsRef.current.forEach((pc) => {
        try {
          pc.close();
        } catch {
          // Ignore
        }
      });
      broadcasterPcsRef.current.clear();
      pendingBroadcasterCandidatesRef.current.clear();
      peerConnStatusRef.current.clear();

      if (firestoreHandshakeTimerRef.current) {
        window.clearTimeout(firestoreHandshakeTimerRef.current);
        firestoreHandshakeTimerRef.current = null;
      }
      if (firestoreCameraPcRef.current) {
        try {
          firestoreCameraPcRef.current.close();
        } catch {
          // Ignore
        }
        firestoreCameraPcRef.current = null;
      }
      if (firestoreViewerPcRef.current) {
        try {
          firestoreViewerPcRef.current.close();
        } catch {
          // Ignore
        }
        firestoreViewerPcRef.current = null;
      }
      pendingFsCameraCandidatesRef.current = [];
      pendingFsViewerCandidatesRef.current = [];
      firestoreOfferHandledRef.current = '';
      firestoreAnswerHandledRef.current = '';

      if (viewerPcRef.current) {
        try {
          viewerPcRef.current.close();
        } catch {
          // Ignore
        }
        viewerPcRef.current = null;
      }
      viewerTargetBroadcasterRef.current = '';
      pendingViewerCandidatesRef.current = [];

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
      remoteStreamRef.current = null;

      if (stayConnectedRoom) {
        sendWs({ type: 'set-mode', mode: 'idle' });
      }
    },
    [sendWs, stopRecordingInternal]
  );

  const stopSessionRef = useRef(stopSession);
  stopSessionRef.current = stopSession;

  // Create WebRTC Offer from Camera to a specific connected Village Viewer
  const createOfferForViewer = useCallback(
    async (viewerPeerId: string) => {
      if (modeRef.current !== 'camera' || !localStreamRef.current) return;
      const existingPc = broadcasterPcsRef.current.get(viewerPeerId);
      if (existingPc) {
        if (existingPc.connectionState === 'failed' || existingPc.connectionState === 'closed') {
          closeBroadcasterPeer(viewerPeerId);
        } else {
          return;
        }
      }

      const pc = new RTCPeerConnection(iceConfigRef.current);
      broadcasterPcsRef.current.set(viewerPeerId, pc);
      peerConnStatusRef.current.set(viewerPeerId, 'connecting');

      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWs({
            type: 'signal',
            targetPeerId: viewerPeerId,
            signalType: 'ice',
            payload: ev.candidate.toJSON(),
          });
        }
      };

      const attemptIceRestart = async () => {
        const attempts = iceRestartCountsRef.current.get(viewerPeerId) || 0;
        if (attempts >= 3 || modeRef.current !== 'camera' || pc.signalingState === 'closed') return;
        iceRestartCountsRef.current.set(viewerPeerId, attempts + 1);
        try {
          if (typeof pc.restartIce === 'function') pc.restartIce();
          const offer = await pc.createOffer({ iceRestart: true });
          await pc.setLocalDescription(offer);
          sendWs({
            type: 'signal',
            targetPeerId: viewerPeerId,
            signalType: 'offer',
            payload: { type: offer.type, sdp: offer.sdp },
          });
        } catch {
          // Cross-carrier WSS audio+video relay continues uninterrupted
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'disconnected') {
          void attemptIceRestart();
        } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          iceRestartCountsRef.current.set(viewerPeerId, 0);
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        peerConnStatusRef.current.set(viewerPeerId, state);
        if (state === 'connected') {
          setConnectionStatus('connected');
        } else if (state === 'failed' || state === 'disconnected') {
          setConnectionStatus(forceRelayRef.current ? 'relay' : 'connecting');
          void attemptIceRestart();
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'signal',
          targetPeerId: viewerPeerId,
          signalType: 'offer',
          payload: { type: offer.type, sdp: offer.sdp },
        });
      } catch {
        closeBroadcasterPeer(viewerPeerId);
      }
    },
    [closeBroadcasterPeer, sendWs]
  );

  const createOfferRef = useRef(createOfferForViewer);
  createOfferRef.current = createOfferForViewer;

  const attachRemoteStreamHandler = useCallback((pc: RTCPeerConnection) => {
    pc.ontrack = (ev) => {
      const stream = ev.streams[0] || new MediaStream([ev.track]);
      if (!stream) return;
      remoteStreamRef.current = stream;
      const el = remoteVideoRef.current;
      if (el) {
        if (el.srcObject !== stream) {
          el.srcObject = stream;
        }
        el.muted = isViewerMutedRef.current;
        el.play().catch(() => {
          el.muted = true;
          setIsViewerMuted(true);
          el.play().catch(() => {});
        });
      }
      setIsRemoteVideoReady(true);
      setConnectionStatus('connected');
    };
  }, []);

  // Handle incoming Offer on Viewer device from Nursery Camera
  const handleOfferFromBroadcaster = useCallback(
    async (fromPeerId: string, sdpPayload: RTCSessionDescriptionInit) => {
      if (modeRef.current !== 'monitor') return;
      const canRenegotiateExisting =
        viewerPcRef.current &&
        viewerTargetBroadcasterRef.current === fromPeerId &&
        viewerPcRef.current.signalingState !== 'closed';

      const pc = canRenegotiateExisting
        ? viewerPcRef.current!
        : new RTCPeerConnection(iceConfigRef.current);

      if (!canRenegotiateExisting) {
        if (viewerPcRef.current) {
          try {
            viewerPcRef.current.close();
          } catch {
            // Ignore
          }
        }
        viewerTargetBroadcasterRef.current = fromPeerId;
        pendingViewerCandidatesRef.current = [];
        viewerPcRef.current = pc;

        pc.onicecandidate = (ev) => {
          if (ev.candidate) {
            sendWs({
              type: 'signal',
              targetPeerId: fromPeerId,
              signalType: 'ice',
              payload: ev.candidate.toJSON(),
            });
          }
        };

        attachRemoteStreamHandler(pc);

        pc.onconnectionstatechange = () => {
          const state = pc.connectionState;
          if (state === 'connected') {
            setConnectionStatus('connected');
          } else if (state === 'failed' || state === 'disconnected') {
            setConnectionStatus((prev) => (prev === 'relay' || relayFrameUrl ? 'relay' : 'connecting'));
          }
        };
      }

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdpPayload));
        const queued = [...pendingViewerCandidatesRef.current];
        pendingViewerCandidatesRef.current = [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'signal',
          targetPeerId: fromPeerId,
          signalType: 'answer',
          payload: { type: answer.type, sdp: answer.sdp },
        });
      } catch {
        // Relay video + audio frames continue seamlessly if P2P hits firewall
      }
    },
    [relayFrameUrl, sendWs]
  );

  const handleOfferRef = useRef(handleOfferFromBroadcaster);
  handleOfferRef.current = handleOfferFromBroadcaster;

  // Connect WebSocket room whenever authenticated & Care Village is linked
  useEffect(() => {
    if (isSuperAdmin || !hasValidVillageToken || !authUid || !auth.currentUser || auth.currentUser.isAnonymous) {
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let permanentClose = false;

    const connectWs = async () => {
      if (cancelled || permanentClose || !auth.currentUser) return;
      try {
        // Fetch zero-config public STUN configuration before opening signaling
        try {
          const iceRes = await apiFetch('/api/monitor/ice-config');
          if (iceRes.ok) {
            const iceJson = await iceRes.json().catch(() => null);
            if (Array.isArray(iceJson?.iceServers) && iceJson.iceServers.length > 0) {
              iceConfigRef.current = {
                iceServers: iceJson.iceServers,
                iceCandidatePoolSize: Number(iceJson.iceCandidatePoolSize) || 6,
                bundlePolicy: 'max-bundle',
                rtcpMuxPolicy: 'require',
              };
            }
          }
        } catch {
          iceConfigRef.current = DEFAULT_ICE_CONFIG;
        }
        if (cancelled) return;

        const idToken = await auth.currentUser.getIdToken();
        if (cancelled) return;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws/monitor`);
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) {
            ws.close();
            return;
          }
          setWsConnected(true);
          ws.send(
            JSON.stringify({
              type: 'auth',
              token: idToken,
              villageToken: normalizedToken,
              displayName: resolvedDisplayName,
              userRole,
              mode:
                modeRef.current === 'camera'
                  ? 'broadcaster'
                  : modeRef.current === 'monitor'
                  ? 'viewer'
                  : 'idle',
            })
          );
        };

        ws.onmessage = async (ev) => {
          let data: any;
          try {
            data = JSON.parse(ev.data);
          } catch {
            return;
          }
          if (!data || typeof data.type !== 'string') return;

          if (data.type === 'authenticated') {
            myPeerIdRef.current = data.peerId || '';
            setBroadcasters(Array.isArray(data.broadcasters) ? data.broadcasters : []);
            setViewers(Array.isArray(data.viewers) ? data.viewers : []);
            setOnlineCount(Number(data.onlineCount) || 0);
            if (Array.isArray(data.recentInsights) && data.recentInsights.length > 0) {
              setInsights((prev) => (prev.length > 0 ? prev : data.recentInsights));
            }
            if (modeRef.current === 'camera') {
              sendWs({ type: 'set-mode', mode: 'broadcaster' });
              if (Array.isArray(data.viewers)) {
                data.viewers.forEach((v: RoomPeerSummary) => {
                  if (v.peerId !== myPeerIdRef.current) {
                    void createOfferRef.current(v.peerId);
                  }
                });
              }
              void pushRelayFrameNow();
            } else if (modeRef.current === 'monitor') {
              sendWs({ type: 'set-mode', mode: 'viewer' });
            }
            return;
          }

          if (data.type === 'room-state') {
            const nextBroadcasters: RoomPeerSummary[] = Array.isArray(data.broadcasters) ? data.broadcasters : [];
            const nextViewers: RoomPeerSummary[] = Array.isArray(data.viewers) ? data.viewers : [];
            setBroadcasters(nextBroadcasters);
            setViewers(nextViewers);
            setOnlineCount(Number(data.onlineCount) || 0);

            if (modeRef.current === 'camera') {
              const activeViewerIds = new Set(nextViewers.map((v) => v.peerId));
              broadcasterPcsRef.current.forEach((_pc, peerId) => {
                if (!activeViewerIds.has(peerId)) {
                  closeBroadcasterPeer(peerId);
                }
              });
              let addedViewer = false;
              nextViewers.forEach((v) => {
                if (v.peerId !== myPeerIdRef.current) {
                  const existing = broadcasterPcsRef.current.get(v.peerId);
                  if (!existing || existing.connectionState === 'failed' || existing.connectionState === 'closed') {
                    addedViewer = true;
                    void createOfferRef.current(v.peerId);
                  }
                }
              });
              if (addedViewer) {
                window.setTimeout(() => pushRelayFrameNow(), 150);
              }
            }
            return;
          }

          if (data.type === 'peer-left') {
            closeBroadcasterPeer(data.peerId);
            if (modeRef.current === 'monitor' && data.peerId === viewerTargetBroadcasterRef.current) {
              setRelayFrameUrl('');
              setIsRemoteVideoReady(false);
              setConnectionStatus('connecting');
            }
            return;
          }

          if (data.type === 'signal') {
            const fromPeerId = String(data.fromPeerId || '');
            if (data.signalType === 'offer' && modeRef.current === 'monitor') {
              await handleOfferRef.current(fromPeerId, data.payload);
            } else if (data.signalType === 'answer' && modeRef.current === 'camera') {
              const pc = broadcasterPcsRef.current.get(fromPeerId);
              if (pc && (pc.signalingState === 'have-local-offer' || !pc.remoteDescription)) {
                await pc.setRemoteDescription(new RTCSessionDescription(data.payload)).catch(() => {});
                const queued = pendingBroadcasterCandidatesRef.current.get(fromPeerId) || [];
                pendingBroadcasterCandidatesRef.current.delete(fromPeerId);
                for (const cand of queued) {
                  await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }
              }
            } else if (data.signalType === 'ice') {
              if (modeRef.current === 'camera') {
                const pc = broadcasterPcsRef.current.get(fromPeerId);
                if (pc?.remoteDescription) {
                  await pc.addIceCandidate(new RTCIceCandidate(data.payload)).catch(() => {});
                } else {
                  const arr = pendingBroadcasterCandidatesRef.current.get(fromPeerId) || [];
                  arr.push(data.payload);
                  pendingBroadcasterCandidatesRef.current.set(fromPeerId, arr);
                }
              } else if (modeRef.current === 'monitor') {
                const pc = viewerPcRef.current;
                if (pc?.remoteDescription) {
                  await pc.addIceCandidate(new RTCIceCandidate(data.payload)).catch(() => {});
                } else {
                  pendingViewerCandidatesRef.current.push(data.payload);
                }
              }
            }
            return;
          }

          if (data.type === 'relay-frame' && modeRef.current === 'monitor') {
            if (typeof data.encryptedMedia === 'string') {
              const decoded = await decryptMonitorPacketWithRetry(data.encryptedMedia);
              if (
                decoded &&
                decoded.k === 'v' &&
                typeof decoded.frameData === 'string' &&
                decoded.frameData.startsWith('data:image/jpeg;base64,')
              ) {
                setRelayFrameUrl(decoded.frameData);
                if (typeof decoded.motionScore === 'number') setMotionScore(decoded.motionScore);
                if (typeof decoded.audioDb === 'number') setAudioDb(decoded.audioDb);
                setConnectionStatus((prev) => (prev === 'connected' && !forceRelayRef.current ? 'connected' : 'relay'));

                // Draw decrypted frame onto hidden relay recording canvas
                const recCanvas = relayRecordCanvasRef.current;
                if (recCanvas) {
                  const img = new Image();
                  img.onload = () => {
                    const ctx = recCanvas.getContext('2d');
                    if (ctx) {
                      recCanvas.width = img.width || 480;
                      recCanvas.height = img.height || 360;
                      ctx.drawImage(img, 0, 0, recCanvas.width, recCanvas.height);
                    }
                  };
                  img.src = decoded.frameData;
                }
              }
            }
            return;
          }

          if (data.type === 'relay-audio' && modeRef.current === 'monitor') {
            const shouldUseRelayAudio =
              forceRelayRef.current ||
              !remoteStreamRef.current ||
              viewerPcRef.current?.connectionState !== 'connected';
            if (!shouldUseRelayAudio || typeof data.encryptedMedia !== 'string') return;

            const decoded = await decryptMonitorPacketWithRetry(data.encryptedMedia);
            if (!decoded || decoded.k !== 'a' || typeof decoded.pcmB64 !== 'string') return;

            const samplesInt16 = decodeBase64ToInt16(decoded.pcmB64);
            if (!samplesInt16 || samplesInt16.length === 0) return;

            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (!AudioCtx) return;

            if (!viewerAudioCtxRef.current) {
              const ctx = new AudioCtx();
              const gain = ctx.createGain();
              gain.gain.value = isViewerMutedRef.current ? 0 : 1;
              const recDest = ctx.createMediaStreamDestination();
              gain.connect(ctx.destination);
              gain.connect(recDest);
              viewerAudioCtxRef.current = ctx;
              viewerAudioGainRef.current = gain;
              viewerRelayAudioDestRef.current = recDest;
              viewerAudioNextPlayAtRef.current = ctx.currentTime + 0.05;
            }

            const ctx = viewerAudioCtxRef.current;
            const gain = viewerAudioGainRef.current;
            if (!ctx || !gain) return;
            if (ctx.state === 'suspended' && !isViewerMutedRef.current) {
              void ctx.resume().catch(() => {});
            }

            const sampleRate = Number(decoded.sampleRate) || 16000;
            const audioBuf = ctx.createBuffer(1, samplesInt16.length, sampleRate);
            const channel = audioBuf.getChannelData(0);
            for (let i = 0; i < samplesInt16.length; i++) {
              channel[i] = samplesInt16[i] / 32768;
            }
            const src = ctx.createBufferSource();
            src.buffer = audioBuf;
            src.connect(gain);

            const now = ctx.currentTime;
            if (viewerAudioNextPlayAtRef.current < now || viewerAudioNextPlayAtRef.current > now + 0.45) {
              viewerAudioNextPlayAtRef.current = now + 0.04;
            }
            src.start(viewerAudioNextPlayAtRef.current);
            viewerAudioNextPlayAtRef.current += audioBuf.duration;
            return;
          }

          if (data.type === 'ai-insight' && data.insight) {
            const incoming = data.insight as MonitorInsightEvent;
            setInsights((prev) => {
              if (prev.some((i) => i.id === incoming.id)) return prev;
              return [incoming, ...prev].slice(0, 15);
            });
            return;
          }

          if (data.type === 'request-ai-check' && modeRef.current === 'camera') {
            void runRoomCheckRef.current(data.question || '', data.fromName);
            return;
          }

          if (data.type === 'village-note') {
            setVillageNotes((prev) => [
              {
                id: data.id || String(Date.now()),
                fromName: data.fromName || 'Family',
                fromRole: data.fromRole || 'family',
                note: data.note || '',
                timestamp: data.timestamp || new Date().toISOString(),
              },
              ...prev,
            ].slice(0, 10));
            return;
          }

          if (data.type === 'error' && data.error) {
            setErrorMsg(String(data.error));
          }
        };

        ws.onclose = (ev) => {
          setWsConnected(false);
          if (ev.code === 4002 || ev.code === 4003) {
            permanentClose = true;
            return;
          }
          if (!cancelled) {
            reconnectTimer = window.setTimeout(connectWs, 2500);
          }
        };
      } catch {
        setWsConnected(false);
        if (!cancelled && !permanentClose) {
          reconnectTimer = window.setTimeout(connectWs, 3000);
        }
      }
    };

    void connectWs();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
    };
  }, [authUid, closeBroadcasterPeer, hasValidVillageToken, isSuperAdmin, normalizedToken, pushRelayFrameNow, resolvedDisplayName, sendWs, userRole]);

  // Cross-instance Firestore signaling presence, SDP offer/answer & ICE candidate exchange (zero-config, no REDIS_URL needed)
  useEffect(() => {
    if (isSuperAdmin || !hasValidVillageToken || !authUid || !auth.currentUser || auth.currentUser.isAnonymous) {
      villageMetaRef.current = null;
      setRemoteMonitorActive(false);
      return;
    }

    let cancelled = false;
    seenFsCandidateIdsRef.current.clear();

    const writeFsCandidate = async (from: 'camera' | 'viewer', cand: RTCIceCandidate) => {
      if (cancelled || !cand.candidate || cand.candidate.length >= 4096) return;
      const json = cand.toJSON();
      await setDoc(
        doc(db, 'monitors', normalizedToken, 'candidates', createSecureId('cand')),
        {
          candidate: cand.candidate,
          from,
          timestamp: Date.now(),
          ...(json.sdpMid !== undefined ? { sdpMid: json.sdpMid } : {}),
          ...(json.sdpMLineIndex !== undefined ? { sdpMLineIndex: json.sdpMLineIndex } : {}),
          ...(json.usernameFragment !== undefined ? { usernameFragment: json.usernameFragment } : {}),
        }
      ).catch(() => {});
    };

    const handleCameraFirestoreOffer = async (offer: { type?: string; sdp?: string }) => {
      if (cancelled || modeRef.current !== 'camera' || !localStreamRef.current) return;
      if (!offer?.sdp || offer.sdp.length >= 16384 || offer.sdp === firestoreOfferHandledRef.current) return;
      firestoreOfferHandledRef.current = offer.sdp;

      if (firestoreCameraPcRef.current) {
        try {
          firestoreCameraPcRef.current.close();
        } catch {
          // Ignore
        }
      }

      const pc = new RTCPeerConnection(iceConfigRef.current);
      firestoreCameraPcRef.current = pc;
      pendingFsCameraCandidatesRef.current = [];

      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void writeFsCandidate('camera', ev.candidate);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setConnectionStatus('connected');
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: (offer.type as RTCSdpType) || 'offer', sdp: offer.sdp }));
        const queued = [...pendingFsCameraCandidatesRef.current];
        pendingFsCameraCandidatesRef.current = [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (answer.sdp && answer.sdp.length < 16384) {
          const meta = villageMetaRef.current;
          await setDoc(
            doc(db, 'monitors', normalizedToken),
            {
              villageToken: normalizedToken,
              ...(meta?.ownerId ? { ownerId: meta.ownerId } : {}),
              updatedBy: authUid,
              updatedAt: Date.now(),
              answer: { type: String(answer.type), sdp: answer.sdp },
            },
            { merge: true }
          ).catch(() => {});
        }
      } catch {
        // Ignore transient Firestore SDP errors
      }
    };

    const handleViewerFirestoreAnswer = async (answer: { type?: string; sdp?: string }) => {
      if (cancelled || modeRef.current !== 'monitor' || !firestoreViewerPcRef.current) return;
      if (!answer?.sdp || answer.sdp === firestoreAnswerHandledRef.current) return;
      const pc = firestoreViewerPcRef.current;
      if (pc.signalingState !== 'have-local-offer') return;
      firestoreAnswerHandledRef.current = answer.sdp;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription({ type: (answer.type as RTCSdpType) || 'answer', sdp: answer.sdp }));
        const queued = [...pendingFsViewerCandidatesRef.current];
        pendingFsViewerCandidatesRef.current = [];
        for (const cand of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
      } catch {
        // Ignore transient answer application errors
      }
    };

    initiateFirestoreViewerHandshakeRef.current = () => {
      if (cancelled || modeRef.current !== 'monitor') return;
      if (viewerPcRef.current?.connectionState === 'connected') return;
      if (firestoreViewerPcRef.current && firestoreViewerPcRef.current.connectionState !== 'failed' && firestoreViewerPcRef.current.connectionState !== 'closed') {
        return;
      }

      fsSessionStartMsRef.current = Date.now() - 2000;
      firestoreAnswerHandledRef.current = '';
      pendingFsViewerCandidatesRef.current = [];
      const bufferedOutgoing: RTCIceCandidate[] = [];
      let offerDocPersisted = false;

      const pc = new RTCPeerConnection(iceConfigRef.current);
      firestoreViewerPcRef.current = pc;
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });

      attachRemoteStreamHandler(pc);

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        if (offerDocPersisted) {
          void writeFsCandidate('viewer', ev.candidate);
        } else {
          bufferedOutgoing.push(ev.candidate);
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setConnectionStatus('connected');
        }
      };

      void pc
        .createOffer()
        .then(async (offer) => {
          if (cancelled || modeRef.current !== 'monitor') return;
          await pc.setLocalDescription(offer);
          if (!offer.sdp || offer.sdp.length >= 16384) return;
          const meta = villageMetaRef.current;
          await setDoc(
            doc(db, 'monitors', normalizedToken),
            {
              villageToken: normalizedToken,
              ...(meta?.ownerId ? { ownerId: meta.ownerId } : {}),
              updatedBy: authUid,
              updatedAt: Date.now(),
              offer: { type: String(offer.type), sdp: offer.sdp },
            },
            { merge: true }
          );
          offerDocPersisted = true;
          for (const c of bufferedOutgoing) {
            void writeFsCandidate('viewer', c);
          }
        })
        .catch(() => {});
    };

    void getDoc(doc(db, 'villages', normalizedToken))
      .then((snap) => {
        if (cancelled || !snap.exists()) return;
        const vData = snap.data() as { ownerId?: string; memberUids?: string[] };
        const ownerId = typeof vData.ownerId === 'string' ? vData.ownerId : '';
        if (!ownerId) return;
        const members = Array.isArray(vData.memberUids) ? vData.memberUids.map(String) : [];
        const viewersSet = new Set<string>([ownerId, authUid, ...members]);
        villageMetaRef.current = { ownerId, viewerUids: Array.from(viewersSet).slice(0, 25) };
      })
      .catch(() => {});

    const unsubMonitor = onSnapshot(
      doc(db, 'monitors', normalizedToken),
      (snap) => {
        if (cancelled || !snap.exists()) {
          setRemoteMonitorActive(false);
          return;
        }
        const mData = snap.data() as {
          updatedAt?: number;
          updatedBy?: string;
          offer?: { type?: string; sdp?: string };
          answer?: { type?: string; sdp?: string };
        };
        const fresh = typeof mData.updatedAt === 'number' && Date.now() - mData.updatedAt < 90_000;
        const otherDeviceStreaming = modeRef.current !== 'camera';
        setRemoteMonitorActive(Boolean(fresh && otherDeviceStreaming));

        if (fresh && mData.offer?.sdp && modeRef.current === 'camera') {
          void handleCameraFirestoreOffer(mData.offer);
        }
        if (fresh && mData.answer?.sdp && modeRef.current === 'monitor') {
          void handleViewerFirestoreAnswer(mData.answer);
        }
      },
      () => {
        setRemoteMonitorActive(false);
      }
    );

    const unsubCandidates = onSnapshot(
      collection(db, 'monitors', normalizedToken, 'candidates'),
      (snap) => {
        if (cancelled) return;
        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          if (seenFsCandidateIdsRef.current.has(change.doc.id)) return;
          seenFsCandidateIdsRef.current.add(change.doc.id);
          const cData = change.doc.data() as {
            candidate?: string;
            from?: 'camera' | 'viewer';
            timestamp?: number;
            sdpMid?: string | null;
            sdpMLineIndex?: number | null;
            usernameFragment?: string | null;
          };
          if (!cData?.candidate || typeof cData.timestamp !== 'number') return;
          if (cData.timestamp < fsSessionStartMsRef.current - 10_000) return;
          const init: RTCIceCandidateInit = {
            candidate: cData.candidate,
            ...(cData.sdpMid !== undefined ? { sdpMid: cData.sdpMid } : {}),
            ...(cData.sdpMLineIndex !== undefined ? { sdpMLineIndex: cData.sdpMLineIndex } : {}),
            ...(cData.usernameFragment !== undefined ? { usernameFragment: cData.usernameFragment } : {}),
          };

          if (cData.from === 'viewer' && modeRef.current === 'camera') {
            const pc = firestoreCameraPcRef.current;
            if (pc?.remoteDescription) {
              void pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
            } else {
              pendingFsCameraCandidatesRef.current.push(init);
            }
          } else if (cData.from === 'camera' && modeRef.current === 'monitor') {
            const pc = firestoreViewerPcRef.current;
            if (pc?.remoteDescription) {
              void pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
            } else {
              pendingFsViewerCandidatesRef.current.push(init);
            }
          }
        });
      },
      () => {}
    );

    const publishPresence = () => {
      if (cancelled || modeRef.current !== 'camera') return;
      const meta = villageMetaRef.current;
      void setDoc(
        doc(db, 'monitors', normalizedToken),
        {
          villageToken: normalizedToken,
          ...(meta?.ownerId ? { ownerId: meta.ownerId } : {}),
          updatedBy: authUid,
          updatedAt: Date.now(),
        },
        { merge: true }
      ).catch(() => {});
    };

    const heartbeat = window.setInterval(publishPresence, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(heartbeat);
      unsubCandidates();
      unsubMonitor();
    };
  }, [authUid, hasValidVillageToken, isSuperAdmin, normalizedToken]);

  // Camera permission probe on mount (non-blocking) + unmount-only cleanup
  useEffect(() => {
    let active = true;
    const checkPermission = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
      try {
        if (navigator.permissions?.query) {
          const permStatus = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (!active) return;
          setCameraPermission(permStatus.state as any);
          permStatus.onchange = () => {
            if (active) setCameraPermission(permStatus.state as any);
          };
        }
      } catch {
        // Fallback silently; user can press Allow Camera Access or Start Camera Stream
      }
    };

    if (!isSuperAdmin) {
      void checkPermission();
    }
    return () => {
      active = false;
      void stopSessionRef.current(false);
    };
  }, [isSuperAdmin]);

  // Callback refs ensure <video> elements receive srcObject immediately upon mounting
  const setLocalVideoEl = useCallback((el: HTMLVideoElement | null) => {
    localVideoRef.current = el;
    if (el && localStreamRef.current) {
      if (el.srcObject !== localStreamRef.current) {
        el.srcObject = localStreamRef.current;
      }
      el.muted = true;
      el.playsInline = true;
      el.play().catch(() => {});
    }
  }, []);

  const setRemoteVideoEl = useCallback((el: HTMLVideoElement | null) => {
    remoteVideoRef.current = el;
    if (el && remoteStreamRef.current) {
      if (el.srcObject !== remoteStreamRef.current) {
        el.srcObject = remoteStreamRef.current;
      }
      el.muted = isViewerMutedRef.current;
      el.playsInline = true;
      el.play().catch(() => {
        el.muted = true;
        setIsViewerMuted(true);
        el.play().catch(() => {});
      });
    }
  }, []);

  // Also re-sync <video> elements if active stream or mode updates after mount
  useEffect(() => {
    if (mode === 'camera' && localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.muted = true;
      localVideoRef.current.play().catch(() => {});
    }
    if (mode === 'monitor' && remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.muted = isViewerMutedRef.current;
      remoteVideoRef.current.play().catch(() => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.muted = true;
          setIsViewerMuted(true);
          remoteVideoRef.current.play().catch(() => {});
        }
      });
    }
  }, [mode, isActive, connectionStatus]);

  const startCameraMode = async (targetFacing: 'environment' | 'user' = facingMode) => {
    setErrorMsg('');
    setRoomCheckErrorMsg('');
    if (!auth.currentUser || !hasValidVillageToken) {
      setErrorMsg('Please sign in and connect an active Care Village in Settings before starting the baby monitor.');
      return;
    }

    // Release any open camera/stream BEFORE opening a new camera to avoid device lock errors
    await stopSession(true);

    const stream = await requestCameraPermissionPrompt(true, targetFacing);
    if (!stream) return;

    localStreamRef.current = stream;
    setIsMicMuted(false);
    setIsLocalVideoReady(false);
    setMode('camera');
    modeRef.current = 'camera';
    setIsActive(true);
    setConnectionStatus('connected');

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.muted = true;
      localVideoRef.current.play().catch(() => {});
    }

    // Attach local audio meter + cross-carrier WSS audio streaming pipeline
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx && stream.getAudioTracks().length > 0) {
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => {});
        }
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const proc = audioCtx.createScriptProcessor(2048, 1, 1);
        const silentSink = audioCtx.createGain();
        silentSink.gain.value = 0;
        proc.onaudioprocess = (ev) => {
          if (modeRef.current !== 'camera' || isMicMutedRef.current || viewersRef.current.length === 0) {
            return;
          }
          const anyNeedsRelay =
            forceRelayRef.current ||
            viewersRef.current.some((v) => peerConnStatusRef.current.get(v.peerId) !== 'connected');
          if (!anyNeedsRelay) return;

          const inputData = ev.inputBuffer.getChannelData(0);
          const int16Chunk = downsampleTo16kInt16(inputData, audioCtx.sampleRate);
          for (let i = 0; i < int16Chunk.length; i++) {
            broadcasterPcmBufferRef.current.push(int16Chunk[i]);
          }
          if (broadcasterPcmBufferRef.current.length >= 2000) {
            const batch = new Int16Array(broadcasterPcmBufferRef.current.splice(0, 2000));
            const pcmB64 = encodeInt16ToBase64(batch);
            const activeMediaKey = monitorMediaKeyRef.current;
            if (pcmB64.length < 24_000 && normalizedToken) {
              if (activeMediaKey) {
                void encryptMonitorMediaPayload(activeMediaKey, normalizedToken, {
                  k: 'a',
                  pcmB64,
                  sampleRate: 16000,
                })
                  .then((encryptedMedia) => {
                    if (encryptedMedia.length < 47_000) {
                      sendWs({
                        type: 'relay-audio',
                        encryptedMedia,
                      });
                    }
                  })
                  .catch(() => {});
              } else {
                void ensureMonitorMediaKey(false);
              }
            }
          }
        };
        source.connect(proc);
        proc.connect(silentSink);
        silentSink.connect(audioCtx.destination);

        audioCtxRef.current = audioCtx;
        analyserRef.current = analyser;
        broadcasterAudioProcRef.current = proc;
      }
    } catch {
      // Audio meter optional
    }

    // Motion & sound monitoring loop (1s interval, 100% on-device)
    const motionCanvas = document.createElement('canvas');
    motionCanvas.width = 96;
    motionCanvas.height = 72;
    const motionCtx = motionCanvas.getContext('2d');
    const audioBins = new Uint8Array(128);

    motionTimerRef.current = window.setInterval(() => {
      let currentMotion = 0;
      if (motionCtx && localVideoRef.current && localVideoRef.current.videoWidth > 0) {
        motionCtx.drawImage(localVideoRef.current, 0, 0, 96, 72);
        const frame = motionCtx.getImageData(0, 0, 96, 72).data;
        if (prevMotionPixelsRef.current) {
          let changed = 0;
          const prev = prevMotionPixelsRef.current;
          for (let i = 0; i < frame.length; i += 16) {
            const diff =
              Math.abs(frame[i] - prev[i]) +
              Math.abs(frame[i + 1] - prev[i + 1]) +
              Math.abs(frame[i + 2] - prev[i + 2]);
            if (diff > 65) changed++;
          }
          const sampledPixels = frame.length / 16;
          currentMotion = Math.min(100, Math.round((changed / sampledPixels) * 180));
        }
        prevMotionPixelsRef.current = new Uint8ClampedArray(frame);
      }

      let currentDb = 0;
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(audioBins);
        let sum = 0;
        for (let i = 0; i < audioBins.length; i++) sum += audioBins[i];
        const avg = sum / audioBins.length;
        currentDb = Math.min(100, Math.round((avg / 140) * 100));
      }

      motionScoreRef.current = currentMotion;
      audioDbRef.current = currentDb;
      setMotionScore(currentMotion);
      setAudioDb(currentDb);

      // Event-driven room check with 25s cooldown
      if (
        autoRoomCheckRef.current &&
        (currentMotion >= 26 || currentDb >= 36) &&
        Date.now() - lastRoomCheckAtRef.current > 25_000
      ) {
        void runRoomCheckRef.current('');
      }
    }, 1000);

    // Cross-carrier / strict-NAT encrypted WSS frame relay (~5-6 FPS) when peers aren't direct P2P
    relayTimerRef.current = window.setInterval(() => {
      void pushRelayFrameNow();
    }, 180);

    // Periodic calm room check every 60s when enabled
    roomCheckHeartbeatTimerRef.current = window.setInterval(() => {
      if (autoRoomCheckRef.current && Date.now() - lastRoomCheckAtRef.current > 55_000) {
        void runRoomCheckRef.current('');
      }
    }, 15_000);

    // Announce camera online to Care Village room & Firestore presence immediately
    fsSessionStartMsRef.current = Date.now() - 2000;
    const meta = villageMetaRef.current;
    void setDoc(
      doc(db, 'monitors', normalizedToken),
      {
        villageToken: normalizedToken,
        ...(meta?.ownerId ? { ownerId: meta.ownerId } : {}),
        updatedBy: authUid,
        updatedAt: Date.now(),
      },
      { merge: true }
    ).catch(() => {});
    sendWs({ type: 'set-mode', mode: 'broadcaster' });
    viewersRef.current.forEach((v) => {
      if (v.peerId !== myPeerIdRef.current) {
        void createOfferRef.current(v.peerId);
      }
    });

    // Run initial room check once video warms up
    window.setTimeout(() => {
      if (modeRef.current === 'camera' && autoRoomCheckRef.current) {
        void runRoomCheckRef.current('');
      }
    }, 2200);
  };

  const startMonitorMode = async () => {
    setErrorMsg('');
    setRoomCheckErrorMsg('');
    if (!auth.currentUser || !hasValidVillageToken) {
      setErrorMsg('Please sign in and connect an active Care Village in Settings before watching the baby monitor.');
      return;
    }
    await stopSession(true);
    setMode('monitor');
    modeRef.current = 'monitor';
    setIsActive(true);
    setConnectionStatus('connecting');
    sendWs({ type: 'set-mode', mode: 'viewer' });

    // If broadcaster is on another server instance (no local WS offer within 1.5s), use Firestore WebRTC signaling automatically
    firestoreHandshakeTimerRef.current = window.setTimeout(() => {
      if (
        modeRef.current === 'monitor' &&
        viewerPcRef.current?.connectionState !== 'connected' &&
        broadcastersRef.current.length === 0
      ) {
        initiateFirestoreViewerHandshakeRef.current();
      }
    }, 1500);
  };

  const handleToggleCameraFacing = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (mode === 'camera') {
      await startCameraMode(next);
    }
  };

  const handleToggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMicMuted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMicMuted(nextMuted);
  };

  const handleToggleViewerAudio = () => {
    const next = !isViewerMuted;
    setIsViewerMuted(next);
    isViewerMutedRef.current = next;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = next;
      remoteVideoRef.current.play().catch(() => {});
    }
    if (viewerAudioGainRef.current && viewerAudioCtxRef.current) {
      viewerAudioGainRef.current.gain.value = next ? 0 : 1;
      if (!next && viewerAudioCtxRef.current.state === 'suspended') {
        void viewerAudioCtxRef.current.resume().catch(() => {});
      }
    }
  };

  const handleRoomCheckSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = roomQuestion.trim();
    if (!q) {
      if (mode === 'camera') {
        void runRoomCheck('');
      } else if (broadcasters.length > 0 && connectionStatus !== 'connected' && !relayFrameUrl) {
        sendWs({ type: 'request-ai-check', question: '' });
        showToast('Requested room check from nursery camera.');
      } else {
        void runRoomCheck('');
      }
      return;
    }

    setRoomQuestion('');
    if (mode === 'camera' || remoteVideoRef.current?.videoWidth || relayFrameUrl) {
      await runRoomCheck(q);
    } else {
      sendWs({ type: 'request-ai-check', question: q });
      showToast('Sent question to the live nursery camera.');
    }
  };

  const handleSendVillageNote = (e: React.FormEvent) => {
    e.preventDefault();
    const text = noteInput.trim();
    if (!text) return;
    sendWs({ type: 'village-note', note: text });
    setNoteInput('');
  };

  const handlePlayLocalClip = async (meta: LocalMonitorClipMeta) => {
    const loaded = await getLocalMonitorClipBlob(meta.id);
    if (!loaded) {
      setErrorMsg('Could not load this local video clip from device storage.');
      return;
    }
    const url = URL.createObjectURL(loaded.blob);
    setPlayingClip({ meta: loaded.meta, url });
  };

  const handleCloseClipPlayer = () => {
    if (playingClip?.url) {
      URL.revokeObjectURL(playingClip.url);
    }
    setPlayingClip(null);
  };

  const handleDownloadLocalClip = async (meta: LocalMonitorClipMeta) => {
    const loaded = await getLocalMonitorClipBlob(meta.id);
    if (!loaded) return;
    const ext = meta.mimeType.includes('mp4') ? 'mp4' : 'webm';
    const safeName = sanitizeClipFilePrefix(meta.babyName || 'baby');
    const fileName = `${safeName}_${meta.id}.${ext}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined' && isIosSafariBrowser()) {
      try {
        const file = new File([loaded.blob], fileName, { type: meta.mimeType || 'video/mp4' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: meta.aiTitle || `${meta.babyName || 'Baby'} Recording` });
          showToast('Opened Share sheet — tap Save Video or Save to Files.');
          return;
        }
      } catch {
        // Fall through to standard anchor download if user dismisses or share unavailable
      }
    }
    const isIos = triggerPermanentClipDownload(loaded.blob, meta.babyName || 'baby', meta.id, meta.mimeType);
    if (isIos) {
      showToast('If Safari did not start the download, tap Play and choose Download/Share to save permanently.');
    }
  };

  const handleDeleteLocalClip = async (id: string) => {
    await deleteLocalMonitorClip(id);
    if (playingClip?.meta.id === id) {
      handleCloseClipPlayer();
    }
    await refreshLocalClips();
  };

  const totalLocalBytes = localClips.reduce((acc, c) => acc + (c.sizeBytes || 0), 0);

  const severityStyles: Record<'calm' | 'attention' | 'urgent', string> = {
    calm: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    attention: 'bg-sky-50 border-sky-200 text-sky-900',
    urgent: 'bg-rose-50 border-rose-200 text-rose-900',
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 lg:p-10 pb-32 space-y-6 bg-background min-h-screen text-left">
      <canvas ref={relayRecordCanvasRef} className="hidden" />

      <header className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-1 px-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              void stopSession(false).then(() => onBack());
            }}
            className="w-11 h-11 rounded-full bg-white shadow-sm flex items-center justify-center text-gray-800 hover:scale-105 transition-transform cursor-pointer border-none"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <div>
            <h1 className="text-2xl font-serif font-black text-gray-800">Baby Monitor</h1>
            <p className="text-[10px] text-primary font-black uppercase tracking-[0.18em] mt-0.5">
              Live Video &bull; Care Village &bull; Saved on This Device
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasValidVillageToken && !isSuperAdmin && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-sky-100 shadow-xs">
              <Users className="w-3.5 h-3.5 text-primary" />
              <span className="text-[10px] font-black uppercase tracking-wider text-gray-700">
                {wsConnected ? `${onlineCount} in Village Room` : 'Connecting Room...'}
              </span>
            </div>
          )}

          {isActive && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200">
              <div
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500 animate-pulse'
                    : connectionStatus === 'relay'
                    ? 'bg-sky-500 animate-pulse'
                    : 'bg-sky-400'
                }`}
              />
              <span className="text-[10px] font-black uppercase tracking-wider text-sky-900">
                {connectionStatus === 'connected'
                  ? 'Live P2P HD'
                  : connectionStatus === 'relay'
                  ? 'Encrypted Cloud Relay (HD)'
                  : 'Connecting...'}
              </span>
            </div>
          )}
        </div>
      </header>

      {toastNotice && (
        <div className="px-4 py-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold shadow-xs flex items-center justify-between">
          <span>{toastNotice}</span>
          <button
            type="button"
            onClick={() => setToastNotice('')}
            className="text-emerald-700 bg-transparent border-none cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isSuperAdmin ? (
        <div className="bg-card rounded-[36px] p-8 border border-white shadow-sm text-left space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white text-primary flex items-center justify-center text-2xl shadow-xs">
              🛡️
            </div>
            <h2 className="text-lg font-serif font-black text-gray-900">
              Village Baby Monitor is disabled for Super Admin.
            </h2>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-wider border-none cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      ) : !hasValidVillageToken || !auth.currentUser ? (
        <div className="bg-card rounded-[36px] p-8 border border-white shadow-sm text-left space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white text-primary flex items-center justify-center text-2xl shadow-xs">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-serif font-black text-gray-900">Connect Your Care Village First</h2>
              <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                For privacy, Village Baby Monitor requires a signed-in account linked to an active Care Village. Open Settings &rarr; Care Village to create or join your family invite link first.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-5 py-2.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-wider border-none cursor-pointer hover:bg-primary/90 transition-colors"
              >
                Set Up Care Village
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className={`px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                onOpenSettings
                  ? 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                  : 'bg-primary text-white border-none'
              }`}
            >
              Back to Dashboard
            </button>
          </div>
        </div>
      ) : (
        <>
          {mode === 'camera' && cameraPermission !== 'granted' && (
            <div className="p-4 bg-white border border-sky-200 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
              <div className="flex items-center gap-3 text-gray-700">
                <Camera className="w-5 h-5 text-sky-600 shrink-0" />
                <span className="font-semibold">
                  {cameraPermission === 'denied'
                    ? 'Camera permission is blocked in browser settings.'
                    : 'Allow camera access to start streaming from this nursery device.'}
                </span>
              </div>
              <button
                type="button"
                disabled={isRequestingCamera}
                onClick={() => requestCameraPermissionPrompt(false)}
                className="px-4 py-2 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-black uppercase tracking-wider text-[10px] border-none cursor-pointer shrink-0 disabled:opacity-60"
              >
                {isRequestingCamera ? 'Requesting...' : 'Allow Camera Access'}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-sky-50 border border-sky-200 rounded-3xl flex items-center justify-between gap-3 text-sky-900 text-xs font-bold shadow-sm">
              <div className="flex items-center gap-3">
                <AlertCircle className="w-5 h-5 text-sky-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg('')}
                className="text-sky-700 bg-transparent border-none cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {mode === 'selection' && (
            <div className="space-y-6">
              {/* Live Village Stream Status Strip */}
              <div className="bg-white/90 border border-white rounded-3xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center ${
                      broadcasters.length > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'
                    }`}
                  >
                    <Video className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-black text-gray-900">
                      {broadcasters.length > 0
                        ? `${broadcasters.map((b) => b.displayName).join(', ')} streaming live for ${babyName}`
                        : `No nursery camera streaming yet for ${babyName}`}
                    </p>
                    <p className="text-[11px] text-gray-500">
                      {viewers.length > 0
                        ? `${viewers.length} Care Village member${viewers.length > 1 ? 's' : ''} watching`
                        : 'Parents, Family Circle & Caregivers in your Care Village can watch together.'}
                    </p>
                  </div>
                </div>
                {broadcasters.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void startMonitorMode()}
                    className="px-4 py-2.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-wider border-none cursor-pointer shrink-0"
                  >
                    Watch Live &rarr;
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <button
                  type="button"
                  onClick={() => void startCameraMode()}
                  className="p-8 rounded-[36px] bg-card border-2 border-white shadow-lg text-left space-y-5 group hover:border-sky-300 transition-all cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-3xl bg-sky-100 text-sky-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Camera className="w-8 h-8" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-serif font-black text-gray-900">Broadcast Nursery Camera</h3>
                    <p className="text-xs text-gray-600 leading-relaxed font-medium">
                      Stream live video and audio from {babyName}&apos;s room to parents and Care Village members, with motion and sound alerts saved on this device.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-sky-700 pt-1">
                    <span>Start Camera Stream &rarr;</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => void startMonitorMode()}
                  className="p-8 rounded-[36px] bg-card border-2 border-white shadow-lg text-left space-y-5 group hover:border-sky-300 transition-all cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-3xl bg-sky-100 text-sky-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <MonitorIcon className="w-8 h-8" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl font-serif font-black text-gray-900">Watch Live Stream</h3>
                    <p className="text-xs text-gray-600 leading-relaxed font-medium">
                      Watch live video from {babyName}&apos;s room with your Care Village, check room updates, and save clips directly on this device.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-sky-700 pt-1">
                    <span>{broadcasters.length > 0 ? 'Watch Live Now →' : 'Open Viewer & Wait →'}</span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {(mode === 'camera' || mode === 'monitor') && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Live Video Stage */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="relative aspect-video bg-slate-900 rounded-[36px] overflow-hidden shadow-2xl border-4 border-white">
                    {mode === 'camera' ? (
                      <>
                        <video
                          ref={setLocalVideoEl}
                          autoPlay
                          muted
                          playsInline
                          onLoadedMetadata={() => {
                            setIsLocalVideoReady(true);
                            void pushRelayFrameNow();
                          }}
                          onPlaying={() => {
                            setIsLocalVideoReady(true);
                            void pushRelayFrameNow();
                          }}
                          className="w-full h-full object-cover"
                        />
                        {!isLocalVideoReady && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 space-y-2 p-6 text-center pointer-events-none">
                            <Loader2 className="w-8 h-8 text-sky-400 animate-spin" />
                            <p className="text-white text-xs font-black uppercase tracking-widest">
                              Starting camera preview...
                            </p>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <video
                          ref={setRemoteVideoEl}
                          autoPlay
                          muted={isViewerMuted}
                          playsInline
                          onLoadedMetadata={() => setIsRemoteVideoReady(true)}
                          onPlaying={() => setIsRemoteVideoReady(true)}
                          className={`w-full h-full object-cover ${
                            relayFrameUrl && (forceRelayMode || connectionStatus !== 'connected')
                              ? 'opacity-0'
                              : 'opacity-100'
                          }`}
                        />
                        {relayFrameUrl && (forceRelayMode || connectionStatus !== 'connected') && (
                          <img
                            src={relayFrameUrl}
                            alt={`Live nursery stream for ${babyName}`}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        )}
                      </>
                    )}

                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-[10px] font-black uppercase tracking-wider text-white flex items-center gap-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          <span>{mode === 'camera' ? 'Camera Broadcasting' : 'Live Viewer'}</span>
                        </div>
                        {latestInsight && (
                          <div
                            className={`px-3 py-1.5 rounded-full backdrop-blur-md border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 ${
                              latestInsight.severity === 'urgent'
                                ? 'bg-rose-600/90 text-white border-rose-300'
                                : latestInsight.severity === 'attention'
                                ? 'bg-sky-600/90 text-white border-sky-200'
                                : 'bg-emerald-600/90 text-white border-emerald-200'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>{latestInsight.title}</span>
                          </div>
                        )}
                      </div>

                      {isRecording && (
                        <div className="px-3 py-1.5 rounded-full bg-[#FFD6E8] border border-white text-[10px] font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                          <Circle className="w-2 h-2 fill-current text-rose-600 animate-pulse" />
                          <span>
                            {recordingTag === 'ai_alert' ? 'Alert Clip' : 'REC'}{' '}
                            {String(Math.floor(recordingSeconds / 60)).padStart(2, '0')}:
                            {String(recordingSeconds % 60).padStart(2, '0')}
                          </span>
                        </div>
                      )}
                    </div>

                    {mode === 'monitor' && !relayFrameUrl && !isRemoteVideoReady && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 backdrop-blur-xs space-y-3 p-6 text-center">
                        <Loader2 className="w-10 h-10 text-sky-400 animate-spin" />
                        <p className="text-white text-xs font-black uppercase tracking-widest">
                          {broadcasters.length > 0
                            ? `Connecting to ${broadcasters[0].displayName}'s camera...`
                            : 'Waiting for a Parent or Caregiver to start Nursery Camera...'}
                        </p>
                      </div>
                    )}
                  </div>

                    {/* Stream Action Controls */}
                    <div className="bg-card p-4 rounded-[28px] border border-white shadow-sm flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {mode === 'camera' ? (
                          <>
                            <button
                              type="button"
                              onClick={handleToggleMic}
                              className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border cursor-pointer transition-colors ${
                                isMicMuted
                                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                                  : 'bg-white border-sky-100 text-gray-800'
                              }`}
                            >
                              {isMicMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-sky-600" />}
                              <span>{isMicMuted ? 'Mic Muted' : 'Mic Live'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleCameraFacing()}
                              className="px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white border border-sky-100 text-gray-800 flex items-center gap-2 cursor-pointer"
                            >
                              <RefreshCw className="w-4 h-4 text-sky-600" />
                              <span>Flip Camera</span>
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={handleToggleViewerAudio}
                              className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border cursor-pointer ${
                                isViewerMuted
                                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                                  : 'bg-white border-sky-100 text-gray-800'
                              }`}
                            >
                              {isViewerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-sky-600" />}
                              <span>{isViewerMuted ? 'Unmute Audio' : 'Audio On'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setForceRelayMode((prev) => !prev)}
                              className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border cursor-pointer ${
                                forceRelayMode
                                  ? 'bg-sky-100 border-sky-300 text-sky-900'
                                  : 'bg-white border-sky-100 text-gray-800'
                              }`}
                            >
                              <Wifi className="w-4 h-4 text-sky-600" />
                              <span>{forceRelayMode ? 'Cloud Relay Active' : 'Auto P2P / Cloud Relay'}</span>
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            isRecording
                              ? stopRecordingInternal()
                              : startLocalRecording({ triggerType: 'manual' })
                          }
                          className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 border cursor-pointer ${
                            isRecording
                              ? 'bg-[#FFD6E8] border-rose-200 text-slate-900'
                              : 'bg-white border-sky-100 text-gray-800'
                          }`}
                        >
                          {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Circle className="w-4 h-4 text-rose-500" />}
                          <span>{isRecording ? 'Stop & Save' : 'Record Locally'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isAnalyzingFrame}
                          onClick={() => {
                            if (mode === 'monitor' && !remoteVideoRef.current?.videoWidth && !relayFrameUrl) {
                              sendWs({ type: 'request-ai-check', question: '' });
                              showToast('Requested room check from nursery camera.');
                            } else {
                              void runRoomCheck('');
                            }
                          }}
                          className="px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-primary text-white border-none flex items-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {isAnalyzingFrame ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                          <span>{isAnalyzingFrame ? 'Checking...' : 'Check Room'}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void stopSession(true).then(() => setMode('selection'))}
                        className="px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-black uppercase tracking-wider flex items-center gap-2 border-none cursor-pointer"
                      >
                        <VideoOff className="w-4 h-4" />
                        <span>End Stream</span>
                      </button>
                    </div>

                    {/* Live Sensors + Toggles */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="bg-white rounded-3xl p-4 border border-white shadow-xs space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-600">
                          <span className="flex items-center gap-1.5">
                            <Activity className="w-3.5 h-3.5 text-sky-600" />
                            Motion Level
                          </span>
                          <span className="text-gray-900 font-black">{motionScore}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-sky-500 transition-all duration-300"
                            style={{ width: `${motionScore}%` }}
                          />
                        </div>
                      </div>

                      <div className="bg-white rounded-3xl p-4 border border-white shadow-xs space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-600">
                          <span className="flex items-center gap-1.5">
                            <Volume2 className="w-3.5 h-3.5 text-primary" />
                            Sound Level
                          </span>
                          <span className="text-gray-900 font-black">{audioDb} dB</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${audioDb}%` }}
                          />
                        </div>
                      </div>

                      <div className="bg-white rounded-3xl p-4 border border-white shadow-xs flex flex-col justify-center gap-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-700">
                          <label htmlFor="monitor-auto-room-check" className="cursor-pointer">Auto Room Check</label>
                          <input
                            id="monitor-auto-room-check"
                            type="checkbox"
                            checked={autoRoomCheckEnabled}
                            onChange={(e) => setAutoRoomCheckEnabled(e.target.checked)}
                            className="accent-primary w-4 h-4 cursor-pointer"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-700">
                          <label htmlFor="monitor-auto-save-clips" className="cursor-pointer">Auto-Save Alert Clips</label>
                          <input
                            id="monitor-auto-save-clips"
                            type="checkbox"
                            checked={autoSaveAlertClips}
                            onChange={(e) => setAutoSaveAlertClips(e.target.checked)}
                            className="accent-primary w-4 h-4 cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right Sidebar: Room Status & Care Village Room */}
                  <div className="space-y-4">
                    <div className="bg-card rounded-[32px] p-5 border border-white shadow-sm space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Eye className="w-4 h-4 text-primary" />
                          <h3 className="text-sm font-serif font-black text-gray-900">Room Status</h3>
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-wider text-gray-500">
                          Shared Live
                        </span>
                      </div>

                      {roomCheckErrorMsg && (
                        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                          {roomCheckErrorMsg}
                        </div>
                      )}

                      {latestInsight ? (
                        <div className={`p-4 rounded-2xl border space-y-2 ${severityStyles[latestInsight.severity]}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black">{latestInsight.title}</span>
                            <span className="text-[10px] font-bold opacity-75">
                              {new Date(latestInsight.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed font-medium">{latestInsight.summary}</p>
                          {latestInsight.safetyCheck && (
                            <p className="text-[11px] opacity-90">
                              <strong>Airway &amp; Visibility:</strong> {latestInsight.safetyCheck}
                            </p>
                          )}
                          {latestInsight.soothingTip && (
                            <p className="text-[11px] opacity-90">
                              <strong>Care Tip:</strong> {latestInsight.soothingTip}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-600 leading-relaxed">
                          Checks movement, sound, and crib visibility when a stream starts, when activity spikes, or when you tap <strong>Check Room</strong>. Updates appear live for everyone in your Care Village.
                        </p>
                      )}

                      <form onSubmit={handleRoomCheckSubmit} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={roomQuestion}
                          onChange={(e) => setRoomQuestion(e.target.value)}
                          placeholder="Ask a question about the room..."
                          className="flex-1 px-3 py-2 rounded-2xl bg-white border border-sky-100 text-xs text-gray-800 focus:outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          disabled={isAnalyzingFrame}
                          className="p-2.5 rounded-2xl bg-primary text-white border-none cursor-pointer disabled:opacity-60"
                          title="Check Room"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      </form>

                      {insights.length > 1 && (
                        <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                          {insights.slice(1, 6).map((item) => (
                            <div key={item.id} className="p-2.5 rounded-2xl bg-white/80 border border-white text-[11px]">
                              <div className="flex items-center justify-between font-bold text-gray-800">
                                <span>{item.title}</span>
                                <span className="text-[10px] text-gray-400">
                                  {new Date(item.timestamp).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                              <p className="text-gray-600 mt-0.5 line-clamp-2">{item.summary}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Connected Village Members + Quick Notes */}
                    <div className="bg-card rounded-[32px] p-5 border border-white shadow-sm space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-serif font-black text-gray-900">Care Village Connected</h3>
                        <span className="text-[10px] font-black text-primary uppercase tracking-wider">
                          {broadcasters.length + viewers.length} Live
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {broadcasters.map((b) => (
                          <span
                            key={b.peerId}
                            className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold"
                          >
                            📷 {b.displayName} ({ROLE_DISPLAY[b.userRole] || 'Family'})
                          </span>
                        ))}
                        {viewers.map((v) => (
                          <span
                            key={v.peerId}
                            className="px-2.5 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-900 text-[10px] font-bold"
                          >
                            👀 {v.displayName} ({ROLE_DISPLAY[v.userRole] || 'Family'})
                          </span>
                        ))}
                      </div>

                      <form onSubmit={handleSendVillageNote} className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          placeholder="Send quick Village check-in..."
                          className="flex-1 px-3 py-2 rounded-2xl bg-white border border-sky-100 text-xs text-gray-800 focus:outline-none focus:border-primary"
                        />
                        <button
                          type="submit"
                          className="px-3 py-2 rounded-2xl bg-sky-600 text-white text-[10px] font-black uppercase tracking-wider border-none cursor-pointer"
                        >
                          Send
                        </button>
                      </form>

                      {villageNotes.length > 0 && (
                        <div className="space-y-1.5 max-h-32 overflow-y-auto">
                          {villageNotes.map((n) => (
                            <div key={n.id} className="px-3 py-2 rounded-2xl bg-white/90 text-[11px] text-gray-700">
                              <span className="font-bold text-gray-900">{n.fromName}: </span>
                              <span>{n.note}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
          )}

          {/* Local Device Video Vault (IndexedDB) */}
          <section className="bg-card rounded-[36px] p-6 sm:p-8 border border-white shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white text-primary flex items-center justify-center shadow-xs">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-serif font-black text-gray-900">
                    Saved Permanently on Your Device ({localClips.length})
                  </h3>
                  <p className="text-[11px] text-gray-500 font-medium">
                    Auto-downloaded to your device when recording stops &bull; browser cache holds {formatBytesCompact(totalLocalBytes)} for quick replay &mdash; never uploaded to Ama Baby servers.
                  </p>
                </div>
              </div>
              {remoteMonitorActive && broadcasters.length === 0 && (
                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-3 py-1.5 rounded-full">
                  Camera active on another server node &mdash; syncing via Care Village
                </span>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                <strong>Important — Download &amp; Save Permanently on Your Device:</strong> For your privacy, baby monitor recordings are never uploaded to Ama Baby servers. When a recording stops, Ama Baby automatically downloads it directly to your device. Temporary browser storage can be cleared at any time by your browser or device — <strong>please verify your video is permanently saved on your device. Ama Baby bears no loss or liability for recordings that are not downloaded to your device.</strong>
              </p>
            </div>

            {localClips.length === 0 ? (
              <div className="p-6 rounded-3xl bg-white/70 border border-white text-center text-xs text-gray-500 font-medium">
                No clips saved on this device yet. Tap <strong>Record Locally</strong> during a stream or leave <strong>Auto-Save Alert Clips</strong> on to capture moments locally.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {localClips.map((clip) => (
                  <div
                    key={clip.id}
                    className="bg-white rounded-3xl p-4 border border-sky-100 shadow-xs flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      {clip.thumbnailDataUrl ? (
                        <div className="relative aspect-video rounded-2xl overflow-hidden bg-slate-900">
                          <img
                            src={clip.thumbnailDataUrl}
                            alt={clip.aiTitle || `${clip.babyName} clip`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => void handlePlayLocalClip(clip)}
                            className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 transition-colors border-none cursor-pointer"
                            title="Play clip"
                          >
                            <div className="w-11 h-11 rounded-full bg-white text-primary flex items-center justify-center shadow-md">
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            </div>
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handlePlayLocalClip(clip)}
                          className="w-full py-5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center gap-2 text-xs font-bold border-none cursor-pointer"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Play Local Clip</span>
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                            clip.triggerType === 'ai_alert'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {clip.triggerType === 'ai_alert' ? clip.aiTitle || 'Alert Clip' : 'Manual Recording'}
                        </span>
                        <span className="text-[10px] font-bold text-gray-500">
                          {clip.durationSec}s &bull; {formatBytesCompact(clip.sizeBytes)}
                        </span>
                      </div>

                      {clip.aiSummary && (
                        <p className="text-[11px] text-gray-600 line-clamp-2">{clip.aiSummary}</p>
                      )}

                      <p className="text-[10px] text-gray-400">
                        {new Date(clip.createdAt).toLocaleString()} &bull;{' '}
                        {clip.capturedByMode === 'camera' ? 'Camera Device' : 'Viewer Device'}
                      </p>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => void handleDownloadLocalClip(clip)}
                        className="px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold flex items-center gap-1 border-none cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteLocalClip(clip.id)}
                        className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold flex items-center gap-1 border-none cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Privacy & Connection Guide */}
          <section className="bg-sky-50/50 border border-sky-100 rounded-[36px] p-6 sm:p-8 space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-200 text-sky-700 flex items-center justify-center">
                <Info className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-serif font-black text-gray-900">How Live Streaming &amp; Local Saving Work</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-gray-600 leading-relaxed">
              <div>
                <p className="font-bold text-gray-900 mb-1">1. Multi-Device &amp; Multi-Server Sync</p>
                <p>
                  Parents, Family Circle, and Caregivers signed into the same Care Village discover each other via encrypted Care Village sync across server instances—supporting peer-to-peer HD video on Wi-Fi plus automatic end-to-end encrypted frame relay (~5–6 FPS) across strict mobile carriers without manual TURN setup.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 mb-1">2. Motion, Sound &amp; Room Checks</p>
                <p>
                  Motion and sound levels are measured directly on the camera device. Optional room checks are synced to your Care Village log so everyone watching sees updates even after restarts.
                </p>
              </div>
              <div>
                <p className="font-bold text-gray-900 mb-1">3. Saved Permanently on Your Device</p>
                <p>
                  Recordings are never uploaded to Ama Baby servers. When recording stops, your video automatically downloads directly to your device for permanent safekeeping. Always keep your downloaded file — Ama Baby bears no loss for recordings cleared from browser storage or not downloaded to your device.
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Local Video Playback Modal */}
      {playingClip && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-[32px] max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-serif font-black text-gray-900">
                  {playingClip.meta.aiTitle || `${playingClip.meta.babyName} Local Recording`}
                </h3>
                <p className="text-[11px] text-gray-500">
                  {new Date(playingClip.meta.createdAt).toLocaleString()} &bull; {playingClip.meta.durationSec}s
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseClipPlayer}
                className="w-9 h-9 rounded-full bg-slate-100 text-gray-700 flex items-center justify-center border-none cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <video src={playingClip.url} controls autoPlay playsInline className="w-full rounded-2xl bg-black max-h-[60vh]" />
            {playingClip.meta.aiSummary && (
              <p className="text-xs text-gray-700 bg-sky-50 border border-sky-100 rounded-2xl p-3">
                {playingClip.meta.aiSummary}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-amber-800 font-medium">
                Keep a permanent copy saved on your device (Safari users: tap Save / Download below).
              </p>
              <button
                type="button"
                onClick={() => void handleDownloadLocalClip(playingClip.meta)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold border-none cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Save / Download Permanently</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
