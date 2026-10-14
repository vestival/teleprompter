#!/usr/bin/env node
// MCP stdio shim (spec 3.2, 6): stateless, every tool is one HTTP call to the daemon. Logs go to stderr only.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { home, loadConfig } from '../src/config.js';
import { ensureDaemon } from '../src/ensure-daemon.js';
import { ActionError } from '../src/actions.js';
import { parseIds } from '../src/import-priority.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const { port, remote } = loadConfig();
const base = remote ? remote.url.replace(/\/$/, '') : `http://127.0.0.1:${port}`;
// Remote mode (spec 13): Authentik accepts HTTP Basic with a service account + app password (intercept header auth).
const auth = remote?.user && remote?.token ? { Authorization: `Basic ${Buffer.from(`${remote.user}:${remote.token}`).toString('base64')}` } : {};
let starting; // in-flight ensureDaemon, so concurrent calls do not spawn twice

const text = (json, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(json) }], ...(isError && { isError: true }) });

async function call(method, path, body) {
  if (!remote) {
    try {
      // Checked on every call (a local health ping): the daemon may have been stopped or crashed since the last one.
      starting ??= ensureDaemon({ port, home: home() }).finally(() => { starting = undefined; });
      await starting;
    } catch (err) {
      return text({ error: 'daemon_unreachable', detail: `daemon not reachable on :${port}, run Teleprompter.command (${err.message})` }, true);
    }
  }
  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...auth },
      body: ['GET', 'DELETE'].includes(method) ? undefined : JSON.stringify(body ?? {}),
      redirect: 'manual', // a redirect means Authentik is asking for a login: our credentials are missing or wrong
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    return text({ error: remote ? 'remote_unreachable' : 'daemon_unreachable', detail: `${base}: ${err.message}` }, true);
  }
  if (res.status >= 300 && res.status < 400) return text({ error: 'auth_required', detail: `${base} redirected to a login: check remote.user / remote.token in ~/.teleprompter/config.json` }, true);
  const raw = await res.text();
  let json;
  try { json = JSON.parse(raw); } catch { return text({ error: 'bad_response', detail: `HTTP ${res.status} from ${base}: ${raw.slice(0, 120)}` }, true); }
  return text(json, !res.ok);
}

// The daemon cannot open a browser on this Mac when it runs remotely, so the shim does it if no prompter page is connected.
async function openLocalBrowser() {
  const health = await call('GET', '/api/health');
  if (health.isError || JSON.parse(health.content[0].text).uiClients > 0 || process.platform !== 'darwin') return;
  execFile('open', [base], () => {});
}

const server = new McpServer({ name: 'teleprompter', version: pkg.version });

// tool(name, description, zodShape, (args) => [method, path, body?], mapResponse?)
function tool(name, description, shape, request, map = (j) => j) {
  server.registerTool(name, { description, inputSchema: shape }, async (args) => {
    let method, path, body;
    try {
      [method, path, body] = request(args);
    } catch (err) {
      if (err instanceof ActionError) return text({ error: err.code, detail: err.detail }, true);
      throw err;
    }
    const r = await call(method, path, body);
    if (r.isError) return r;
    if (remote && (name === 'open_video' || name === 'next_video')) await openLocalBrowser();
    return text(map(JSON.parse(r.content[0].text)));
  });
}

tool('get_status', 'Current video, queue length, done/skipped counts, missing and duplicate script ids, script folders and last scan time.', {},
  () => ['GET', '/api/status']);

tool('list_queue', 'List videos waiting to be recorded, in priority order (include: queue | done | skipped | all, default queue).',
  { include: z.enum(['queue', 'done', 'skipped', 'all']).optional() },
  ({ include }) => ['GET', `/api/queue?include=${include ?? 'queue'}`],
  ({ queue, current }) => ({ videos: queue, current }));

tool('open_video', 'Show a video in the prompter. Give exactly one of id (e.g. "SER-01") or number (position in the queue, 1-based). Opens the prompter window if none is open.',
  { id: z.string().optional(), number: z.number().int().positive().optional() },
  (args) => ['POST', '/api/open', args]);

tool('next_video', 'Move the prompter to the next queued video (wraps to the first) without changing any status.', {},
  () => ['POST', '/api/next']);

tool('rescan_scripts', 'Re-read the script markdown files now and report added, missing and duplicate video ids.', {},
  () => ['POST', '/api/rescan']);

tool('mark_done', 'Mark a video as recorded (default: the current video), optionally with a note. It leaves the queue and the prompter moves to the next one. Undoable.',
  { id: z.string().optional(), note: z.string().optional() },
  (args) => ['POST', '/api/done', args]);

tool('mark_skipped', 'Postpone a video (default: the current video): it leaves the queue until reopened and the prompter moves to the next one. Undoable.',
  { id: z.string().optional(), note: z.string().optional() },
  (args) => ['POST', '/api/skip', args]);

tool('reopen', 'Put a done or skipped video back in the queue, keeping its takes and notes.',
  { id: z.string() },
  (args) => ['POST', '/api/reopen', args]);

tool('undo', 'Undo the last state change (mark_done, mark_skipped, reopen, set_priority, add_take); up to 20 steps. Notes are not undoable.', {},
  () => ['POST', '/api/undo']);

tool('add_note', 'Add a note (1 to 2000 characters) to a video (default: the current video), e.g. "take 2 is the good one".',
  { id: z.string().optional(), text: z.string() },
  (args) => ['POST', '/api/note', args]);

tool('set_priority', 'Set recording priority: the given video ids go first, in that order; every other video keeps its previous relative order. Unknown ids reject the whole call. With dry_run: true it returns the resulting queue order without changing anything.',
  { ids: z.array(z.string()), dry_run: z.boolean().optional() },
  ({ ids, dry_run }) => ['POST', '/api/priority', { ids, dryRun: dry_run === true }]);

tool('import_priority', 'Set priority from a pasted list of video ids: CSV (first column is the id, a header row is skipped) or JSON (["SER-01", ...] or [{"id": "SER-01"}, ...]). Ids that have no script are ignored and reported in `ignored`. Videos not in the list keep their previous relative order after the listed ones. Use dry_run: true to see the resulting order without applying it.',
  { text: z.string(), format: z.enum(['csv', 'json']), dry_run: z.boolean().optional() },
  ({ text, format, dry_run }) => ['POST', '/api/priority', { ids: parseIds(text, format), ignoreUnknown: true, dryRun: dry_run === true }]);

tool('add_take', 'Count another take of a video (default: the current video).',
  { id: z.string().optional() },
  (args) => ['POST', '/api/take', args]);

tool('get_settings', 'Prompter settings: fontSize, speed (px/s), mirror, guideY (reading line, 0.1-0.9), countdown (seconds).', {},
  () => ['GET', '/api/settings']);

tool('update_settings', 'Change prompter settings. Only the given keys change. fontSize 24-160, speed 5-300, mirror true/false, guideY 0.1-0.9, countdown 0-10.',
  { fontSize: z.number().optional(), speed: z.number().optional(), mirror: z.boolean().optional(), guideY: z.number().optional(), countdown: z.number().optional() },
  (args) => ['PUT', '/api/settings', args]);

const SCRIPT_FORMAT = 'Script format: a video starts at a heading "## ID. Title" (e.g. "## CMP-02. The question every EKS user asks me"); the spoken text is the lines starting with > (e.g. > "Someone at an AWS event asked me..."), one paragraph per line; lines like **0:30** or sub-headings are shown as small cues; entries without > lines are ignored. Several videos can share one file. Exception: a file whose name contains "demo-video-script" is read as ONE video with the fixed id CMP-01, taken from its "## Script" section. Each video in a response has idSource saying where its id came from.';

tool('list_scripts', `List the script files in the library with the videos each one defines. ${SCRIPT_FORMAT}`, {},
  () => ['GET', '/api/scripts']);

tool('get_script', 'Read the full markdown of one script file.',
  { file: z.string() },
  ({ file }) => ['GET', `/api/scripts/${encodeURIComponent(file)}`]);

tool('write_script', `Create or overwrite a script file (name like my-videos.md, max 256 KB). The prompter updates at once; videos already recorded keep their state. Returns bytes and sha256 of the stored file, the videos it found with the source of each id (and a warning if none). Duplicate ids across files: the file with the greater name wins, see rescan_scripts. ${SCRIPT_FORMAT}`,
  { file: z.string(), content: z.string() },
  ({ file, content }) => ['PUT', `/api/scripts/${encodeURIComponent(file)}`, { content }]);

tool('archive_script', 'Take a script file out of the library (moved to _archive/, never deleted for good). Its videos leave the queue.',
  { file: z.string() },
  ({ file }) => ['DELETE', `/api/scripts/${encodeURIComponent(file)}`]);

// Reads .md files from THIS Mac and uploads them, so the text never passes through the model (no transcription errors, no size limit of a tool call).
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,100}\.md$/;
server.registerTool('upload_scripts', {
  description: 'Upload script files from a path on this Mac (a .md file, or a folder: its top-level .md files) to the library, byte for byte, and verify each upload by sha256. The path must be inside the home folder. Optional files: only these file names from the folder. Replaces files of the same name. Files with other names than letters, digits, . _ - or over 256 KB are skipped and listed.',
  inputSchema: { path: z.string(), files: z.array(z.string()).optional() },
}, async ({ path, files }) => {
  const full = resolve(path.replace(/^~(?=$|\/)/, homedir()));
  let real;
  try { real = realpathSync(full); } catch { return text({ error: 'bad_request', detail: `no such path: ${full}` }, true); }
  const home = realpathSync(homedir());
  if (real !== home && !real.startsWith(home + sep)) return text({ error: 'bad_request', detail: 'path must be inside the home folder' }, true);
  const names = statSync(real).isDirectory() ? readdirSync(real).filter((f) => f.endsWith('.md') && statSync(join(real, f)).isFile()).sort() : [real.split(sep).pop()];
  const dir = statSync(real).isDirectory() ? real : join(real, '..');
  const wanted = files ? names.filter((f) => files.includes(f)) : names;
  const uploaded = [];
  const skipped = [];
  for (const file of wanted) {
    const buf = readFileSync(join(dir, file));
    if (!NAME.test(file)) { skipped.push({ file, reason: 'name not allowed (letters, digits, . _ - and .md)' }); continue; }
    if (buf.length > 256 * 1024) { skipped.push({ file, reason: 'over 256 KB' }); continue; }
    const r = await call('PUT', `/api/scripts/${encodeURIComponent(file)}`, { content: buf.toString('utf8') });
    const json = JSON.parse(r.content[0].text);
    if (r.isError) { skipped.push({ file, reason: json.detail ?? json.error }); continue; }
    uploaded.push({ file, bytes: json.bytes, sha256: json.sha256, verified: json.sha256 === createHash('sha256').update(buf).digest('hex'), created: json.created, videos: json.videos, ...(json.warning && { warning: json.warning }) });
  }
  if (files) for (const f of files) if (!names.includes(f)) skipped.push({ file: f, reason: 'not found in that folder' });
  return text({ uploaded, skipped });
});

await server.connect(new StdioServerTransport());
console.error(`teleprompter mcp ${pkg.version} ready (daemon :${port})`);
