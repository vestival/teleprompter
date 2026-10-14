import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

const DEFAULTS = {
  scriptDirs: ['/Users/vestival/Documents/Claude2/projects/SRA/content/video'],
  port: 8765,
};

export function home() {
  return process.env.TELEPROMPTER_HOME || join(homedir(), '.teleprompter');
}

export function paths(h = home()) {
  return {
    config: join(h, 'config.json'),
    state: join(h, 'state.json'),
    stateTmp: join(h, 'state.json.tmp'),
    log: join(h, 'daemon.log'),
  };
}

export function loadConfig(h = home()) {
  const p = paths(h);
  mkdirSync(h, { recursive: true });
  if (!existsSync(p.config)) writeFileSync(p.config, JSON.stringify(DEFAULTS, null, 2) + '\n');
  const cfg = { ...DEFAULTS, ...JSON.parse(readFileSync(p.config, 'utf8')) };
  if (process.env.TELEPROMPTER_PORT) cfg.port = Number(process.env.TELEPROMPTER_PORT);
  if (process.env.TELEPROMPTER_SCRIPT_DIRS) cfg.scriptDirs = process.env.TELEPROMPTER_SCRIPT_DIRS.split(':').filter(Boolean);
  // Remote mode (spec 13): the MCP shim talks to a deployed daemon instead of a local one.
  const { TELEPROMPTER_URL: url, TELEPROMPTER_USER: user, TELEPROMPTER_TOKEN: token } = process.env;
  if (url) cfg.remote = { url, user, token };
  return cfg;
}
