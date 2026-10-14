import { watch as fsWatch } from 'node:fs';
import { basename } from 'node:path';

// Watch script folders (recursive, *.md, skipping _archive) and the state file. Debounced per kind.
// onScripts()/onState() fire once per quiet period; isOwnWrite() lets the caller drop the daemon's own state.json saves.
export function watch({ dirs, stateFile, onScripts, onState, isOwnWrite = () => false, debounceMs = 300, log = () => {} }) {
  const watchers = [];
  const timers = {};
  const later = (kind, fn) => {
    clearTimeout(timers[kind]);
    timers[kind] = setTimeout(fn, debounceMs);
  };

  for (const dir of dirs) {
    try {
      watchers.push(fsWatch(dir, { recursive: true }, (_event, name) => {
        if (!name || !String(name).endsWith('.md') || String(name).split('/').includes('_archive')) return;
        later('scripts', onScripts);
      }));
    } catch (err) {
      log(`cannot watch ${dir}: ${err.message}`);
    }
  }
  try {
    const file = basename(stateFile);
    // Watch the folder: the daemon replaces state.json by rename, which would orphan a watcher on the file itself.
    watchers.push(fsWatch(stateFile.slice(0, -file.length), (_event, name) => {
      if (name !== file) return;
      later('state', () => { if (!isOwnWrite()) onState(); });
    }));
  } catch (err) {
    log(`cannot watch state file: ${err.message}`);
  }

  return {
    active: watchers.length > 0,
    close() {
      for (const t of Object.values(timers)) clearTimeout(t);
      for (const w of watchers) w.close();
    },
  };
}
