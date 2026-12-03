# ABC Game

A web-based game to help kids learn their ABCs. Designed for tablets, phones, and computers.

The home page has three parts, each with a letters and a words version:

- **Explore**: Letters shows A to Z; tap a letter to see and hear it ("A is for Apple"). Words shows the word families; tap one to step through its words ("Cat! C, A, T. Cat!").
- **Play → Find the Letter**: listen and tap the right letter, in capitals (ABC) or lowercase (abc). Each correct answer reveals part of a mystery pet. Five correct answers reveal the whole pet and add it to the collection.
- **Play → Find the Word**: listen and tap the right 3-letter word. Each set of 5 questions uses one word family (cat, hat, bat…), so the words differ only in their first letter. The word's picture appears after it's found. Sets reveal Word Pets, a separate collection.
- **Collect**: two collections of the game's own collectible pets: 31 Letter Pets and 50 Word Pets. Finding a family again evolves it into its next form. Pets have types (Fire, Water, Leaf…) and rarity (common, rare, super rare).

Plain HTML, CSS and JavaScript with no build step. Speech plays pre-made AI voice clips (see below), falling back to the browser's built-in text-to-speech. Progress is saved in the browser on each device.

## Voice clips

Everything the game says is listed in `js/phrases.js`, and `audio/` has a voice clip for each phrase, voiced by **en-US-Neural2-F**, a [Google Cloud Text-to-Speech](https://cloud.google.com/text-to-speech) voice. The clips sound the same on every device and work offline once played. Anything without a clip uses the device's own voice.

After changing the words, letters, pets or phrases, make the new clips and check them. This needs a Google Cloud API key, restricted to the Cloud Text-to-Speech API, in `tools/.env` (one line: `GOOGLE_TTS_API_KEY=...`; git ignores the file):

```bash
cd tools && npm install && cd ..
PROVIDER=google VOICE=en-US-Neural2-F node tools/make-voice-clips.mjs
node tools/check-voice-clips.mjs
```

Only missing clips are made. Neural2 voices are free for the first 1 million characters a month, and the whole game is about 16,000. Spelled words end in "!" ("Wed! W, E, D.") so voices don't read them as abbreviations like "Wednesday".

The check uses Whisper (speech-to-text) to flag clips that don't sound like their text, including spelled words whose opening word is wrong. Whisper often mishears Neural2-F's short opening words (bat → "that"), so trust your ear over the check. To remake a clip, add `ONLY=<clip-name>` to the command. To pin a word's exact sounds, add it to `PRONOUNCE` in `tools/make-voice-clips.mjs`; try one first with `PIN='{"bed":"bɛd"}'`.

Other voices the tool supports: `PROVIDER=elevenlabs` (its free plan's audio can't be used commercially) and `PROVIDER=kokoro` (free and runs on this computer, but it gets short vowels wrong, e.g. pet → "pat").

## Getting a friendlier voice (fallback)

The game automatically uses the most natural English voice on each device. Downloading a better voice makes a big difference:

- **iPhone / iPad:** Settings → Accessibility → Spoken Content → Voices → English. Download a **Premium** or **Enhanced** voice, such as **Ava (Premium)** or **Zoe (Premium)**. Then close and reopen the game.
- **Mac:** System Settings → Accessibility → Spoken Content → System Voice → Manage Voices, then download the same voices.
- **Android:** Settings → Accessibility → Text-to-speech output. Choose Google's engine and install a high-quality English voice.
- **Windows:** Microsoft Edge has natural voices (Aria, Jenny, Ana) built in; they need an internet connection.

## Run locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. (Opening `index.html` directly from the file system won't work, because the JavaScript modules need a web server.)

## Testing helpers

In the browser console:

Use `abcDebug.letters` for Find the Letter and `abcDebug.words` for Find the Word:

- `abcDebug.letters.setPieces(4)`: put the current mystery pet one answer from done
- `abcDebug.words.findAllBut(1)`: find every word pet but one
- `abcDebug.letters.setCurrent('embit')`: make a specific pet the next mystery
- `abcDebug.words.reset()`: clear that collection's progress

## iOS app (App Store)

The iOS app wraps the game with [Capacitor](https://capacitorjs.com). Needs Node 24 (`nvm use`) and Xcode.

```bash
npm install
npm run sync   # copy the game into www/ and the iOS project
npx cap open ios
```

- `tools/build-web.mjs` copies the game files into `www/` (leaving out `tools/`, `voice-samples/` and the service worker).
- `js/native-storage.js` starts the game. In the app it also backs up saved progress to native storage, so iOS can't wipe it.
- `npm run icons` then `npm run assets` remake the app icon and splash screen from `icons/icon-full.svg`.
- `privacy.html` and `support.html` are the App Store privacy and support pages (served with GitHub Pages). `app-store/listing.md` has the listing text.
