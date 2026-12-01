import { useCallback, useEffect, useRef, useState } from "react";

export type RecordingResult = {
  blob: Blob;
  mimeType: string;
  durationMs: number;
  autoStopped: boolean;
};

type Options = {
  /** Silence (ms) after speech that ends the turn automatically. */
  silenceMs?: number;
  /** Hard cap on one answer. */
  maxMs?: number;
  /** Ignore silence before the candidate has said anything. */
  minMs?: number;
  /** RMS level under which audio counts as silence. */
  threshold?: number;
  onAutoStop?: () => void;
};

const pickMimeType = () => {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) ?? "";
};

export function useRecorder(options: Options = {}) {
  const { silenceMs = 2200, maxMs = 180_000, minMs = 1200, threshold = 0.018, onAutoStop } = options;

  const [recording, setRecording] = useState(false);
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState<"unknown" | "granted" | "denied">("unknown");

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const lastVoiceRef = useRef(0);
  const autoStoppedRef = useRef(false);
  const resolveRef = useRef<((result: RecordingResult) => void) | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const autoStopCb = useRef(onAutoStop);
  autoStopCb.current = onAutoStop;

  const cleanupAudio = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (stopTimerRef.current) window.clearInterval(stopTimerRef.current);
    stopTimerRef.current = null;
    ctxRef.current?.close().catch(() => undefined);
    ctxRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setLevel(0);
  }, []);

  const finish = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    const durationMs = Date.now() - startedAtRef.current;
    const mimeType = recorder.mimeType || chunksRef.current[0]?.type || "audio/webm";
    const blob = new Blob(chunksRef.current, { type: mimeType });
    recorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    cleanupAudio();
    resolveRef.current?.({ blob, mimeType, durationMs, autoStopped: autoStoppedRef.current });
    resolveRef.current = null;
  }, [cleanupAudio]);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (recorderRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      setPermission("granted");
      streamRef.current = stream;

      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      autoStoppedRef.current = false;
      startedAtRef.current = Date.now();
      lastVoiceRef.current = Date.now();

      recorder.ondataavailable = event => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = finish;
      recorder.start(250);
      setRecording(true);
      setSeconds(0);

      let lastLevelUpdate = 0;
      const tick = () => {
        if (!ctxRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const now = Date.now();
        if (now - lastLevelUpdate > 80) {
          setLevel(Math.min(1, rms * 7));
          setSeconds(Math.floor((now - startedAtRef.current) / 1000));
          lastLevelUpdate = now;
        }
        if (rms > threshold) lastVoiceRef.current = now;

        const elapsed = now - startedAtRef.current;
        if (elapsed > minMs && now - lastVoiceRef.current > silenceMs) {
          autoStoppedRef.current = true;
          autoStopCb.current?.();
          stop();
          return;
        }
        if (elapsed > maxMs) {
          autoStoppedRef.current = true;
          autoStopCb.current?.();
          stop();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      stopTimerRef.current = window.setInterval(() => {
        setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 500);
    } catch (err) {
      setPermission("denied");
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone access was blocked. Allow it in the browser, or type your answer instead."
          : "The microphone could not be started. Type your answer instead."
      );
      cleanupAudio();
      throw err;
    }
  }, [cleanupAudio, finish, maxMs, minMs, silenceMs, stop, threshold]);

  /** Stop and resolve with the recorded audio. */
  const stopAndGet = useCallback((): Promise<RecordingResult> => {
    return new Promise(resolve => {
      if (!recorderRef.current) {
        resolve({ blob: new Blob(), mimeType: "", durationMs: 0, autoStopped: false });
        return;
      }
      resolveRef.current = resolve;
      stop();
    });
  }, [stop]);

  useEffect(() => () => cleanupAudio(), [cleanupAudio]);

  return { start, stop, stopAndGet, recording, level, seconds, error, permission };
}

/** Browser speech synthesis for the interviewer's voice. */
export function useSpeaker() {
  const [enabled, setEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const pick = () => {
      const voices = window.speechSynthesis.getVoices();
      voiceRef.current =
        voices.find(v => /en-(US|GB)/.test(v.lang) && /Google|Samantha|Daniel|Serena|Natural/i.test(v.name)) ??
        voices.find(v => v.lang.startsWith("en")) ??
        voices[0] ??
        null;
    };
    pick();
    window.speechSynthesis.addEventListener("voiceschanged", pick);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", pick);
  }, []);

  const cancel = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (voiceRef.current) utterance.voice = voiceRef.current;
      utterance.rate = 1.02;
      utterance.pitch = 1;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [enabled]
  );

  return { speak, cancel, speaking, enabled, setEnabled };
}
