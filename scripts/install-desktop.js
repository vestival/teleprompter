// Registers the teleprompter MCP server in Claude Desktop's config. Claude Desktop rewrites that file from memory when
// it quits, so an edit made while it runs is lost: this refuses to run until Claude is closed, then relaunches it.
// `--config <file>` targets another file and skips the running check and the relaunch (used by tests).
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

const i = process.argv.indexOf('--config');
const custom = i > -1 ? process.argv[i + 1] : null;
const file = custom ?? join(homedir(), 'Library/Application Support/Claude/claude_desktop_config.json');

// pgrep does not see the app on macOS (checked), `ps` does
const running = () => spawnSync('ps', ['-axo', 'args'], { encoding: 'utf8' }).stdout.split('\n').some((l) => l.trim() === '/Applications/Claude.app/Contents/MacOS/Claude');
if (!custom && running()) {
  console.error('Claude Desktop sigue abierto: ciérralo del todo (Cmd+Q) y vuelve a ejecutar este comando.');
  process.exit(1);
}

const block = JSON.parse(execFileSync(process.execPath, [new URL('../bin/teleprompter.js', import.meta.url).pathname, 'mcp-config'], { encoding: 'utf8' }));
const config = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
if (existsSync(file)) copyFileSync(file, `${file}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`);
config.mcpServers = { ...config.mcpServers, ...block.mcpServers };
writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
console.log(`registrado en ${file} (servidores: ${Object.keys(config.mcpServers).join(', ')})`);

if (!custom) {
  execFileSync('open', ['-a', 'Claude']);
  console.log('Claude Desktop reabierto. Abre una sesión NUEVA de Cowork.');
}
