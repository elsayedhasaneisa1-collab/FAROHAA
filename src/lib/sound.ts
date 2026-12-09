// Tiny Web Audio synth: every sound is generated on the fly (no audio files).
// Sounds are short, soft, and consistent with the playful brand.

export type SoundName = "tap" | "toggle" | "pop" | "boing" | "success" | "error" | "open" | "send" | "whoosh";

const STORAGE_KEY = "farha:sound";
const listeners = new Set<() => void>();
const lastPlayed: Partial<Record<SoundName, number>> = {};

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let hydrated = false;

function emit() {
  listeners.forEach((listener) => listener());
}

export function hydrateSoundPreference() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    enabled = window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    enabled = true;
  }
  emit();
}

export function isSoundEnabled() {
  return enabled;
}

export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSoundEnabled(value: boolean) {
  if (!value) playSound("tap");
  enabled = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? "on" : "off");
  } catch {
    // Private mode: preference lives for the session only.
  }
  emit();
  if (value) playSound("toggle");
}

/** Creates (or resumes) the shared AudioContext. Must first run inside a user gesture. */
export function unlockAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.38;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

type ToneOptions = {
  freq: number;
  to?: number;
  type?: OscillatorType;
  at?: number;
  duration: number;
  gain?: number;
  attack?: number;
  lowpass?: number;
};

function tone(ac: AudioContext, out: AudioNode, o: ToneOptions) {
  const t0 = ac.currentTime + (o.at ?? 0);
  const osc = ac.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + o.duration);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t0 + (o.attack ?? 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.duration);

  let node: AudioNode = osc;
  if (o.lowpass) {
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = o.lowpass;
    osc.connect(filter);
    node = filter;
  }
  node.connect(gain);
  gain.connect(out);
  osc.start(t0);
  osc.stop(t0 + o.duration + 0.05);
}

function noise(ac: AudioContext, out: AudioNode, o: { at?: number; duration: number; gain: number; from: number; to: number }) {
  const length = Math.floor(ac.sampleRate * o.duration);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);

  const t0 = ac.currentTime + (o.at ?? 0);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(o.from, t0);
  filter.frequency.exponentialRampToValueAtTime(o.to, t0 + o.duration);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(o.gain, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  source.start(t0);
}

const CHORD = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6

const RECIPES: Record<SoundName, (ac: AudioContext, out: AudioNode) => void> = {
  tap: (ac, out) => tone(ac, out, { freq: 640, to: 430, type: "triangle", duration: 0.05, gain: 0.11 }),
  toggle: (ac, out) => {
    tone(ac, out, { freq: 540, type: "triangle", duration: 0.05, gain: 0.1 });
    tone(ac, out, { freq: 810, type: "triangle", duration: 0.08, gain: 0.1, at: 0.07 });
  },
  pop: (ac, out) => tone(ac, out, { freq: 300, to: 760, duration: 0.09, gain: 0.17 }),
  boing: (ac, out) => {
    tone(ac, out, { freq: 230, to: 540, duration: 0.14, gain: 0.15 });
    tone(ac, out, { freq: 540, to: 320, duration: 0.2, gain: 0.11, at: 0.14 });
  },
  send: (ac, out) => tone(ac, out, { freq: 420, to: 1000, duration: 0.17, gain: 0.13 }),
  success: (ac, out) => {
    CHORD.forEach((freq, i) => {
      tone(ac, out, { freq, duration: 0.28, gain: 0.13, at: i * 0.085 });
      tone(ac, out, { freq: freq * 2, type: "triangle", duration: 0.2, gain: 0.025, at: i * 0.085 });
    });
  },
  open: (ac, out) => {
    CHORD.forEach((freq, i) => tone(ac, out, { freq, duration: 0.3, gain: 0.13, at: i * 0.08 }));
    [1318.5, 1568, 2093].forEach((freq, i) => tone(ac, out, { freq, duration: 0.45, gain: 0.07, at: 0.36 + i * 0.07 }));
    noise(ac, out, { at: 0.3, duration: 0.5, gain: 0.05, from: 1200, to: 5200 });
  },
  error: (ac, out) => {
    tone(ac, out, { freq: 196, to: 150, type: "triangle", duration: 0.16, gain: 0.15, lowpass: 900 });
    tone(ac, out, { freq: 147, to: 108, type: "triangle", duration: 0.28, gain: 0.15, at: 0.16, lowpass: 700 });
  },
  whoosh: (ac, out) => noise(ac, out, { duration: 0.24, gain: 0.07, from: 400, to: 2400 }),
};

export function playSound(name: SoundName) {
  if (!enabled) return;
  const ac = unlockAudio();
  if (!ac || !master) return;

  const now = performance.now();
  const minGap = name === "tap" ? 40 : 90;
  if (now - (lastPlayed[name] ?? 0) < minGap) return;
  lastPlayed[name] = now;

  try {
    RECIPES[name](ac, master);
  } catch {
    // Audio is a nicety; never let it break the UI.
  }
}
