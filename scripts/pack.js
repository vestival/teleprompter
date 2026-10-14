// Builds dist/teleprompter.mcpb: stage the runtime files, install prod deps, pack with the official tool.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const stage = join(root, 'dist', 'stage');
const out = join(root, 'dist', 'teleprompter.mcpb');
const MCPB = '@anthropic-ai/mcpb@2.1.2';

rmSync(join(root, 'dist'), { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
for (const f of ['bin', 'src', 'ui', 'package.json', 'package-lock.json']) cpSync(join(root, f), join(stage, f), { recursive: true });

const manifest = JSON.parse(readFileSync(join(root, 'extension', 'manifest.json'), 'utf8'));
manifest.version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version; // one source of truth for the version
writeFileSync(join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

execFileSync('npm', ['ci', '--omit=dev', '--ignore-scripts'], { cwd: stage, stdio: 'inherit' });
execFileSync('npx', ['-y', MCPB, 'pack', stage, out], { cwd: root, stdio: 'inherit' });
console.log(`built ${out}`);
