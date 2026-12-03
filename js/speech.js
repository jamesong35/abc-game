// Speech: pre-made voice clips where we have them, otherwise the browser's
// built-in text-to-speech.
// Each device has its own set of voices, so we score them and use the most
// natural-sounding English voice available.
import { audioContext } from './sounds.js';
import { clipName } from './phrases.js';

const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

// Natural, friendly voices on common devices:
// Apple (iPhone, iPad, Mac), Microsoft Edge "Natural" voices, Google (Chrome/Android).
const FRIENDLY = [
  'Ava', 'Zoe', 'Allison', 'Samantha', 'Evan', 'Nathan', 'Joelle', 'Noelle', 'Susan', 'Tom',
  'Karen', 'Serena', 'Kate', 'Moira', 'Tessa', 'Fiona',
  'Ana', 'Aria', 'Jenny', 'Emma', 'Michelle', 'Ava Multilingual', 'Libby', 'Sonia', 'Natasha',
  'Google US English', 'Google UK English Female',
];

// Novelty and older robotic-sounding voices that ship on Apple devices.
const ROBOTIC = [
  'Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Good News', 'Jester',
  'Organ', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox', 'Fred', 'Junior', 'Ralph',
  'Kathy', 'Princess', 'Deranged', 'Hysterical', 'Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed',
  'Rocko', 'Sandy', 'Shelley',
];

const hasWord = (name, word) => new RegExp(`(^|[^a-z])${word}([^a-z]|$)`, 'i').test(name);

// Higher score = better voice. Exported so it can be tested.
export function scoreVoice(v, online = true) {
  if (!/^en([-_]|$)/i.test(v.lang)) return -Infinity;
  const name = v.name;
  let score = 0;
  if (/premium/i.test(name)) score += 100;
  if (/natural|neural/i.test(name)) score += 90;
  if (/enhanced/i.test(name)) score += 70;
  if (/^Google/i.test(name)) score += 60;
  if (FRIENDLY.some((w) => hasWord(name, w))) score += 40;
  if (ROBOTIC.some((w) => hasWord(name, w))) score -= 200;
  if (/en[-_]US/i.test(v.lang)) score += 10;
  else if (/en[-_](GB|AU|CA|IE|NZ)/i.test(v.lang)) score += 5;
  // Online-only voices (Google, Edge Natural) don't work without internet.
  if (!online && v.localService === false) score -= 300;
  if (v.default) score += 1;
  return score;
}

export function bestVoice(voices, online = true) {
  let best = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const s = scoreVoice(v, online);
    if (s > bestScore) { best = v; bestScore = s; }
  }
  return best;
}

let voice = null;
function pickVoice() {
  if (!synth) return;
  voice = bestVoice(synth.getVoices(), navigator.onLine !== false);
  window.__voice = voice?.name || null; // handy for testing
}

if (synth) {
  pickVoice();
  synth.addEventListener?.('voiceschanged', pickVoice);
  window.addEventListener('online', pickVoice);
  window.addEventListener('offline', pickVoice);
}

// Clips need Web Audio; the fallback needs the device voice.
export const speechAvailable = () => !!synth || (clipNames.size > 0 && !!(window.AudioContext || window.webkitAudioContext));

// --- Recorded clips ---------------------------------------------------------
// Pre-made AI voice clips (audio/*.m4a, voiced by Google Cloud's en-US-Neural2-F) sound the same on
// every device. audio/clips.json lists which clips exist; anything without a
// clip falls back to the device voice.
let clipNames = new Set();
const clipList = fetch('audio/clips.json')
  .then((r) => (r.ok ? r.json() : []))
  .then((names) => { clipNames = new Set(names); })
  .catch(() => {});

const buffers = new Map(); // clip name -> Promise<AudioBuffer>
let playing = []; // sources currently scheduled
let playId = 0;

// Trim the silence the voice model and the encoder leave around each clip,
// so letters spelled one after another keep an even rhythm.
function trim(ctx, buf) {
  const data = buf.getChannelData(0);
  const threshold = 0.01;
  let start = 0;
  let end = data.length - 1;
  while (start < end && Math.abs(data[start]) < threshold) start++;
  while (end > start && Math.abs(data[end]) < threshold) end--;
  const pad = Math.floor(buf.sampleRate * 0.03);
  start = Math.max(0, start - pad);
  end = Math.min(data.length, end + pad);
  const out = ctx.createBuffer(1, end - start, buf.sampleRate);
  out.copyToChannel(data.subarray(start, end), 0);
  return out;
}

function loadClip(ctx, name) {
  if (!buffers.has(name)) {
    const p = fetch(`audio/${name}.m4a`)
      // The iOS app (Capacitor) serves audio files without an HTTP status, so
      // status 0 counts as loaded. A missing or broken file still fails to decode.
      .then((r) => { if (!r.ok && r.status !== 0) throw new Error(name); return r.arrayBuffer(); })
      .then((b) => new Promise((ok, fail) => ctx.decodeAudioData(b, ok, fail)))
      .then((buf) => trim(ctx, buf));
    p.catch(() => buffers.delete(name)); // allow a retry later
    buffers.set(name, p);
  }
  return buffers.get(name);
}

function stopClips() {
  playId++;
  for (const s of playing) { try { s.stop(); } catch {} }
  playing = [];
}

const GAP = 0.2; // seconds between the parts of a phrase

// Say a phrase from phrases.js (a list of parts, or a single string). Plays the
// voice clips when every part has one, otherwise uses the device voice.
export async function say(phrase) {
  const parts = [].concat(phrase);
  const text = parts.join(' ');
  window.__lastSpoken = text; // handy for testing
  window.__lastClips = null;
  stopClips();
  synth?.cancel();
  const id = playId;
  const ctx = audioContext();
  await clipList;
  if (id !== playId) return; // something else started speaking meanwhile
  const names = parts.map(clipName);
  if (!ctx || !names.every((n) => clipNames.has(n))) return speakText(text);
  let bufs;
  try {
    bufs = await Promise.all(names.map((n) => loadClip(ctx, n)));
  } catch {
    if (id === playId) speakText(text);
    return;
  }
  if (id !== playId) return;
  window.__lastClips = names; // handy for testing
  let t = ctx.currentTime + 0.05;
  for (const buf of bufs) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(t);
    t += buf.duration + GAP;
    playing.push(src);
  }
}

// The device's own voice.
function speakText(text) {
  if (!synth) return;
  if (!voice) pickVoice();
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.lang = voice?.lang || 'en-US';
  u.rate = 0.9;
  u.pitch = 1.05;
  synth.speak(u);
}

export function stopSpeech() {
  stopClips();
  synth?.cancel();
}

// iOS only allows speech after a user gesture. Speaking a silent
// utterance on the first tap unlocks it for the rest of the session.
let unlocked = false;
export function unlockSpeech() {
  if (unlocked || !synth) return;
  unlocked = true;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  synth.speak(u);
}
