// Login autostart: a per-user LaunchAgent that runs the daemon in the foreground at login.
// No KeepAlive on purpose: `stop` must stay stopped, and the MCP shim restarts the daemon on demand.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { home, paths } from './config.js';

export const LABEL = 'es.vestival.teleprompter';
const root = fileURLToPath(new URL('..', import.meta.url));
export const plistPath = () => join(homedir(), 'Library/LaunchAgents', `${LABEL}.plist`);
const domain = () => `gui/${process.getuid()}`;

// process.execPath is a versioned Cellar path that breaks on `brew upgrade`; prefer the stable symlink to the same binary.
export function stableNode() {
  const here = realpathSync(process.execPath);
  return ['/opt/homebrew/bin/node', '/usr/local/bin/node'].find((p) => existsSync(p) && realpathSync(p) === here) ?? process.execPath;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function buildPlist({ node = stableNode(), dir = root, teleprompterHome = home(), log = paths(teleprompterHome).log } = {}) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>${esc(node)}</string><string>${esc(join(dir, 'src/server.js'))}</string></array>
  <key>WorkingDirectory</key><string>${esc(dir)}</string>
  <key>EnvironmentVariables</key>
  <dict><key>TELEPROMPTER_HOME</key><string>${esc(teleprompterHome)}</string></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>${esc(log)}</string>
  <key>StandardErrorPath</key><string>${esc(log)}</string>
</dict>
</plist>
`;
}

const launchctl = (...args) => execFileSync('launchctl', args, { stdio: 'pipe' });
const loaded = () => { try { launchctl('print', `${domain()}/${LABEL}`); return true; } catch { return false; } };

export const isInstalled = () => existsSync(plistPath());

export function enable() {
  mkdirSync(join(homedir(), 'Library/LaunchAgents'), { recursive: true });
  writeFileSync(plistPath(), buildPlist());
  if (loaded()) launchctl('bootout', `${domain()}/${LABEL}`);
  launchctl('bootstrap', domain(), plistPath()); // RunAtLoad starts the daemon now
}

export function disable() {
  if (loaded()) launchctl('bootout', `${domain()}/${LABEL}`);
  if (isInstalled()) unlinkSync(plistPath());
}

export const isLoaded = loaded;
