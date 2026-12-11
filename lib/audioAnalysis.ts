/**
 * Real audio analysis for the world (optional, never faked).
 *
 * Uses HTMLMediaElement.captureStream() → AnalyserNode. Capturing does NOT reroute the element's
 * output (unlike createMediaElementSource / Firefox's mozCaptureStream), so playback is never
 * affected — no second audio element, no duplicate sound, nothing connected to the speakers.
 *
 * Browsers only expose samples for same-origin or CORS-enabled audio; for other sources the
 * captured stream is silent. AURA detects that ("no-signal") and simply stops reacting instead of
 * inventing motion. Unsupported browsers (Safari, Firefox) report "unsupported".
 */

export type AnalysisState = "off" | "unsupported" | "waiting" | "live" | "no-signal";

const BANDS = 8;
let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let data: Uint8Array<ArrayBuffer> | null = null;
let state: AnalysisState = "off";
let silentSince = 0;
let level = 0;
const bands = new Float32Array(BANDS);

export const analysisState = () => state;
/** Smoothed overall loudness 0…1 (0 when there is no real signal). */
export const audioLevel = () => (state === "live" ? level : 0);
/** Smoothed band energies 0…1, low → high (all 0 without a real signal). */
export const audioBands = () => bands;

type CapturableAudio = HTMLAudioElement & { captureStream?: () => MediaStream };

/** Attach to the global audio element after playback starts (a user gesture has happened). */
export function attachAnalysis(audio: HTMLAudioElement, enabled: boolean) {
  if (!enabled) {
    detachAnalysis();
    state = "off";
    return;
  }
  const el = audio as CapturableAudio;
  const Ctx = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!Ctx || typeof el.captureStream !== "function") {
    state = "unsupported";
    return;
  }
  try {
    ctx ??= new Ctx();
    void ctx.resume().catch(() => undefined);
    if (!analyser) {
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }
    const stream = el.captureStream();
    if (!stream.getAudioTracks().length) {
      state = "waiting";
      return;
    }
    source?.disconnect();
    source = ctx.createMediaStreamSource(stream);
    source.connect(analyser); // analyser only — never connected to ctx.destination
    state = "waiting";
    silentSince = performance.now();
  } catch {
    state = "unsupported";
  }
}

export function detachAnalysis() {
  source?.disconnect();
  source = null;
  level = 0;
  bands.fill(0);
  if (state !== "unsupported") state = "off";
}

/** Sample once per rendered frame. Cheap: one 128-bin read. */
export function sampleAnalysis(playing: boolean, dt: number) {
  if (!analyser || !data || !source || (state !== "waiting" && state !== "live" && state !== "no-signal")) return;
  if (!playing) {
    level += (0 - level) * Math.min(1, dt * 3);
    for (let i = 0; i < BANDS; i++) bands[i] += (0 - bands[i]) * Math.min(1, dt * 3);
    return;
  }
  analyser.getByteFrequencyData(data);
  let sum = 0;
  const n = data.length;
  for (let b = 0; b < BANDS; b++) {
    // Log-ish band split: more resolution in the lows.
    const lo = Math.floor(n * (Math.pow(2, b) - 1) / 255);
    const hi = Math.max(lo + 1, Math.floor(n * (Math.pow(2, b + 1) - 1) / 255));
    let acc = 0;
    for (let i = lo; i < hi; i++) acc += data[i];
    const v = acc / ((hi - lo) * 255);
    bands[b] += (v - bands[b]) * Math.min(1, dt * 8);
    sum += v;
  }
  const raw = sum / BANDS;
  level += (raw - level) * Math.min(1, dt * 6);
  const now = performance.now();
  if (raw > 0.002) {
    state = "live";
    silentSince = now;
  } else if (now - silentSince > 3000) {
    // Silent for 3s while playing: cross-origin audio without CORS (or true silence). Stop reacting.
    state = "no-signal";
    level = 0;
    bands.fill(0);
  }
}
