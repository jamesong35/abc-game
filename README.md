# ABC Game

A web-based game to help kids learn their ABCs. Designed for tablets, phones, and computers.

The home page has three parts, each with a letters and a words version:

- **Explore**: Letters shows A to Z; tap a letter to see and hear it ("A is for Apple"). Words shows the word families; tap one to step through its words ("Cat! C, A, T. Cat!").
- **Play → Find the Letter**: listen and tap the right letter, in capitals (ABC) or lowercase (abc). Each correct answer reveals part of a mystery pet. Five correct answers reveal the whole pet and add it to the collection.
- **Play → Find the Word**: listen and tap the right 3-letter word. Each set of 5 questions uses one word family (cat, hat, bat…), so the words differ only in their first letter. The word's picture appears after it's found. Sets reveal Word Pets, a separate collection.
- **Collect**: two collections of the game's own collectible pets: 31 Letter Pets and 50 Word Pets. Finding a family again evolves it into its next form. Pets have types (Fire, Water, Leaf…) and rarity (common, rare, super rare).

Plain HTML, CSS and JavaScript with no build step. Speech plays pre-made AI voice clips (see below), falling back to the browser's built-in text-to-speech. Progress is saved in the browser on each device.

## Voice clips

Everything the game says is listed in `js/phrases.js`, and `audio/` has a voice clip for each phrase, made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), a free open-source AI voice. The clips sound the same on every device and work offline once played. Anything without a clip uses the device's own voice.

After changing the words, letters, pets or phrases, make the new clips and check them:

```bash
cd tools && npm install && cd ..
node tools/make-voice-clips.mjs
node tools/check-voice-clips.mjs
```

The check uses Whisper (speech-to-text) to flag clips that don't sound like their text. Remake one with `ONLY=<clip-name> SPEED=0.8 node tools/make-voice-clips.mjs`.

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
