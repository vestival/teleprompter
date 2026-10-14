// Script library: markdown files in the first scriptDir, edited through the API (Cowork / MCP) instead of by hand.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ActionError } from './actions.js';
import { parseFile } from './parser/index.js';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.md$/;
const MAX_BYTES = 256 * 1024;

function check(file) {
  if (!NAME.test(file ?? '')) throw new ActionError('bad_request', 'file must be a plain name such as my-videos.md (letters, digits, . _ -)');
  return file;
}

const videosIn = (path, text) =>
  parseFile(path, text).filter((v) => v.blocks.some((b) => b.t === 'say')).map((v) => ({ id: v.id, title: v.title, say: v.blocks.filter((b) => b.t === 'say').length }));

export function list(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => NAME.test(f) && statSync(join(dir, f)).isFile()).sort().map((file) => {
    const path = join(dir, file);
    return { file, bytes: statSync(path).size, videos: videosIn(path, readFileSync(path, 'utf8')) };
  });
}

export function read(dir, file) {
  const path = join(dir, check(file));
  if (!existsSync(path)) throw new ActionError('unknown_id', file);
  return { file, content: readFileSync(path, 'utf8') };
}

export function write(dir, file, content) {
  check(file);
  if (typeof content !== 'string' || content.trim() === '') throw new ActionError('bad_request', 'content must be a non-empty string');
  if (Buffer.byteLength(content) > MAX_BYTES) throw new ActionError('bad_request', `content over ${MAX_BYTES} bytes`);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, file);
  const created = !existsSync(path);
  writeFileSync(`${path}.tmp`, content);
  renameSync(`${path}.tmp`, path);
  const videos = videosIn(path, content);
  return { file, created, videos, ...(videos.length === 0 && { warning: 'no videos found: a video needs a heading like "## CMP-02. Title" followed by "> \\"spoken text\\"" lines' }) };
}

// Soft delete: moved to _archive/, which scans skip. Nothing is ever removed for good.
export function archive(dir, file) {
  const path = join(dir, check(file));
  if (!existsSync(path)) throw new ActionError('unknown_id', file);
  mkdirSync(join(dir, '_archive'), { recursive: true });
  const to = `${new Date().toISOString().replace(/[:.]/g, '-')}-${file}`;
  renameSync(path, join(dir, '_archive', to));
  return { file, archivedAs: `_archive/${to}` };
}
