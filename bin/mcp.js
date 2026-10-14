#!/usr/bin/env node
// MCP stdio shim (spec 3.2, 6): stateless, every tool is one HTTP call to the daemon. Logs go to stderr only.
import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { home, loadConfig } from '../src/config.js';
import { ensureDaemon } from '../src/ensure-daemon.js';
import { ActionError } from '../src/actions.js';
import { parseIds } from '../src/import-priority.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const { port } = loadConfig();
let starting; // in-flight ensureDaemon, so concurrent calls do not spawn twice

const text = (json, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(json) }], ...(isError && { isError: true }) });

async function call(method, path, body) {
  try {
    // Checked on every call (a local health ping): the daemon may have been stopped or crashed since the last one.
    starting ??= ensureDaemon({ port, home: home() }).finally(() => { starting = undefined; });
    await starting;
  } catch (err) {
    return text({ error: 'daemon_unreachable', detail: `daemon not reachable on :${port}, run Teleprompter.command (${err.message})` }, true);
  }
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
  });
  const json = await res.json();
  return text(json, !res.ok);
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

tool('set_priority', 'Set recording priority: the given video ids go first, in that order; every other video keeps its previous relative order. Unknown ids reject the whole call.',
  { ids: z.array(z.string()) },
  (args) => ['POST', '/api/priority', args]);

tool('import_priority', 'Set priority from a pasted list of video ids: CSV (first column is the id, a header row is skipped) or JSON (["SER-01", ...] or [{"id": "SER-01"}, ...]). Ids that have no script are ignored and reported in `ignored`.',
  { text: z.string(), format: z.enum(['csv', 'json']) },
  ({ text, format }) => ['POST', '/api/priority', { ids: parseIds(text, format), ignoreUnknown: true }]);

await server.connect(new StdioServerTransport());
console.error(`teleprompter mcp ${pkg.version} ready (daemon :${port})`);
