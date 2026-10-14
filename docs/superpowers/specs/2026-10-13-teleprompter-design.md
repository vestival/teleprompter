# Teleprompter — design spec (2026-10-13)

Local macOS teleprompter that serves video scripts one by one as a priority queue. Victor reads on the Mac monitor (phone camera sits where the monitor is), controls it by keyboard, foot pedal or Spanish voice; Claude Desktop sets priorities and reads status over MCP.

## 1. Goals

- Parse the SRA markdown scripts into videos (ID, title, spoken lines, cue lines) without editing the scripts.
- Queue ordered by priority pushed from Claude Desktop. Show ONE video at a time; "listo" marks it done and offers the next.
- Skip/postpone, undo, notes, takes counter, done archive, reopen.
- Prompter: big text auto-scroll, countdown, adjustable reading line, mirror, font/speed persisted.
- Voice (es-ES) + keyboard + foot pedal. Only safe commands while scrolling.
- State survives script rewrites, file renames (version bumps), IDs that vanish and come back, duplicate IDs.
- Launch: double-click one file, or Claude Desktop starts it on demand. No cloud, no accounts, minimal deps.

## 2. Non-goals

- Phone remote, cloud sync, recording video, editing scripts, writing back to the Google Sheet/Airtable. The Sheet stays the list of record for publishing; this app tracks *recording* state only. Claude Desktop is the bridge (it can read the Sheet and call `set_priority`).
- Windows/Linux. Multi-user. Auth.
- Rancher/SUSE-ecosystem tooling preference: irrelevant here (no infra, no cluster, purely local desktop tool).

## 3. Architecture

### 3.1 Stack: Node 22+ ESM, plain JavaScript, two runtime deps

| Option | MCP server | Local web UI | Install | Verdict |
|---|---|---|---|---|
| Node 22+ (ESM JS, `node --test`, `node:http`) | `@modelcontextprotocol/sdk` stdio, reference impl, best docs | stdlib `http` + static HTML (the v0 page was already HTML/JS) | Node 26 present (`/opt/homebrew/bin/node`), `npm i` | **Chosen** |
| Python | `mcp` package needs 3.10+; system has 3.9.6 → extra interpreter install | stdlib ok (the v0) | brittle venv story for Claude Desktop | No |
| Swift menubar | hand-rolled MCP JSON-RPC, Xcode build, two languages (Swift + web) | WKWebView | heaviest for Sonnet | No |
| Bun/TS | fine, but adds a compile/runtime variant Claude Desktop must find | same | one more thing to break | No |

Deps: `@modelcontextprotocol/sdk` and its peer `zod`. Nothing else (no express, no bundler, no TypeScript). Tests: `node --test`.

### 3.2 Process model: one daemon + thin stdio MCP shim

```
Claude Desktop ──stdio──▶ bin/mcp.js (shim) ──HTTP localhost:8765──▶ server.js (daemon)
Finder double-click ─────▶ Teleprompter.command ──────────────────▶ server.js (daemon) ──▶ opens browser
Browser (Chrome/Safari) ──HTTP + SSE /api/events───────────────────▶ server.js (daemon)
                                                                    state.json (atomic writes)
```

- **Daemon** (`src/server.js`): owns state in memory, persists to `state.json`, serves REST API, SSE event stream and the static UI. Single writer → no file locking.
- **Shim** (`bin/mcp.js`): MCP stdio server launched by Claude Desktop. Every tool call = one `fetch` to the daemon. Before the first call it runs `ensureDaemon()`: `GET /api/health`; if down, `spawn(node, [server.js], {detached:true, stdio:'ignore'}).unref()` then poll health up to 5 s.
- **Why not make the MCP process the daemon**: Claude Desktop kills its MCP children on quit/restart, which would kill the prompter mid-recording, and a double-click launch would collide on the port. Why not shared-file state with two writers: no live push to the browser and lock races. Daemon+shim is the smallest design that gives one writer, live UI updates and independent lifecycles.
- Daemon lifecycle: stays up until `teleprompter stop` (`POST /api/quit`) or logout. Second `server.js` start exits 0 with "already running" if health answers.

### 3.3 Files

```
bin/mcp.js                 MCP stdio shim
bin/teleprompter.js        CLI: start | stop | status | check | golden
Teleprompter.command       double-click launcher (chmod +x)
src/server.js              daemon: http + sse + static
src/api.js                 route handlers (pure functions over store)
src/ensure-daemon.js       health check / spawn / poll
src/config.js              paths + config.json
src/parser/index.js        registry + scan(dirs)
src/parser/id-headings.js  `## ID. Title` format
src/parser/demo-script.js  `## Script` → CMP-01 format
src/store.js               state load/save/reconcile/queue
src/actions.js             markDone, markSkipped, reopen, addNote, addTake, setPriority, undo
ui/index.html ui/app.js ui/commands.js ui/style.css
test/*.test.js  test/fixtures/scripts/*.md  test/fixtures/golden/videos.json
```

### 3.4 Paths and config

- `TELEPROMPTER_HOME` (default `~/.teleprompter/`): `config.json`, `state.json`, `state.json.tmp`, `daemon.log`.
- `config.json`: `{"scriptDirs": ["/Users/vestival/Documents/Claude2/projects/SRA/content/video"], "port": 8765}`. Created with these defaults on first run if missing. Subdirs named `_archive` are skipped.
- Port fixed 8765 unless `config.port`. Daemon binds `127.0.0.1` only.

## 4. Data model

### 4.1 Parsed video (from scripts, never persisted)

```json
{ "id": "CMP-02", "title": "The question every EKS user asks me",
  "file": "sra-video-scripts-block1-v2-20260929.md", "line": 27,
  "blocks": [ {"t":"cue","text":"0:00"}, {"t":"say","text":"Someone at an AWS event…"} ] }
```

Parser contract (`src/parser/index.js`):

```js
// each parser: { name, matches(path, text) -> bool, parse(path, text) -> Video[] }
// scan(dirs) -> { videos: Video[], duplicates: [{id, files:[...]}], files: n }
```

Rules (locked):
- `id-headings`: heading `^#{2,3} ([A-Z]+-?\d+)\. (.+)$` starts a video; it ends at the next heading of same or higher level. Inside: `> "…"` or `> …` lines → `say` (quotes stripped, `**` stripped); `**m:ss**` lines → `cue` (text = whole line minus `**`); other `###`/`####` headings inside → `cue`. Blank/other lines ignored. A video with zero `say` blocks is dropped (that is how the ideas file's C1/M1/L1 entries are excluded).
- `demo-script`: matches when file name contains `demo-video-script`; `## Script` section (until next `## `) becomes id `CMP-01`, title `SRA long-form demo`; its `### 0:00 to 0:30. …` headings → `cue`.
- Parser order: `demo-script` first, then `id-headings`; the first parser whose `matches` returns true handles the file. Adding a format = add a file + register it + add a fixture + golden.
- **ID = key.** Uppercase, as written. Duplicate ID across files (after dropping say-less entries): the file with the lexicographically greatest name wins (version bumps sort later), the others are reported in `duplicates`. Same ID twice in one file: first occurrence wins, reported.
- Files are sorted by name; video order within scan = file order then line order. That order is the fallback priority for IDs Claude has not ranked.

### 4.2 Persisted state (`state.json`)

```json
{
  "version": 1,
  "order": ["SER-01", "CMP-02"],
  "current": "SER-01",
  "videos": {
    "SER-01": { "status": "queued", "takes": 0, "notes": [], "doneAt": null, "skippedAt": null, "firstSeen": "2026-10-13T10:00:00Z", "lastSeen": "2026-10-13T10:00:00Z" },
    "CMP-02": { "status": "done", "takes": 2, "notes": [{"ts":"…","text":"take 2 is the good one"}], "doneAt": "…", "skippedAt": null, "firstSeen": "…", "lastSeen": "…" }
  },
  "settings": { "fontSize": 64, "speed": 40, "mirror": false, "guideY": 0.42, "countdown": 3 },
  "undo": [ { "ts": "…", "action": "mark_done", "id": "CMP-02", "before": { "status": "queued", "doneAt": null, "skippedAt": null }, "beforeCurrent": "CMP-02" } ]
}
```

- `status` ∈ `queued | done | skipped`. `skipped` = postponed: out of the queue until `reopen`.
- `order`: explicit priority list. Queue = scanned videos with `status=queued`, sorted by index in `order`, unranked ones after, in scan order.
- `current`: the id the prompter shows. `null` → first of queue.
- Reconcile on every scan (`store.reconcile(scan)`): new ids get a `videos` entry (`queued`); existing entries are **never deleted or reset**; ids absent from the scan are kept and flagged `missing:true` in API output (hidden from queue, visible in `get_status.missing`). Reappearing ids just update `lastSeen`.
- Saves are atomic: write `state.json.tmp`, `rename`. Load failure (corrupt JSON) → copy to `state.json.broken-<ts>`, start empty, log a warning; never silently overwrite.
- `undo` keeps the last 20 state-changing actions (mark_done, mark_skipped, reopen, set_priority, add_take). `undo()` restores `before` on that id (or whole `order` for set_priority) and `current`. Notes are not undoable (append-only).

## 5. HTTP API (daemon, JSON, 127.0.0.1:8765)

| Method/path | Body | Returns |
|---|---|---|
| GET `/api/health` | | `{ok:true, pid, version, uiClients}` |
| GET `/api/status` | | `Status` (see 6.1 get_status) |
| GET `/api/queue[?include=queue\|done\|skipped\|all]` | | `{queue:[VideoSummary], current: id\|null}` (`include` default `queue`; other values change which videos `queue` holds; T8 maps this to `list_queue`) |
| GET `/api/video/:id` | | `VideoSummary + blocks` |
| POST `/api/open` | `{id}` or `{number}` | `{current: VideoSummary}` + SSE `open` |
| POST `/api/next` | | `{current}` |
| POST `/api/done` `/api/skip` `/api/reopen` | `{id?}` (default current) | `{video, next}` |
| POST `/api/undo` | | `{undone: action, current}` |
| POST `/api/note` | `{id?, text}` | `{video}` |
| POST `/api/take` | `{id?}` | `{video}` (takes+1) |
| POST `/api/priority` | `{ids:[...], ignoreUnknown?: bool}` | `{queue}` (+ `ignored:[...]` when `ignoreUnknown`); 400 with `{unknown:[...]}` if any id unknown and not ignoring |
| POST `/api/playing` | `{playing: bool}` | `{ok, playing}`; the UI reports play/pause so the daemon defers watcher-triggered rescans while scrolling (section 12) |
| POST `/api/rescan` | | `{videos, duplicates, missing, added}` |
| GET/PUT `/api/settings` | settings object | settings |
| POST `/api/quit` | | `{ok:true}` then exit |
| GET `/api/events` | | SSE: `state` (full Status) after every mutation, `open` `{id}` |
| GET `/` `/app.js` `/style.css` | | static from `ui/` |

`VideoSummary = {id, title, file, status, takes, notes, position, missing}`; `position` = 1-based queue index or null.
Errors: `{error: "unknown_id", detail}` with 404; `{error:"bad_request"}` 400. Every mutation re-saves and broadcasts `state`.

## 6. MCP tools (shim; names and schemas are locked)

All tools return `content:[{type:"text", text: JSON}]`; on daemon error return `isError:true` with the daemon's `{error, detail}`. Shim never holds state. Input schemas (JSON Schema, via zod):

### 6.1 `get_status` — input `{}`
```json
{ "current": VideoSummary|null, "queueLength": 7, "done": 3, "skipped": 1,
  "missing": ["L2"], "duplicates": [{"id":"L1","files":["a.md","b.md"]}],
  "scriptDirs": ["…"], "uiClients": 1, "lastScan": "ISO",
  "watching": true, "lastRescanAt": "ISO|null", "lastExternalStateReloadAt": "ISO|null" }
```
### 6.2 `list_queue` — input `{ "include": "queue"|"done"|"skipped"|"all" }` (default `queue`)
Output `{ "videos": [VideoSummary], "current": "SER-01" }`; `position` is set for queued items.
### 6.3 `open_video` — input `{ "id": "SER-01" }` or `{ "number": 3 }` (exactly one). Sets `current`, pushes SSE `open`; if `uiClients==0` the daemon runs `open http://127.0.0.1:8765`. Output `{ "current": VideoSummary }`.
### 6.4 `next_video` — input `{}`. Sets `current` to the first queued video after the current one (wraps to first). Output `{ "current": VideoSummary|null }`.
### 6.5 `mark_done` — input `{ "id"?: string, "note"?: string }`. Default current. Status→done, `doneAt`, optional note appended, `current`→next queued. Output `{ "video": VideoSummary, "next": VideoSummary|null }`.
### 6.6 `mark_skipped` — same input/output as mark_done; status→skipped.
### 6.7 `reopen` — input `{ "id": string }`. done/skipped→queued (keeps takes/notes). Output `{ "video" }`.
### 6.8 `undo` — input `{}`. Output `{ "undone": {action,id,ts}|null, "current" }`.
### 6.9 `add_note` — input `{ "id"?: string, "text": string }` (1..2000 chars). Output `{ "video" }`.
### 6.10 `set_priority` — input `{ "ids": [string] }` (1..200). New `order` = ids, then previous order minus ids. Unknown ids → `isError`, no change. Output `{ "queue": [VideoSummary] }`.
### 6.11 `import_priority` — input `{ "text": string, "format": "csv"|"json" }`. csv: first column is id, header row skipped if first cell is not an id (`/^[A-Z]+-?\d+$/`); json: `["id", …]` or `[{"id":…}]`. Calls set_priority. Output as set_priority plus `{ "ignored": [unknown ids] }` (unknown ids are dropped here, not an error, because exports contain unscripted videos).
### 6.12 `rescan_scripts` — input `{}`. Output `{ "videos": n, "added": [ids], "missing": [ids], "duplicates": [...] }`.

## 7. UI behaviour

Two screens in one page (`ui/index.html`), dark theme, Spanish labels.

**Lista**: tabs `Cola` / `Hechos` / `Saltados`. Queue rows: position, id, title, takes badge; first row highlighted as "Siguiente". Click → stage. Rows in Hechos/Saltados show a `Reabrir` button.

**Escenario** (stage): title bar (position/id/title, takes, notes count), scroller with `say` paragraphs big and `cue` paragraphs small/dim, a horizontal reading-line (`guideY` fraction of viewport, dashed) and a bottom bar with the live state. Flow:
1. Open → scroller at top, paused.
2. Play → if at top and `countdown>0`: overlay 3-2-1 (1 s each), then scroll at `speed` px/s. Play from mid-script: no countdown.
3. End of text → stops, shows "Fin — Enter: listo · N: saltar".
4. `listo` → `POST /api/done` → overlay "Grabado ✓ CMP-02 — siguiente: SER-01 (3/7)" for 3 s, then opens next automatically, paused at top. Queue empty → overlay "Cola vacía" and list.
5. Undo → overlay "Deshecho" and reopen that video.
Settings (`fontSize, speed, mirror, guideY, countdown`) load from `/api/settings` and save (debounced 500 ms) on change. SSE `open` switches the page to that video even if the list is showing; SSE `state` re-renders the list.

### 7.1 Keyboard (foot pedals send PageUp/PageDown/arrows; all bindings single-key, no modifiers except Shift for guide)

| Key | Action | While scrolling |
|---|---|---|
| Space, PageDown | play / pause | yes |
| ↑ / ↓ | speed +5 / −5 (5..300) | yes |
| + / − | font +4 / −4 (24..160) | yes |
| Shift+↑ / Shift+↓ | reading line up/down 2 % (0.1..0.9) | yes |
| Home, PageUp | back to top (pause) | yes |
| M | mirror | yes |
| Enter | listo (mark done → next) | no (ignored) |
| N | saltar (skip → next) | no |
| U | deshacer | no |
| T | otra toma (takes+1, top) | no |
| → / ← | next / previous in queue (no state change) | no |
| Esc | lista | pauses first |
| 1–9 | open queue position | no |

### 7.2 Voice (Web Speech, `lang=es-ES`, continuous; scripts are in English so Spanish commands do not collide with read text). `ui/commands.js` exports `parseCommand(transcript, {playing}) -> {cmd, arg} | null` (pure, tested in node).

| Transcript (normalized, accents stripped) | cmd | While scrolling |
|---|---|---|
| `para`, `pausa`, `alto`, `stop` | pause | yes |
| `mas rapido`, `acelera` / `mas lento`, `frena` | speed ±10 | yes |
| `empieza`, `dale`, `sigue`, `continua`, `play` | play | no |
| `listo`, `grabado`, `hecho` | done | no |
| `otra toma`, `repite` | take | no |
| `salta`, `siguiente` | skip | no |
| `deshacer`, `deshaz` | undo | no |
| `arriba`, `principio`, `reinicia` | top | no |
| `mas grande`, `agranda` / `mas pequeno`, `reduce` | font ±8 | no |
| `espejo` | mirror | no |
| `lista`, `menu`, `volver` | list | no |
| `video N`, `numero N`, N as word or digit (1..24) | open position | no |
| `<id>` compact (`cmp 02`→`CMP-02`) | open id | no |
Unknown or unsafe-while-scrolling → `null`, shown dimmed in the bar. Recognizer restarts on `onend`. Mic button state persisted in `localStorage` (per-browser convenience only).

## 8. Launch / install

- Dev/CLI: `npm install`, `npm start` (daemon foreground), `npm test`. `node bin/teleprompter.js check` prints the parsed list.
- Double-click: `Teleprompter.command` (repo root, `chmod +x`, `#!/bin/zsh`, `cd "$(dirname "$0")" && exec node bin/teleprompter.js start --open`). `start` = ensureDaemon + `open http://127.0.0.1:8765`.
- Claude Desktop (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "teleprompter": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/Users/vestival/Documents/Claude_Projects/teleprompter/bin/mcp.js"],
      "env": { "TELEPROMPTER_HOME": "/Users/vestival/.teleprompter" }
    }
  }
}
```
- Login autostart: `node bin/teleprompter.js autostart on|off|status` manages a LaunchAgent (`es.vestival.teleprompter`, `RunAtLoad`, no `KeepAlive`) that runs `src/server.js` in the foreground.
- Desktop Extension: `npm run pack` builds `dist/teleprompter.mcpb` from `extension/manifest.json` (manifest 0.3, `node` server, entry `bin/mcp.js`, tools list kept in sync with `bin/mcp.js` by `test/manifest.test.js`); double-click installs it. No `user_config`: script folders stay in `config.json` so every launcher agrees on one source.

Absolute node path (Claude Desktop has no shell PATH). `npm run mcp-config` prints this snippet with the real paths; the user pastes it. Shim logs to stderr only (stdout is the MCP channel).

## 9. Error handling

- Daemon down when shim called → ensureDaemon; still down after 5 s → `isError` "daemon not reachable on :8765, run Teleprompter.command". Daemon spawn stderr/stdout → `daemon.log`.
- Port busy by a foreign process → health fails but bind fails → daemon exits 2 with message.
- Script dir missing → scan returns 0 files, `get_status.scriptDirs` shows it, warning in log; state untouched.
- Corrupt state → see 4.2. Unknown ids → 404/isError, no partial writes. Browser without SpeechRecognition → mic button disabled with message (keyboard still works).
- UI fetch failure → red bar "sin conexión" and retry SSE every 2 s.

## 10. Test strategy (`npm test` = `node --test test/`)

- **Golden parser tests**: fixtures = copies of the 5 real files (`sra-video-scripts-block1-v2-20260929.md`, `…block2-v1-20260920.md`, `sra-videos-from-blog-v3-20260929.md`, `sra-demo-video-script-v3-20260929.md`, `sra-video-ideas-v2-20260817.md`) under `test/fixtures/scripts/`; `scan()` output must deep-equal `test/fixtures/golden/videos.json` (24 videos, duplicates `[]` because the ideas file's L1/L2 have no say blocks). `node bin/teleprompter.js golden` regenerates; a diff in review is the signal a parser change altered output. Plus a synthetic fixture with a real duplicate (same id with say blocks in two files) and a say-less entry.
- **Store/actions unit tests**: reconcile keeps done state when a file is renamed/rewritten; missing/reappear; undo stack; set_priority unknown ids; atomic save (tmp then rename) using a temp `TELEPROMPTER_HOME`.
- **API tests**: start daemon on port 0 with temp home + fixtures dir, hit routes with `fetch`, read one SSE event.
- **MCP tests**: `@modelcontextprotocol/sdk` `Client` + `StdioClientTransport` spawning `bin/mcp.js` with `TELEPROMPTER_PORT` pointed at the test daemon; `listTools` names match section 6; `callTool('mark_done')` changes the queue.
- **UI logic**: `ui/commands.js` tested in node (ESM, no DOM). No browser automation; T11/T12 acceptance includes a manual checklist.

## 12. Editing from Claude Cowork (added 2026-10-13)

Victor changes priorities, status and scripts from Claude Cowork, not only from Claude Desktop chat, so nothing may require a human at the prompter UI. Cowork cannot be assumed to reach `127.0.0.1:8765` (it may run in a sandbox), so two channels, both first-class:

1. **MCP (state: priority, done/skipped, notes, takes, open video).** Package the shim as a Desktop Extension (`.mcpb`, T18) so Claude Desktop and Cowork install it with one click and no `claude_desktop_config.json` editing; the config snippet of section 8 stays as fallback. The shim runs on the host, so it always reaches the daemon.
2. **Files (script text).** Scripts are plain markdown in `scriptDirs` (today `Claude2/projects/SRA/content/video`), a folder Cowork already works in. The daemon watches `scriptDirs` and `state.json` (T17): a script saved by Cowork appears in the prompter within ~1 s (SSE `rescan` event, UI refreshes the open video only if its text changed and the prompter is paused), and a hand-edited valid `state.json` is picked up. Invalid JSON or `version != 1` is ignored, logged, and the in-memory state kept; the next save overwrites it.

Rules:
- Writes from any channel go through the same store/actions code path; there is no second writer.
- Watcher reloads are debounced (300 ms) and must ignore the daemon's own `state.json` rename (compare mtime/size to the last write).
- Never rescan or change `current` while the prompter is playing; queue the rescan and apply on pause.
- `get_status` reports `{ watching: bool, lastRescanAt, lastExternalStateReloadAt }` so Cowork can confirm its edit landed.

## 13. Remote deployment on nuc02 (added 2026-10-14)

The daemon runs on nuc02 (k3s) at https://teleprompter.vestival.es; the Mac only runs the thin MCP shim and a browser.

- **Cluster:** namespace `teleprompter`, Deployment (1 replica, `Recreate`, pinned to nuc02), 256 Mi `local-path` PVC mounted at `/data` (`state.json`, `config.json`, `scripts/`), Service `teleprompter-svc`:80 -> 8765, image `nuc02:30500/teleprompter:<git sha>` built by `scripts/deploy-nuc02.sh` (buildkit on nuc02). Manifests: `deploy/k8s/teleprompter.yaml`. Container env: `TELEPROMPTER_HOME=/data`, `TELEPROMPTER_SCRIPT_DIRS=/data/scripts`, `TELEPROMPTER_HOST=0.0.0.0`.
- **Edge:** Cloudflare Tunnel host `teleprompter.vestival.es` (added to `finance tracker/helm/cloudflared/values.yaml`; always `helm upgrade ... -f values.yaml --force-conflicts`, the chart keeps no defaults and the live ConfigMap had drifted: `yt` was only patched in by hand) and DNS by `cloudflared tunnel route dns nuc02-tunnel teleprompter.vestival.es`. Traefik Ingress with the `authentik-forwardauth` middleware.
- **Auth:** Authentik proxy provider `teleprompter.vestival.es forward-auth` (forward_single, intercept header auth) + application `teleprompter`, attached to the embedded outpost. Providers created from the ORM need `set_oauth_defaults()` (grant types), otherwise Basic auth fails with "Invalid grant_type for provider". Browsers log in through Authentik. The MCP shim uses HTTP Basic with the service account `svc-teleprompter-mcp` and its app-password token `teleprompter-mcp-app-password` (non-expiring); rotate by deleting that Token in Authentik and creating a new one.
- **Shim remote mode:** `~/.teleprompter/config.json` `{ "remote": { "url", "user", "token" } }` (mode 600; or env `TELEPROMPTER_URL/USER/TOKEN`). In remote mode the shim never starts a local daemon, sends `Authorization: Basic`, maps a redirect to `auth_required` and network errors to `remote_unreachable`, and opens the local browser after `open_video`/`next_video` when no prompter page is connected. CLI: `teleprompter remote set <url> <user>` (token from `$TELEPROMPTER_TOKEN`), `remote unset|status`.
- **Script library:** scripts are server-side data, edited through `PUT/GET/DELETE /api/scripts/:file` and the tools `list_scripts`, `get_script`, `write_script`, `archive_script` (soft delete into `_archive/`). Cowork creates and edits videos with these; there is no Mac-to-server sync. Extra tools: `add_take`, `get_settings`, `update_settings`, and `upload_scripts` (shim-side: reads `.md` files from a path inside the Mac's home folder and PUTs them, verified by sha256) — 20 tools in total. `write_script`/`list_scripts` return `bytes`, `sha256` and per-video `idSource` (a `## ID.` heading line, or the fixed id `CMP-01` that the demo parser gives any file named `*demo-video-script*`). `set_priority`/`import_priority` accept `dry_run`. Recording UI additions (2026-10-14): scroll position kept per video (localStorage), ⏮/⏭ and ←/→, queue sidebar (Q), search (/), clock + ahead/behind against `**m:ss**` cues, duration estimate.
- **Limits:** anything inside the cluster can reach the Service without Authentik (no NetworkPolicy); the volume is not backed up beyond the node disk.

## 11. Locked decisions (do not reopen)

1. Node 22+ ESM plain JS, deps only `@modelcontextprotocol/sdk` + `zod`, tests `node --test`.
2. One daemon on 127.0.0.1:8765 + thin stdio shim; shim auto-starts daemon; daemon outlives Claude Desktop.
3. Video key = script ID as written; duplicates resolved by greatest file name; say-less entries dropped.
4. State in `~/.teleprompter/state.json`, version 1 schema of 4.2, atomic rename writes, reconcile never deletes.
5. Priority = explicit `order` list; unranked follow in scan order.
6. MCP tool names/schemas of section 6. HTTP routes of section 5.
7. Keyboard and voice tables of 7.1/7.2. While scrolling the keyboard accepts pause/speed/font/guide/top/mirror; voice accepts only pause and speed.
8. UI is one static HTML page, no framework, Spanish labels, dark theme.
9. No GitHub Actions; tests run locally.
10. `prototype/` stays until the UI milestone closes, then is deleted (T16).
11. Editing channels for Cowork: MCP via a `.mcpb` Desktop Extension, plus file watchers on `scriptDirs` and `state.json` (section 12). No other writer, no network exposure beyond 127.0.0.1.
12. Deployment on nuc02 behind Authentik (section 13) supersedes the 127.0.0.1-only part of decision 11: remote exposure is allowed only through the Authentik-protected ingress; the local daemon still binds 127.0.0.1.
13. Categories are derived from the script file name prefix by `src/categories.js` (`sra-`/`rancher-`/`suse-` -> SUSE, `aius-` -> AIUS, else Other); never stored in the script files or in state. `VideoSummary` and the per-video entries of `list_scripts`/`write_script` carry `category`; `get_status` adds `categories` and `queueByCategory`.
