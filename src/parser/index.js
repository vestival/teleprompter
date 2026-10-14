import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import demoScript from './demo-script.js';
import idHeadings from './id-headings.js';

// each parser: { name, matches(path, text) -> bool, parse(path, text) -> Video[] }
export const parsers = [];
export const register = (parser) => parsers.push(parser);
register(demoScript); // narrower `matches` first, id-headings (any .md) last
register(idHeadings);

export function parseFile(path, text) {
  const parser = parsers.find((p) => p.matches(path, text));
  return parser ? parser.parse(path, text) : [];
}

export const parserName = (path, text) => parsers.find((p) => p.matches(path, text))?.name;

function mdFiles(dir) {
  const out = [];
  if (!existsSync(dir)) return out; // spec 9: a missing script folder scans as empty
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== '_archive') out.push(...mdFiles(p));
    } else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

const base = (p) => p.split('/').pop();

// scan(dirs) -> { videos, duplicates: [{id, files}], files: n }
export function scan(dirs) {
  const files = dirs.flatMap(mdFiles).sort((a, b) => (base(a) < base(b) ? -1 : base(a) > base(b) ? 1 : a < b ? -1 : 1));
  const byId = new Map();
  const seen = new Map();
  for (const path of files) {
    for (const v of parseFile(path, readFileSync(path, 'utf8'))) {
      if (!v.blocks.some((b) => b.t === 'say')) continue;
      seen.set(v.id, [...(seen.get(v.id) ?? []), v.file]);
      const prev = byId.get(v.id);
      // files ascend: a later file name always wins, same file keeps the first occurrence
      if (!prev || v.file > prev.file) byId.set(v.id, v);
    }
  }
  const videos = [...byId.values()].sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1));
  const duplicates = [...seen].filter(([, f]) => f.length > 1).map(([id, f]) => ({ id, files: f }));
  return { videos, duplicates, files: files.length };
}
