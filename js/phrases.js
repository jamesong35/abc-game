// Everything the game says, in one place. The game speaks these, and
// tools/make-voice-clips.mjs makes a voice clip for each one, so the two
// always match. A phrase is a list of parts. Each part is its own clip, and
// the parts play one after another.
import { LETTERS } from './letters.js';
import { WORD_FAMILIES } from './words.js';
import { TYPES, LETTER_SET } from './creatures.js';
import { WORD_SET } from './word-pets.js';

export const PRAISE = ['Great job!', 'You got it!', 'Super!', 'Way to go!', 'Awesome!'];

const cap = (w) => w[0].toUpperCase() + w.slice(1);
const kindOf = (words) => (words ? 'word' : 'letter');

export const P = {
  // Explore
  tapPrompt: (words) => [words ? 'Tap a word family!' : 'Tap a letter!'],
  letterIntro: ({ letter, word }) => [`${letter}! ${letter} is for ${word}.`],
  // Say the word, then spell it. Capitals make the voice say the letter names.
  // "!" rather than "." after the word, or "Wed." is read as "Wednesday".
  spell: (word) => [`${cap(word)}! ${word.toUpperCase().split('').join(', ')}.`],

  // Find the Letter / Find the Word. `target` is a capital letter or a word.
  pickCase: () => ['Pick capital letters or lowercase letters!'],
  find: (words, target) => [`Find the ${kindOf(words)} ${target}!`],
  // "Try again!" is its own clip, shared by every wrong answer.
  wrong: (words, choice) => [`That's the ${kindOf(words)} ${choice}.`, 'Try again!'],
  praise: (text) => [text],
  found: (c, prev, firstTime, rarity, foundAll) => [
    prev ? `Whoa! ${prev.name} evolved into ${c.name}!`
      : firstTime ? `You found ${c.name}!` : `You found another ${c.name}!`,
    ...(prev ? [] : ["It's in your collection now!"]),
    ...(rarity === 'rare' ? ["It's a rare pet!"] : []),
    ...(rarity === 'super' ? ['Wow, a super rare pet!'] : []),
    ...(foundAll ? ['You found every pet!'] : []),
  ],

  // Collect
  petCount: (n) => [n ? `You have ${n} ${n === 1 ? 'pet' : 'pets'}!` : 'Play a game to find pets!'],
  setName: (words) => [words ? 'Word pets!' : 'Letter pets!'],
  pet: (c) => [`${c.name}!`, `${TYPES[c.type].label} type.`],
  notFound: (words) => [words ? 'Play Find the Word to find this pet!' : 'Play Find the Letter to find this pet!'],
};

// The clip file name for one part: "Find the letter A!" -> "find-the-letter-a".
export const clipName = (part) => part.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Every part the game can say, for making the clips.
export function allParts() {
  const words = WORD_FAMILIES.flatMap((f) => f.words.map((w) => w.word));
  const letters = LETTERS.map((l) => l.letter);
  const sets = [LETTER_SET, WORD_SET];
  const pets = sets.flatMap((s) => s.creatures);
  const out = [
    P.tapPrompt(false), P.tapPrompt(true), P.pickCase(),
    ...LETTERS.map(P.letterIntro), ...words.map(P.spell),
    ...[false, true].flatMap((w) => [P.setName(w), P.notFound(w)]),
    ...letters.flatMap((l) => [P.find(false, l), P.wrong(false, l)]),
    ...words.flatMap((w) => [P.find(true, w), P.wrong(true, w)]),
    ...PRAISE.map(P.praise),
    ...sets.flatMap((s) => s.creatures.flatMap((c) => {
      const prev = s.previousForm(c);
      return [
        ...(prev ? [P.found(c, prev, true)] : []),
        P.found(c, null, true, 'super', true), P.found(c, null, false, 'rare'), P.pet(c),
      ];
    })),
    ...Array.from({ length: pets.length + 1 }, (_, n) => P.petCount(n)),
  ].flat();
  return [...new Set(out)];
}
