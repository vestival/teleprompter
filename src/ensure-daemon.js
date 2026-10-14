import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { paths } from './config.js';

const serverJs = fileURLToPath(new URL('./server.js', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function isUp(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(500) });
    return (await res.json()).ok === true;
  } catch {
    return false;
  }
}

// Start the daemon detached (it outlives the caller) unless it already answers on `port`.
export async function ensureDaemon({ port, home }) {
  if (await isUp(port)) return { started: false };
  mkdirSync(home, { recursive: true });
  const log = openSync(paths(home).log, 'a');
  const child = spawn(process.execPath, [serverJs], {
    detached: true,
    stdio: ['ignore', log, log],
    env: { ...process.env, TELEPROMPTER_HOME: home, TELEPROMPTER_PORT: String(port) },
  });
  child.unref();
  for (let waited = 0; waited < 5000; waited += 200) {
    await sleep(200);
    if (await isUp(port)) return { started: true, pid: child.pid };
  }
  throw new Error(`daemon not reachable on :${port}; see ${paths(home).log}`);
}
