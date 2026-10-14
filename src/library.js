// Script library: markdown files in the first scriptDir, edited through the API (Cowork / MCP) instead of by hand.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ActionError } from './actions.js';
import { categoryOf } from './categories.js';
import { parseFile, parserName } from './parser/index.js';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.md$/;
const MAX_BYTES = 256 * 1024;

function check(file) {
  if (!NAME.test(file ?? '')) throw new ActionError('bad_request', 'file must be a plain name such as my-videos.md (letters, digits, . _ -)');
  return file;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// Where each id comes from: a "## ID. Title" heading, or the fixed id the demo-script parser gives files named *demo-video-script*.
const videosIn = (path, text) => {
  const demo = parserName(path, text) === 'demo-script';
  return parseFile(path, text).filter((v) => v.blocks.some((b) => b.t === 'say')).map((v) => ({
    id: v.id,
    title: v.title,
    say: v.blocks.filter((b) => b.t === 'say').length,
    category: categoryOf(v.file),
    idSource: demo ? 'filename rule: a file named *demo-video-script* is always CMP-01 (src/parser/demo-script.js)' : `heading "## ${v.id}. ..." at line ${v.line}`,
  }));
};

export function list(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => NAME.test(f) && statSync(join(dir, f)).isFile()).sort().map((file) => {
    const path = join(dir, file);
    const raw = readFileSync(path);
    return { file, bytes: raw.length, sha256: sha256(raw), videos: videosIn(path, raw.toString('utf8')) };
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
  const stored = readFileSync(path);
  return { file, created, bytes: stored.length, sha256: sha256(stored), videos, ...(videos.length === 0 && { warning: 'no videos found: a video needs a heading like "## CMP-02. Title" followed by "> \\"spoken text\\"" lines' }) };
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
