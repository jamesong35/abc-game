// Make the voice clips in audio/: one clip for every phrase part in
// js/phrases.js, skipping clips that already exist (FORCE=1 remakes them all).
//
// Voice services:
//   PROVIDER=google      Google Cloud Text-to-Speech (free tier; needs GOOGLE_TTS_API_KEY in tools/.env)
//   PROVIDER=elevenlabs  ElevenLabs (needs ELEVENLABS_API_KEY in tools/.env)
//   PROVIDER=kokoro      Kokoro, a free open-source voice that runs on this computer
//
// One-time setup:  cd tools && npm install
// Then:            PROVIDER=elevenlabs node tools/make-voice-clips.mjs
// Options:
//   VOICE=<id or name>   Google voice name, ElevenLabs voice id, or Kokoro voice (default af_heart)
//   SPEED=0.9            speaking speed
//   ONLY=<clip,clip>     just these clips (always remade)
//   OUT=<folder>         write somewhere other than audio/ (for trying voices)
//   FORCE=1              remake every clip
//   LIST_VOICES=1        Google/ElevenLabs: list the voices and stop
//   PIN='{"pet":"pɛt"}'   Google: try pinned sounds without editing PRONOUNCE
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const tools = dirname(fileURLToPath(import.meta.url));
const project = join(tools, '..');

// Read tools/.env (KEY=value lines) without overriding the real environment.
if (existsSync(join(tools, '.env'))) {
  for (const line of readFileSync(join(tools, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PROVIDER = process.env.PROVIDER || 'kokoro';
const SPEED = Number(process.env.SPEED) || (PROVIDER === 'kokoro' ? 0.9 : 0.95);
const outDir = process.env.OUT ? resolve(process.env.OUT) : join(project, 'audio');
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const { allParts, clipName } = await import(join(project, 'js/phrases.js'));

// --- ElevenLabs ---------------------------------------------------------------
const ELEVEN = 'https://api.elevenlabs.io';
const ELEVEN_MODEL = process.env.MODEL || 'eleven_v4';

async function eleven(path, init = {}) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('Add ELEVENLABS_API_KEY=... to tools/.env first.');
  const res = await fetch(ELEVEN + path, { ...init, headers: { 'xi-api-key': key, 'Content-Type': 'application/json', ...init.headers } });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

if (process.env.LIST_VOICES && PROVIDER === 'elevenlabs') {
  const { voices } = await (await eleven('/v2/voices?category=premade&page_size=100')).json();
  for (const v of voices) console.log(v.voice_id, v.name.padEnd(12), Object.values(v.labels || {}).join(', '));
  process.exit(0);
}

async function elevenSynth(text) {
  const res = await eleven(`/v1/text-to-speech/${process.env.VOICE}?output_format=pcm_24000`, {
    method: 'POST',
    body: JSON.stringify({
      text,
      model_id: ELEVEN_MODEL,
      voice_settings: { stability: 0.6, similarity_boost: 0.75, speed: SPEED },
    }),
  });
  const pcm = new Int16Array((await res.arrayBuffer()).slice(0));
  return { samples: Float32Array.from(pcm, (s) => s / 32768), rate: 24000 };
}

// --- Google Cloud -------------------------------------------------------------
const GOOGLE = 'https://texttospeech.googleapis.com/v1';

async function google(path, body) {
  const key = process.env.GOOGLE_TTS_API_KEY;
  if (!key) throw new Error('Add GOOGLE_TTS_API_KEY=... to tools/.env first.');
  const res = await fetch(GOOGLE + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Goog-Api-Key': key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Google ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

if (process.env.LIST_VOICES && PROVIDER === 'google') {
  const { voices } = await google('/voices?languageCode=en-US');
  for (const v of voices.sort((a, b) => a.name.localeCompare(b.name))) console.log(v.name.padEnd(28), v.ssmlGender);
  process.exit(0);
}

// Exact sounds (IPA) for words a voice gets wrong, used through SSML. Each
// voice has its own list, found with the Whisper check (e.g. Aoede said "Bed!"
// as "dead"). Add a word if the check keeps flagging it.
const PRONOUNCE = {
  'en-US-Chirp3-HD-Aoede': { bed: 'bɛd', hid: 'hɪd' },
  'en-US-Neural2-F': {},
};

function googleInput(text) {
  const pins = { ...PRONOUNCE[process.env.VOICE], ...(process.env.PIN ? JSON.parse(process.env.PIN) : {}) };
  const words = Object.keys(pins).filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(text));
  if (!words.length) return { text };
  let ssml = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  for (const w of words) ssml = ssml.replace(new RegExp(`\\b(${w})\\b`, 'gi'), `<phoneme alphabet="ipa" ph="${pins[w]}">$1</phoneme>`);
  return { ssml: `<speak>${ssml}</speak>` };
}

async function googleSynth(text) {
  const voice = process.env.VOICE;
  const { audioContent } = await google('/text:synthesize', {
    input: googleInput(text),
    voice: { languageCode: voice.split('-').slice(0, 2).join('-'), name: voice },
    audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 24000, speakingRate: SPEED },
  });
  // LINEAR16 comes back as a WAV file: find its data chunk.
  const b = Buffer.from(audioContent, 'base64');
  let off = 12;
  while (b.toString('ascii', off, off + 4) !== 'data') off += 8 + b.readUInt32LE(off + 4);
  const n = Math.floor(Math.min(b.readUInt32LE(off + 4), b.length - off - 8) / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = b.readInt16LE(off + 8 + i * 2) / 32768;
  return { samples, rate: b.readUInt32LE(24) };
}

// --- Kokoro -------------------------------------------------------------------
let kokoro = null;
let ph = null;

// A capital letter on its own is a letter name: read as part of a sentence,
// "A" can come out as "uh", so each one is turned into sounds by itself.
// Punctuation is kept for the pauses.
async function toPhonemes(text) {
  let out = '';
  for (const piece of text.match(/[^.,!?]+|[.,!?]+/g)) {
    if (/^[.,!?]+$/.test(piece)) { out += piece; continue; }
    const chunks = [];
    let run = [];
    for (const w of piece.trim().split(/\s+/)) {
      if (/^[A-Z]$/.test(w)) {
        if (run.length) chunks.push(await ph(run.join(' ')));
        run = [];
        chunks.push(await ph(`${w}.`));
      } else run.push(w);
    }
    if (run.length) chunks.push(await ph(run.join(' ')));
    out += (out ? ' ' : '') + chunks.join(' ');
  }
  return out;
}

async function kokoroSynth(text) {
  if (!kokoro) {
    const { KokoroTTS } = await import('kokoro-js');
    const { phonemize } = await import('phonemizer');
    ph = async (t) => (await phonemize(t, 'en-us')).join(' ');
    kokoro = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
  }
  const { input_ids } = kokoro.tokenizer(await toPhonemes(text), { truncation: true });
  const audio = await kokoro.generate_from_ids(input_ids, { voice: process.env.VOICE || 'af_heart', speed: SPEED });
  return { samples: audio.audio, rate: audio.sampling_rate };
}

// --- Saving -------------------------------------------------------------------
// Cut the silence around the speech, keeping a short margin.
function trim(samples, rate) {
  let start = 0;
  let end = samples.length - 1;
  while (start < end && Math.abs(samples[start]) < 0.01) start++;
  while (end > start && Math.abs(samples[end]) < 0.01) end--;
  const pad = Math.floor(rate * 0.05);
  return samples.slice(Math.max(0, start - pad), Math.min(samples.length, end + pad));
}

function writeWav(path, samples, rate) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), 44 + i * 2));
  writeFileSync(path, b);
}

async function clip(name, text) {
  const synth = { google: googleSynth, elevenlabs: elevenSynth, kokoro: kokoroSynth }[PROVIDER];
  const { samples, rate } = await synth(text);
  const wav = join(outDir, name + '.wav');
  writeWav(wav, trim(samples, rate), rate);
  // AAC in .m4a plays in every modern browser (Safari, Chrome, Firefox, Edge, Android).
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '32000', wav, join(outDir, name + '.m4a')]);
  rmSync(wav);
}

// --- Main ---------------------------------------------------------------------
if (PROVIDER !== 'kokoro' && !process.env.VOICE) throw new Error('Set VOICE (LIST_VOICES=1 lists them).');
mkdirSync(outDir, { recursive: true });
const wanted = new Map(allParts().map((p) => [clipName(p), p]));

// Remove clips for phrases the game no longer says.
for (const f of readdirSync(outDir)) {
  if (f.endsWith('.m4a') && !wanted.has(f.slice(0, -4))) rmSync(join(outDir, f));
}

let made = 0;
let chars = 0;
const started = Date.now();
for (const [name, text] of wanted) {
  if (only ? !only.has(name) : existsSync(join(outDir, name + '.m4a')) && !process.env.FORCE) continue;
  try {
    await clip(name, text);
  } catch (e) {
    // Out of credits (or another service error): keep what's made so far.
    // Running again later carries on where this stopped.
    console.log(`Stopped at "${text}": ${e.message}`);
    break;
  }
  made++;
  chars += text.length;
  if (made % 25 === 0) console.log(`${made} made (${Math.round((Date.now() - started) / 1000)}s) — ${text}`);
}

const names = readdirSync(outDir).filter((f) => f.endsWith('.m4a')).map((f) => f.slice(0, -4)).sort();
writeFileSync(join(outDir, 'clips.json'), JSON.stringify(names) + '\n');
console.log(`Made ${made} clips (${chars} characters). ${outDir} has ${names.length} of ${wanted.size}.`);
