import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Mic,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Square,
  Upload
} from 'lucide-react';
import {
  INFANT_ACOUSTIC_CLASS_PROFILES,
  CryFeatureVector,
  CryClassificationResult,
  scoreCryAgainstPublicDatabases
} from '../constants/infantSoundDatabases';
import { apiFetch } from '../utils/apiClient';
import { setSafeJsonStorageItem } from '../utils/safeStorage';

interface BabyCryAnalyzerProps {
  babyName?: string;
  babyAge?: string;
  loggedMeals?: any[];
  diaperLogs?: any[];
  sleepLogs?: any[];
  isPremium?: boolean;
  onOpenSubscriptionModal?: () => void;
  onNavigate?: (screen: string, data?: any) => void;
  onClose?: () => void;
}

function estimateAutocorrelationF0(samples: Float32Array, sampleRate: number): number | null {
  const n = samples.length;
  if (n < 256) return null;

  let rms = 0;
  for (let i = 0; i < n; i++) {
    rms += samples[i] * samples[i];
  }
  rms = Math.sqrt(rms / n);
  if (rms < 0.008) return null;

  const minLag = Math.max(20, Math.floor(sampleRate / 1200));
  const maxLag = Math.min(n - 1, Math.floor(sampleRate / 220));
  if (maxLag <= minLag) return null;

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let normA = 0;
    let normB = 0;
    const limit = n - lag;
    for (let i = 0; i < limit; i++) {
      const a = samples[i];
      const b = samples[i + lag];
      cross += a * b;
      normA += a * a;
      normB += b * b;
    }
    const denom = Math.sqrt(normA * normB);
    const corr = denom > 0 ? cross / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestLag > 0 && bestCorr > 0.35) {
    return Math.round(sampleRate / bestLag);
  }
  return null;
}

function computeZeroCrossingRate(samples: Float32Array): number {
  if (samples.length < 2) return 0;
  let crossings = 0;
  for (let i = 1; i < samples.length; i++) {
    if ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0)) {
      crossings++;
    }
  }
  return Number((crossings / samples.length).toFixed(3));
}

function computeMultiBandWindowMetrics(samples: Float32Array, sampleRate: number, f0Hint: number) {
  // Lightweight DFT across informative infant cry bands (250 Hz to 4200 Hz)
  const stepHz = 80;
  let totalEnergy = 0;
  let weightedFreqSum = 0;
  let midEnergy = 0;
  let highEnergy = 0;
  const binEnergies: { freq: number; energy: number }[] = [];

  for (let freq = 250; freq <= 4200; freq += stepHz) {
    const omega = (2 * Math.PI * freq) / sampleRate;
    let cosSum = 0;
    let sinSum = 0;
    const len = Math.min(samples.length, 512);
    for (let n = 0; n < len; n++) {
      const s = samples[n];
      cosSum += s * Math.cos(omega * n);
      sinSum += s * Math.sin(omega * n);
    }
    const mag = Math.sqrt(cosSum * cosSum + sinSum * sinSum) / len;
    binEnergies.push({ freq, energy: mag });
    totalEnergy += mag;
    weightedFreqSum += mag * freq;
    if (freq <= 650) {
      midEnergy += mag;
    } else if (freq <= 2800) {
      highEnergy += mag;
    }
  }

  const centroidHz = totalEnergy > 0 ? Math.round(weightedFreqSum / totalEnergy) : Math.round(f0Hint * 2.75);
  let rolloffHz = Math.round(centroidHz * 1.85);
  if (totalEnergy > 0) {
    const threshold = totalEnergy * 0.85;
    let cumulative = 0;
    for (const bin of binEnergies) {
      cumulative += bin.energy;
      if (cumulative >= threshold) {
        rolloffHz = bin.freq;
        break;
      }
    }
  }
  const highMidRatio = midEnergy > 0 ? Number((highEnergy / midEnergy).toFixed(2)) : 1.0;
  return { centroidHz, rolloffHz, highMidRatio };
}

function analyzeAudioBuffer(buffer: AudioBuffer): CryFeatureVector {
  const channel = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate || 44100;
  const windowSize = Math.min(2048, channel.length);
  const step = Math.max(windowSize, Math.floor(channel.length / 18));

  const pitchSamples: number[] = [];
  const zcrSamples: number[] = [];
  const centroidSamples: number[] = [];
  const rolloffSamples: number[] = [];
  const bandRatios: number[] = [];
  let maxRms = 0;

  for (let offset = 0; offset + windowSize <= channel.length; offset += step) {
    const slice = channel.subarray(offset, offset + windowSize);
    let sq = 0;
    for (let i = 0; i < slice.length; i++) {
      sq += slice[i] * slice[i];
    }
    const rms = Math.sqrt(sq / slice.length);
    if (rms > maxRms) maxRms = rms;
    zcrSamples.push(computeZeroCrossingRate(slice));
    const f0 = estimateAutocorrelationF0(slice, sampleRate);
    if (f0 && f0 >= 220 && f0 <= 1200) {
      pitchSamples.push(f0);
      const spectral = computeMultiBandWindowMetrics(slice, sampleRate, f0);
      centroidSamples.push(spectral.centroidHz);
      rolloffSamples.push(spectral.rolloffHz);
      bandRatios.push(spectral.highMidRatio);
    }
  }

  const dominantPitchHz =
    pitchSamples.length > 0
      ? Math.round(pitchSamples.reduce((a, b) => a + b, 0) / pitchSamples.length)
      : 460;
  const highCount = pitchSamples.filter((p) => p > 650).length;
  const fallbackHyperPct = dominantPitchHz > 650 ? 48 : 8;
  const hyperPhonationPct =
    pitchSamples.length > 0
      ? Math.round((highCount / pitchSamples.length) * 100)
      : fallbackHyperPct;
  const zcr =
    zcrSamples.length > 0
      ? Number((zcrSamples.reduce((a, b) => a + b, 0) / zcrSamples.length).toFixed(3))
      : 0.09;
  const peakDb = Math.min(98, Math.max(48, Math.round(52 + maxRms * 55)));
  const spectralCentroidHz =
    centroidSamples.length > 0
      ? Math.round(centroidSamples.reduce((a, b) => a + b, 0) / centroidSamples.length)
      : Math.round(dominantPitchHz * (2.5 + zcr * 2.1));
  const spectralRolloffHz =
    rolloffSamples.length > 0
      ? Math.round(rolloffSamples.reduce((a, b) => a + b, 0) / rolloffSamples.length)
      : Math.round(spectralCentroidHz * 1.85);
  const highMidBandRatio =
    bandRatios.length > 0
      ? Number((bandRatios.reduce((a, b) => a + b, 0) / bandRatios.length).toFixed(2))
      : Number((spectralCentroidHz / 1380).toFixed(2));

  let rhythmPattern = 'Rhythmic rising pulses with breathing pauses';
  if (hyperPhonationPct >= 35) {
    rhythmPattern = 'High-pitch strained continuous vocal bursts (>650 Hz)';
  } else if (peakDb >= 84) {
    rhythmPattern = 'High-intensity sharp acoustic bursts';
  } else if (dominantPitchHz < 385) {
    rhythmPattern = 'Falling low-mid cadence with breath pauses';
  }

  return {
    dominantPitchHz,
    spectralCentroidHz,
    spectralRolloffHz,
    highMidBandRatio,
    zcr,
    hyperPhonationPct,
    peakDb,
    rhythmPattern,
    sampleDurationSec: Math.max(1, Math.round(buffer.duration))
  };
}

export const BabyCryAnalyzer: React.FC<BabyCryAnalyzerProps> = ({
  babyName = 'Baby',
  babyAge = '6 Months',
  loggedMeals = [],
  diaperLogs = [],
  sleepLogs = [],
  onClose
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<CryClassificationResult | any>(() => {
    try {
      const saved = localStorage.getItem('ama_last_cry_analysis');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [selectedFileLabel, setSelectedFileLabel] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recordedAudioChunksRef = useRef<Blob[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const realAcousticsRef = useRef<CryFeatureVector>({
    dominantPitchHz: 455,
    spectralCentroidHz: 1280,
    spectralRolloffHz: 2450,
    highMidBandRatio: 0.94,
    zcr: 0.09,
    hyperPhonationPct: 8,
    peakDb: 74,
    rhythmPattern: 'Rhythmic cry bursts with brief breath pauses',
    sampleDurationSec: 6
  });

  const calculateElapsedInfo = () => {
    let lastFeedElapsedStr = 'No feeding logged today';
    let lastFeedMinutes: number | null = null;
    if (loggedMeals?.length > 0) {
      const lastMeal = loggedMeals[loggedMeals.length - 1];
      const timeVal = lastMeal.date || lastMeal.timestamp;
      if (timeVal) {
        const mealTime = new Date(timeVal);
        if (!Number.isNaN(mealTime.getTime())) {
          const diffMs = Math.max(0, Date.now() - mealTime.getTime());
          lastFeedMinutes = Math.floor(diffMs / 60000);
          const hrs = Math.floor(lastFeedMinutes / 60);
          const mins = lastFeedMinutes % 60;
          lastFeedElapsedStr = hrs > 0 ? `${hrs}h ${mins}m ago` : `${mins}m ago`;
        }
      }
    }

    let lastDiaperElapsedStr = 'No diaper logged today';
    let lastDiaperMinutes: number | null = null;
    if (diaperLogs?.length > 0) {
      const lastDiaper = diaperLogs[diaperLogs.length - 1];
      const timeVal = lastDiaper.date || lastDiaper.timestamp;
      if (timeVal) {
        const diaperTime = new Date(timeVal);
        if (!Number.isNaN(diaperTime.getTime())) {
          const diffMs = Math.max(0, Date.now() - diaperTime.getTime());
          lastDiaperMinutes = Math.floor(diffMs / 60000);
          const hrs = Math.floor(lastDiaperMinutes / 60);
          const mins = lastDiaperMinutes % 60;
          lastDiaperElapsedStr = hrs > 0 ? `${hrs}h ${mins}m ago` : `${mins}m ago`;
        }
      }
    }

    let awakeElapsedStr = 'No nap logged today';
    let awakeMinutes: number | null = null;
    if (sleepLogs?.length > 0) {
      const lastSleep = sleepLogs[0];
      const timeVal = lastSleep.timestamp || lastSleep.date;
      if (timeVal) {
        const sleepEndTime = new Date(timeVal);
        if (!Number.isNaN(sleepEndTime.getTime())) {
          const diffMs = Math.max(0, Date.now() - sleepEndTime.getTime());
          awakeMinutes = Math.floor(diffMs / 60000);
          const hrs = Math.floor(awakeMinutes / 60);
          const mins = awakeMinutes % 60;
          awakeElapsedStr = hrs > 0 ? `${hrs}h ${mins}m ago` : `${mins}m ago`;
        }
      }
    }

    return {
      lastFeedElapsedStr,
      lastFeedMinutes,
      lastDiaperElapsedStr,
      lastDiaperMinutes,
      awakeElapsedStr,
      awakeMinutes
    };
  };

  const elapsedContext = calculateElapsedInfo();

  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, []);

  const stopAllMedia = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaRecorderRef.current?.state && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (err) {
        console.warn('MediaRecorder stop skipped:', err);
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current?.state && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch (err) {
        console.warn('AudioContext close skipped:', err);
      }
      audioContextRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    setIsRecording(false);
  };

  const drawWaveform = () => {
    if (!canvasRef.current || !analyserRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const freqData = new Uint8Array(bufferLength);
    const timeData = new Float32Array(analyser.fftSize);
    const audioCtx = audioContextRef.current;

    const f0History: number[] = [];
    const centroidHistory: number[] = [];
    const rolloffHistory: number[] = [];
    const bandRatioHistory: number[] = [];
    const zcrHistory: number[] = [];
    let maxDb = 66;
    let highFreqFrames = 0;
    let totalFrames = 0;

    const render = () => {
      animationFrameRef.current = requestAnimationFrame(render);
      analyser.getByteFrequencyData(freqData);
      analyser.getFloatTimeDomainData(timeData);

      let sumMag = 0;
      let weightedFreqSum = 0;
      let midBandSum = 0;
      let highBandSum = 0;
      let maxVal = 0;
      let maxIndex = 0;
      const nyquist = (audioCtx?.sampleRate || 44100) / 2;

      for (let i = 0; i < bufferLength; i++) {
        const val = freqData[i];
        const binHz = (i * nyquist) / bufferLength;
        sumMag += val;
        weightedFreqSum += val * binHz;
        if (binHz >= 250 && binHz <= 650) midBandSum += val;
        if (binHz > 650 && binHz <= 2800) highBandSum += val;
        if (val > maxVal) {
          maxVal = val;
          maxIndex = i;
        }
      }

      let rolloffHz = 2400;
      if (sumMag > 10) {
        const targetSum = sumMag * 0.85;
        let running = 0;
        for (let i = 0; i < bufferLength; i++) {
          running += freqData[i];
          if (running >= targetSum) {
            rolloffHz = Math.round((i * nyquist) / bufferLength);
            break;
          }
        }
      }

      totalFrames++;
      const avg = sumMag / bufferLength;
      const currentDb = Math.round(42 + (avg / 255) * 56);
      if (currentDb > maxDb) maxDb = currentDb;

      const f0 = audioCtx ? estimateAutocorrelationF0(timeData, audioCtx.sampleRate) : null;
      const fftPeakHz = audioCtx && maxIndex > 0 ? Math.round((maxIndex * nyquist) / bufferLength) : 450;
      const framePitch = f0 || (fftPeakHz >= 220 && fftPeakHz <= 1200 ? fftPeakHz : 450);

      if (framePitch >= 220 && framePitch <= 1200) {
        f0History.push(framePitch);
        if (framePitch > 650) highFreqFrames++;
      }

      const centroid = sumMag > 10 ? Math.round(weightedFreqSum / sumMag) : Math.round(framePitch * 2.6);
      centroidHistory.push(centroid);
      rolloffHistory.push(rolloffHz);
      if (midBandSum > 1) {
        bandRatioHistory.push(Number((highBandSum / midBandSum).toFixed(2)));
      }
      zcrHistory.push(computeZeroCrossingRate(timeData));

      const meanPitch =
        f0History.length > 0
          ? Math.round(f0History.reduce((a, b) => a + b, 0) / f0History.length)
          : 455;
      const meanCentroid =
        centroidHistory.length > 0
          ? Math.round(centroidHistory.reduce((a, b) => a + b, 0) / centroidHistory.length)
          : 1280;
      const meanRolloff =
        rolloffHistory.length > 0
          ? Math.round(rolloffHistory.reduce((a, b) => a + b, 0) / rolloffHistory.length)
          : 2450;
      const meanBandRatio =
        bandRatioHistory.length > 0
          ? Number((bandRatioHistory.reduce((a, b) => a + b, 0) / bandRatioHistory.length).toFixed(2))
          : 0.94;
      const meanZcr =
        zcrHistory.length > 0
          ? Number((zcrHistory.reduce((a, b) => a + b, 0) / zcrHistory.length).toFixed(3))
          : 0.09;
      const hyperPhonationPct = Math.round((highFreqFrames / (totalFrames || 1)) * 100);

      let rhythmPattern = 'Rhythmic rising pulses with sucking pauses';
      if (hyperPhonationPct >= 35) {
        rhythmPattern = 'High-pitch strained continuous acoustic signature';
      } else if (maxDb > 85) {
        rhythmPattern = 'Urgent high-intensity sharp acoustic bursts';
      } else if (meanPitch < 395) {
        rhythmPattern = 'Falling low-mid cadence with yawning breath tails';
      }

      realAcousticsRef.current = {
        dominantPitchHz: meanPitch,
        spectralCentroidHz: meanCentroid,
        spectralRolloffHz: meanRolloff,
        highMidBandRatio: meanBandRatio,
        zcr: meanZcr,
        hyperPhonationPct,
        peakDb: maxDb,
        rhythmPattern,
        sampleDurationSec: 6
      };

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const barWidth = (canvas.width / bufferLength) * 2.5;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (freqData[i] / 255) * canvas.height;
        const gradient = ctx.createLinearGradient(0, canvas.height, 0, 0);
        gradient.addColorStop(0, '#37b1f5');
        gradient.addColorStop(1, '#bae6fd');

        ctx.fillStyle = gradient;
        ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight);
        x += barWidth;
      }
    };

    render();
  };

  const startListening = async () => {
    setErrorMsg('');
    setAnalysisResult(null);
    setSelectedFileLabel(null);
    recordedAudioChunksRef.current = [];
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setErrorMsg('Audio recording is not supported in this browser. Upload an audio clip instead.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserRef.current = analyser;

      if (typeof MediaRecorder !== 'undefined') {
        try {
          const recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedAudioChunksRef.current.push(e.data);
          };
          recorder.start();
          mediaRecorderRef.current = recorder;
        } catch (recErr) {
          console.warn('Audio blob capture fallback:', recErr);
        }
      }

      setIsRecording(true);
      setRecordingSeconds(0);
      drawWaveform();

      let secs = 0;
      timerIntervalRef.current = setInterval(() => {
        secs++;
        setRecordingSeconds(secs);
        if (secs >= 6) {
          void handleStopAndAnalyze('live_mic');
        }
      }, 1000);
    } catch (err: any) {
      console.error('Microphone error:', err);
      setErrorMsg('Microphone permission was declined. Enable mic access or upload an audio clip.');
    }
  };

  const handleUploadCryAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setSelectedFileLabel(file.name);
    setIsAnalyzing(true);

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      const features = analyzeAudioBuffer(decoded);
      await ctx.close().catch(() => {});

      realAcousticsRef.current = features;
      await handleStopAndAnalyze(
        'upload',
        `Uploaded cry recording (${file.name}): ${features.sampleDurationSec}s, F0 ${features.dominantPitchHz} Hz, centroid ${features.spectralCentroidHz} Hz, rolloff ${features.spectralRolloffHz} Hz.`
      );
    } catch (err) {
      console.warn('Audio file decode failed:', err);
      setIsAnalyzing(false);
      setErrorMsg('Could not decode that audio file. Please try WAV, MP3, M4A, or WebM.');
    } finally {
      e.target.value = '';
    }
  };

  const handleStopAndAnalyze = async (sourceType: 'live_mic' | 'demo' | 'upload', customDemoHint?: string) => {
    stopAllMedia();
    setIsAnalyzing(true);
    setErrorMsg('');

    const measured = realAcousticsRef.current;
    const localMatch = scoreCryAgainstPublicDatabases(measured, {
      lastFeedMinutes: elapsedContext.lastFeedMinutes,
      awakeMinutes: elapsedContext.awakeMinutes,
      lastDiaperMinutes: elapsedContext.lastDiaperMinutes
    });

    try {
      const response = await apiFetch('/api/ai/cry-analyzer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          babyName,
          babyAge,
          sourceType,
          elapsedContext,
          acousticInput:
            customDemoHint ||
            `Measured acoustic vector: F0 ${measured.dominantPitchHz} Hz, centroid ${measured.spectralCentroidHz} Hz, rolloff ${measured.spectralRolloffHz} Hz, high/mid ratio ${measured.highMidBandRatio}, ZCR ${measured.zcr}, hyper-phonation ${measured.hyperPhonationPct}%, intensity ${measured.peakDb} dB, cadence ${measured.rhythmPattern}.`,
          acousticMetrics: measured,
          demoType: customDemoHint || null
        })
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const parsedData = await response.json();
      const enriched = {
        ...localMatch,
        ...parsedData,
        secondaryHypothesis: parsedData.secondaryHypothesis || localMatch.secondaryHypothesis,
        acousticProfile: {
          ...localMatch.acousticProfile,
          ...(parsedData.acousticProfile || {})
        }
      };
      setAnalysisResult(enriched);
      setSafeJsonStorageItem('ama_last_cry_analysis', enriched);
    } catch (err) {
      console.warn('Using local acoustic classifier fallback:', err);
      const feedPart = elapsedContext.lastFeedMinutes === null
        ? 'No feed logged today.'
        : `Last feed ${elapsedContext.lastFeedElapsedStr}.`;
      const awakePart = elapsedContext.awakeMinutes === null
        ? ''
        : ` Awake window ${elapsedContext.awakeElapsedStr}.`;
      const fallbackResult = {
        ...localMatch,
        logCrossReferenceSummary: `F0 ${measured.dominantPitchHz} Hz (centroid ${measured.spectralCentroidHz} Hz). ${feedPart}${awakePart}`
      };
      setAnalysisResult(fallbackResult);
      setSafeJsonStorageItem('ama_last_cry_analysis', fallbackResult);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunSamplePattern = (profileKey: string) => {
    const profile = INFANT_ACOUSTIC_CLASS_PROFILES.find((p) => p.key === profileKey);
    if (!profile) return;
    setSelectedFileLabel(null);
    realAcousticsRef.current = {
      dominantPitchHz: profile.f0CentroidHz,
      spectralCentroidHz: profile.spectralCentroidTargetHz,
      spectralRolloffHz: profile.spectralRolloffTargetHz,
      highMidBandRatio: profile.highMidBandRatioTarget,
      zcr: profile.zcrTarget,
      hyperPhonationPct: profile.hyperPhonationTargetPct,
      peakDb: profile.energyDbTarget,
      rhythmPattern: profile.rhythmCadence,
      sampleDurationSec: 6
    };
    void handleStopAndAnalyze('demo', `${profile.categoryLabel}: ${profile.rhythmCadence}`);
  };

  return (
    <div className="bg-white rounded-[40px] p-5 sm:p-7 border border-gray-100 shadow-xl space-y-6 text-left relative overflow-hidden">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center text-2xl shadow-2xs shrink-0">
            🎙️
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500">
              {babyName} • {babyAge}
            </p>
            <h2 className="text-xl sm:text-2xl font-serif font-black text-gray-800">
              Smart Baby Cry Analyzer
            </h2>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center border-none cursor-pointer self-end sm:self-auto whitespace-nowrap"
          >
            ✕
          </button>
        )}
      </div>

      {/* Care Log Context */}
      <div className="bg-slate-50 border border-slate-100 rounded-3xl p-4 sm:p-5">
        <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-2.5 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-primary" />
          <span>Recent Care Context</span>
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-2xs">
            <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Last Feeding</p>
            <p className="text-xs font-black text-gray-800 mt-0.5">{elapsedContext.lastFeedElapsedStr}</p>
          </div>
          <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-2xs">
            <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Awake Window</p>
            <p className="text-xs font-black text-gray-800 mt-0.5">{elapsedContext.awakeElapsedStr}</p>
          </div>
          <div className="bg-white p-3 rounded-2xl border border-gray-100 shadow-2xs col-span-2 sm:col-span-1">
            <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider">Last Diaper</p>
            <p className="text-xs font-black text-gray-800 mt-0.5">{elapsedContext.lastDiaperElapsedStr}</p>
          </div>
        </div>
      </div>

      {/* Live Microphone & Audio Upload Capture */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-6 text-white text-center space-y-5 relative overflow-hidden shadow-xl">
        <div className="relative z-10 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-serif font-black">
              {(() => {
                if (isRecording) return 'Listening to Cry Pattern...';
                if (isAnalyzing) return 'Matching Acoustic Frequency & Care Logs...';
                return 'Record or Upload Baby Audio';
              })()}
            </h3>
            <p className="text-xs text-slate-300 font-medium">
              {(() => {
                if (isRecording) return `Sampling audio... ${6 - recordingSeconds}s remaining`;
                if (selectedFileLabel) return `Last analyzed file: ${selectedFileLabel}`;
                return 'Record 6 seconds near your baby or upload a saved audio clip.';
              })()}
            </p>
          </div>

          <div className="w-full h-20 bg-slate-950/60 rounded-2xl p-2 flex items-center justify-center border border-white/10 relative overflow-hidden">
            <canvas ref={canvasRef} width={300} height={80} className="w-full h-full" />
            {!isRecording && !isAnalyzing && (
              <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-xs font-bold uppercase tracking-widest">
                <span>Ready to Listen</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {isRecording && (
              <button
                type="button"
                onClick={() => handleStopAndAnalyze('live_mic')}
                className="px-6 py-3.5 rounded-full bg-primary hover:bg-primary/90 text-white font-black uppercase text-xs tracking-widest flex items-center gap-2 shadow-lg shadow-primary/30 border-none cursor-pointer whitespace-nowrap"
              >
                <Square className="w-4 h-4 fill-white" />
                <span>Stop &amp; Analyze ({recordingSeconds}s)</span>
              </button>
            )}
            {!isRecording && isAnalyzing && (
              <div className="px-6 py-3.5 rounded-full bg-slate-700 text-white font-bold text-xs flex items-center gap-2 whitespace-nowrap">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span>Checking Soothing Cues...</span>
              </div>
            )}
            {!isRecording && !isAnalyzing && (
              <>
                <button
                  type="button"
                  onClick={startListening}
                  className="px-7 py-3.5 rounded-full bg-primary hover:bg-primary/90 text-white font-black uppercase text-xs tracking-widest flex items-center gap-2 shadow-xl shadow-primary/30 border-none cursor-pointer transition-all whitespace-nowrap"
                >
                  <Mic className="w-4 h-4" />
                  <span>Record 6s Cry</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-5 py-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white font-bold uppercase text-xs tracking-wider flex items-center gap-2 border border-white/20 cursor-pointer transition-all whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Audio</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleUploadCryAudio}
                  className="hidden"
                />
              </>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-primary/5 border border-primary/20 rounded-2xl flex items-center gap-3 text-gray-800 text-xs font-bold">
          <AlertCircle className="w-5 h-5 shrink-0 text-primary" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Common Cry Pattern Shortcuts */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <p className="text-xs font-black uppercase tracking-wider text-gray-700">
            Explore Soothing Guides by Cry Sound
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {INFANT_ACOUSTIC_CLASS_PROFILES.map((profile) => (
            <button
              key={profile.key}
              type="button"
              onClick={() => handleRunSamplePattern(profile.key)}
              disabled={isAnalyzing}
              className="p-3 bg-gray-50 hover:bg-primary/5 hover:border-primary/30 border border-gray-200 rounded-2xl text-left transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-black text-gray-800 leading-snug">{profile.title}</p>
                <p className="text-[10px] text-primary font-semibold mt-1">
                  {profile.f0RangeHz[0]}–{profile.f0RangeHz[1]} Hz
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Results Display */}
      {analysisResult && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-primary/5 border-2 border-primary/20 rounded-3xl p-5 sm:p-6 space-y-4 text-left"
        >
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-primary/10 pb-3">
            <div>
              <h3 className="text-lg sm:text-xl font-serif font-black text-gray-900">
                {analysisResult.causeTitle}
              </h3>
            </div>
            <span className="text-xs font-bold text-gray-800 bg-white px-3 py-1.5 rounded-xl shadow-2xs border border-primary/20 whitespace-nowrap">
              Pattern Match: <strong>{analysisResult.confidenceScore}%</strong>
            </span>
          </div>

          {analysisResult.acousticProfile && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-white p-3 rounded-2xl border border-primary/10">
                <p className="text-[9px] text-gray-400 font-bold uppercase">Fundamental Pitch (F0)</p>
                <p className="font-black text-gray-900">{analysisResult.acousticProfile.pitchHz}</p>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-primary/10">
                <p className="text-[9px] text-gray-400 font-bold uppercase">Spectral Centroid</p>
                <p className="font-black text-gray-900">{analysisResult.acousticProfile.spectralCentroidHz || '1280 Hz'}</p>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-primary/10">
                <p className="text-[9px] text-gray-400 font-bold uppercase">Spectral Rolloff</p>
                <p className="font-black text-gray-900">{analysisResult.acousticProfile.spectralRolloffHz || '2450 Hz'}</p>
              </div>
              <div className="bg-white p-3 rounded-2xl border border-primary/10">
                <p className="text-[9px] text-gray-400 font-bold uppercase">Peak Level</p>
                <p className="font-black text-gray-900">{analysisResult.acousticProfile.intensity}</p>
              </div>
            </div>
          )}

          {analysisResult.databaseComparison && (
            <div className="p-3.5 bg-white rounded-2xl border border-primary/10 text-xs space-y-1">
              <p className="text-[10px] text-primary font-black uppercase tracking-wider">Acoustic Summary</p>
              <p className="text-gray-700 leading-relaxed font-medium">{analysisResult.databaseComparison}</p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-white p-3.5 rounded-2xl border border-primary/10 space-y-1">
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Vocal Cadence Cue</p>
              <p className="font-black text-gray-800">{analysisResult.soundReflexCode}</p>
              {analysisResult.secondaryHypothesis && (
                <p className="text-[11px] text-gray-500 pt-1">
                  Another possibility: {analysisResult.secondaryHypothesis.causeTitle} ({analysisResult.secondaryHypothesis.confidenceScore}%)
                </p>
              )}
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-primary/10 space-y-1">
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Care Log Cross-Check</p>
              <p className="text-gray-700 font-medium">{analysisResult.logCrossReferenceSummary}</p>
            </div>
          </div>

          {analysisResult.immediateSoothingSteps && (
            <div className="bg-white p-4 rounded-2xl border border-primary/10 space-y-2">
              <p className="text-[10px] text-primary font-black uppercase tracking-wider">Suggested Comfort Steps</p>
              <ul className="space-y-1.5 text-xs text-gray-700 font-medium">
                {analysisResult.immediateSoothingSteps.map((step: string) => (
                  <li key={step} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};
