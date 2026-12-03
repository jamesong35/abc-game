// Starts the game. In the iOS app, it first backs up saved progress.
//
// iOS can clear a web view's localStorage when the device runs low on space,
// which would wipe a child's critter collection. In the app, every game save
// (keys starting "abcgame.") is also written to native storage (Capacitor
// Preferences), and anything missing from localStorage is restored from there
// before the game loads. In a browser this does nothing.

const PREFIX = 'abcgame.';
const prefs = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.Preferences : null;

async function restore() {
  const { keys } = await prefs.keys();
  for (const key of keys) {
    if (!key.startsWith(PREFIX) || localStorage.getItem(key) !== null) continue;
    const { value } = await prefs.get({ key });
    if (value !== null) localStorage.setItem(key, value);
  }
  // Back up anything saved before the backup existed.
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key.startsWith(PREFIX) && !keys.includes(key)) {
      await prefs.set({ key, value: localStorage.getItem(key) });
    }
  }
}

function mirrorWrites() {
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    setItem.call(this, key, value);
    if (this === localStorage && String(key).startsWith(PREFIX)) {
      prefs.set({ key: String(key), value: String(value) }).catch(() => {});
    }
  };
}

if (prefs) {
  try {
    await restore();
  } catch { /* native storage unavailable: carry on with localStorage alone */ }
  mirrorWrites();
}

await import('./main.js');
