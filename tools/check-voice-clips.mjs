// Listen to every clip in audio/ with Whisper (speech-to-text) and list the
// ones whose words don't match the phrase they should say. A flagged clip
// needs a human ear: remake it with ONLY=<name> node tools/make-voice-clips.mjs.
//
// Pet names are made up, so Whisper can't spell them; they're left out of
// the comparison. Usage: [OUT=<folder>] node tools/check-voice-clips.mjs [clip-name,...]
import { pipeline } from '@huggingface/transformers';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = join(dirname(fileURLToPath(import.meta.url)), '..');
const { allParts, clipName } = await import(join(project, 'js/phrases.js'));
const { LETTER_SET } = await import(join(project, 'js/creatures.js'));
const { WORD_SET } = await import(join(project, 'js/word-pets.js'));
const names = new Set([...LETTER_SET.creatures, ...WORD_SET.creatures].map((c) => c.name.toLowerCase()));
const clipsDir = process.env.OUT ? resolve(process.env.OUT) : join(project, 'audio');
const only = process.argv[2] ? new Set(process.argv[2].split(',')) : null;

// How Whisper may write a spoken letter name.
const SOUNDS_LIKE = {
  a: 'ay hey eh', b: 'be bee', c: 'see sea', d: 'dee', e: 'ee', f: 'ef eff', g: 'gee', h: 'aitch age',
  i: 'eye aye', j: 'jay', k: 'kay ok okay', l: 'el ell', m: 'em', n: 'en and', o: 'oh owe', p: 'pee pea',
  q: 'queue cue', r: 'are our', s: 'es ess', t: 'tee tea', u: 'you', v: 'vee', w: 'double', x: 'ex',
  y: 'why', z: 'zee zed',
};
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const spellNumber = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10) - 2] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
// Whisper writes "3" or "three"; compare as words.
const words = (s) => (s.toLowerCase().replace(/[’']/g, '').replace(/\d+/g, (d) => (+d < 100 ? spellNumber(+d) : d)).match(/[a-z0-9]+/g) || []);

function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

// 1 = every word heard. Spelled letters may come back as letters ("C"),
// sound-alikes ("see") or run together ("CATCAT"), so a clip also passes when
// its letters match the transcript's letters closely.
function score(expected, heard) {
  const want = words(expected).filter((w) => !names.has(w));
  if (!want.length) return 1;
  const got = new Set(words(heard).flatMap((w) => [w, ...(w.length <= 4 ? w.split('') : [])]));
  const ok = want.filter((w) => got.has(w) || (w.length === 1 && SOUNDS_LIKE[w]?.split(' ').some((s) => got.has(s))));
  const bag = ok.length / want.length;
  const a = want.join('');
  // "Be, be is for bear" -> "b b is for bear" when the clip says the letter B.
  const alike = new Map(want.filter((w) => w.length === 1).flatMap((l) => (SOUNDS_LIKE[l] || '').split(' ').map((s) => [s, l])));
  const b = words(heard).filter((w) => !names.has(w)).map((w) => alike.get(w) || w).join('');
  const letters = 1 - editDistance(a, b) / Math.max(a.length, b.length);
  return letters >= 0.85 ? 1 : Math.max(bag, letters);
}

function readWav(path) {
  const b = readFileSync(path);
  let off = 12;
  while (b.toString('ascii', off, off + 4) !== 'data') off += 8 + b.readUInt32LE(off + 4);
  const n = b.readUInt32LE(off + 4) / 2;
  const pcm = new Float32Array(n);
  for (let i = 0; i < n; i++) pcm[i] = b.readInt16LE(off + 8 + i * 2) / 32768;
  return pcm;
}

const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-base.en', { dtype: 'q8' });
const tmp = mkdtempSync(join(tmpdir(), 'clips-'));
const flagged = [];
let checked = 0;
for (const part of allParts()) {
  const name = clipName(part);
  if (only && !only.has(name)) continue;
  const wav = join(tmp, name + '.wav');
  try {
    execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', join(clipsDir, name + '.m4a'), wav]);
  } catch {
    flagged.push({ name, part, heard: '(no clip)', s: 0 });
    continue;
  }
  const { text } = await asr(readWav(wav));
  // A spelled word ("Pet! P, E, T.") must also start with the right word:
  // a wrong vowel ("Pat") can hide behind correctly spelled letters.
  const spelled = part.match(/^([A-Z][a-z]+)! [A-Z](?:, [A-Z])+\.$/);
  const first = words(text)[0] || '';
  const word = spelled?.[1].toLowerCase();
  const s = spelled && first !== word && first !== word + word ? Math.min(0.5, score(part, text)) : score(part, text);
  checked++;
  if (s < 1) flagged.push({ name, part, heard: text.trim(), s });
}
rmSync(tmp, { recursive: true });

flagged.sort((a, b) => a.s - b.s);
for (const f of flagged) console.log(`${f.s.toFixed(2)}  ${f.name}\n      says: ${f.part}\n     heard: ${f.heard}`);
console.log(`Checked ${checked} clips, ${flagged.length} flagged.`);
