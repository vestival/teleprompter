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

export function paths() {
  const h = home();
  return {
    config: join(h, 'config.json'),
    state: join(h, 'state.json'),
    stateTmp: join(h, 'state.json.tmp'),
    log: join(h, 'daemon.log'),
  };
}

export function loadConfig() {
  const p = paths();
  mkdirSync(home(), { recursive: true });
  if (!existsSync(p.config)) writeFileSync(p.config, JSON.stringify(DEFAULTS, null, 2) + '\n');
  const cfg = { ...DEFAULTS, ...JSON.parse(readFileSync(p.config, 'utf8')) };
  if (process.env.TELEPROMPTER_PORT) cfg.port = Number(process.env.TELEPROMPTER_PORT);
  return cfg;
}
