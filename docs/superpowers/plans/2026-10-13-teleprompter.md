# Teleprompter — implementation plan (2026-10-13)

Spec: `docs/superpowers/specs/2026-10-13-teleprompter-design.md` (sections cited as §N). One task = one GitHub issue = one Sonnet session. All commands run from repo root.

## Milestones

- **M0** Scaffold + test runner (T1)
- **M1** Parser with golden tests (T2, T3)
- **M2** State store + queue + actions (T4, T5)
- **M3** Daemon HTTP API (T6, T7)
- **M4** MCP shim (T8, T9, T10)
- **M5** Prompter UI (T11, T12, T13)
- **M6** Launch packaging (T14)
- **M7** Voice + polish (T15, T16)
- **M8** Claude Cowork editing (T17, T18)

---

### T1. Scaffold, test runner, fixtures
Milestone: M0
Depends on: none

Context: Repo has only `prototype/` and a README. Set up Node ESM project with zero build step (§3.1, §3.3). Fixtures are copies of the real scripts so later tasks are offline and deterministic.

Steps:
1. `package.json`: `"type":"module"`, `"engines":{"node":">=22"}`, scripts `test: node --test test/`, `start: node bin/teleprompter.js start`, `check: node bin/teleprompter.js check`, `golden: node bin/teleprompter.js golden`, `mcp-config: node bin/teleprompter.js mcp-config`. Deps: `@modelcontextprotocol/sdk`, `zod` (latest stable). `npm install` → commit `package-lock.json`.
2. Create dirs `bin/ src/ src/parser/ ui/ test/ test/fixtures/scripts/ test/fixtures/golden/`. Add `src/config.js` exporting `home()` (`TELEPROMPTER_HOME` or `~/.teleprompter`), `paths()` (`config, state, stateTmp, log`), `loadConfig()` (creates `config.json` with §3.4 defaults if missing, `port` overridable by `TELEPROMPTER_PORT`).
3. Copy the 5 fixture files listed in §10 from `/Users/vestival/Documents/Claude2/projects/SRA/content/video/` into `test/fixtures/scripts/` unchanged.
4. `bin/teleprompter.js`: CLI skeleton with subcommands `start|stop|status|check|golden|mcp-config`; unimplemented ones print "not implemented (T<n>)" and exit 1.
5. `test/config.test.js`: with `TELEPROMPTER_HOME` set to a temp dir, `loadConfig()` creates the file with the defaults and `port` honours `TELEPROMPTER_PORT`.
6. `.gitignore`: add `.teleprompter/`, keep existing lines.

Acceptance criteria:
- `npm test` passes (1+ test).
- `ls test/fixtures/scripts | wc -l` → 5.
- `node bin/teleprompter.js check` exits 1 with "not implemented (T3)".

Files touched: `package.json`, `package-lock.json`, `.gitignore`, `bin/teleprompter.js`, `src/config.js`, `test/config.test.js`, `test/fixtures/scripts/*.md`.

---

### T2. Parser: id-headings format + registry
Milestone: M1
Depends on: T1

Context: §4.1 parser contract and rules. Port the prototype's `parse_file` logic (`prototype/teleprompter.py`) to `src/parser/id-headings.js`, but as a pluggable parser.

Steps:
1. `src/parser/index.js`: `export const parsers = []`, `register(parser)`, `parseFile(path, text)` (first parser whose `matches` is true; else `[]`), `scan(dirs)` → `{videos, duplicates, files}` per §4.1 (sorted file names, skip `_archive` dirs, drop say-less videos, duplicate resolution: greatest file name wins, same-file duplicate: first wins; both reported).
2. `src/parser/id-headings.js`: `matches` → true for any `.md`; `parse` per §4.1 rules; each video carries `id,title,file,line,blocks`. Register it last.
3. `test/parser-id-headings.test.js`: parse `test/fixtures/scripts/sra-video-scripts-block1-v2-20260929.md` → 13 videos, first id `CMP-02`, line 27, first block `{t:"cue",text:"0:00"}`, second `{t:"say",text:"Someone at an AWS event…"}` (no surrounding quotes); block2 → 4 videos; ideas file → 0 videos (all say-less).
4. `test/parser-scan.test.js`: synthetic fixtures in `test/fixtures/dup/` (two files, same id `X-1` with say lines; one file with a say-less `X-2`) → `videos` has one `X-1` from the greater file name, `duplicates=[{id:"X-1",files:[both]}]`, no `X-2`.

Acceptance criteria:
- `npm test` passes.
- `node -e "import('./src/parser/index.js').then(async m=>console.log((await m.scan(['test/fixtures/scripts'])).videos.length))"` prints `23` (the demo file is handled in T3).

Files touched: `src/parser/index.js`, `src/parser/id-headings.js`, `test/parser-id-headings.test.js`, `test/parser-scan.test.js`, `test/fixtures/dup/*.md`.

---

### T3. Parser: demo-script format, golden file, `check`/`golden` CLI
Milestone: M1
Depends on: T2

Context: §4.1 `demo-script` rule; §10 golden test. The golden JSON is the contract every future parser change is reviewed against.

Steps:
1. `src/parser/demo-script.js`: `matches` when file name includes `demo-video-script`; `parse` returns one video `CMP-01` / `SRA long-form demo` from the `## Script` section, `###` headings → cue, `>` → say. Register before `id-headings`.
2. `bin/teleprompter.js check`: `scan(config.scriptDirs)` and print `n  id  title  sayCount  file` lines plus duplicates. `golden`: scan `test/fixtures/scripts`, write `test/fixtures/golden/videos.json` (2-space JSON, `file` as basename only).
3. Generate the golden file; eyeball: 24 videos, CMP-01 present with ≥8 cues.
4. `test/parser-golden.test.js`: `scan(['test/fixtures/scripts'])` deep-equals the golden file; `duplicates` is `[]`.

Acceptance criteria:
- `npm test` passes.
- `node bin/teleprompter.js check` (real config) lists 24 videos and `duplicates: 0`.
- `npm run golden && git diff --quiet test/fixtures/golden` → no diff.

Files touched: `src/parser/demo-script.js`, `src/parser/index.js`, `bin/teleprompter.js`, `test/fixtures/golden/videos.json`, `test/parser-golden.test.js`.

---

### T4. State store: load/save/reconcile/queue
Milestone: M2
Depends on: T3

Context: §4.2 schema and reconcile rules. Pure module, no HTTP.

Steps:
1. `src/store.js` exporting `createStore({paths})` with: `load()` (missing → empty v1; corrupt → rename to `state.json.broken-<ts>`, empty, `warnings` array), `save()` (tmp + rename), `reconcile(scanResult)` (add new ids queued with `firstSeen/lastSeen`, update `lastSeen`, compute `missing` = ids in state not in scan, keep `scan.videos` by id in memory for blocks/titles), `queue()` (§4.2 ordering), `current()` (explicit or first queued), `summary(id)` → `VideoSummary` (§5), `status()` → §6.1 object.
2. `test/store.test.js` with temp home: (a) reconcile twice with a renamed file keeps `done`; (b) id removed → `missing` contains it, entry kept; reappears → missing empty; (c) corrupt JSON → `.broken-` file created and store empty; (d) save then read file → tmp absent, JSON valid; (e) queue order: `order=["B"]`, scan A,B,C → `[B,A,C]`.

Acceptance criteria:
- `npm test` passes, store tests ≥5.
- `node -e` smoke: create store on temp home, reconcile fixture scan, `queue().length === 24`.

Files touched: `src/store.js`, `test/store.test.js`.

---

### T5. State actions + undo
Milestone: M2
Depends on: T4

Context: §4.2 `undo` and §6.5–6.10 semantics, implemented once in `src/actions.js` and used by both HTTP and MCP.

Steps:
1. `src/actions.js`: `open(store,{id|number})`, `next(store)`, `markDone(store,{id?,note?})`, `markSkipped(...)`, `reopen(store,{id})`, `addNote(store,{id?,text})`, `addTake(store,{id?})`, `setPriority(store,{ids})`, `undo(store)`. Each validates (unknown id → throw `{code:"unknown_id"}`; empty text → `bad_request`), mutates, pushes undo entry (cap 20), `save()`, returns the §6 output object.
2. `test/actions.test.js`: mark_done moves current to next and sets doneAt; skipped leaves queue; reopen returns to queue keeping takes; set_priority with unknown id throws and changes nothing; undo of mark_done restores status and current; undo of set_priority restores order; undo stack caps at 20; notes trimmed/limited to 2000.

Acceptance criteria:
- `npm test` passes, actions tests ≥8.

Files touched: `src/actions.js`, `test/actions.test.js`.

---

### T6. Daemon: HTTP API + SSE + static
Milestone: M3
Depends on: T5

Context: §5 routes exactly. `node:http` only. UI files may not exist yet: serve `ui/` if present, else 404.

Steps:
1. `src/api.js`: `handle(req, body, ctx) -> {status, json}` pure dispatcher over routes in §5 (except `/api/events`, `/api/quit`, static). Maps action errors to 404/400 JSON.
2. `src/server.js`: `startServer({port, home, scriptDirs, open})` → loads config/store, initial scan+reconcile, serves routes, SSE at `/api/events` (keeps client set, `uiClients` count, heartbeat comment every 15 s), broadcast `state` after each mutation, `open` event on open/next, `/api/quit`, static `ui/`. Binds `127.0.0.1`. Exports `startServer` and runs when executed directly. `EADDRINUSE` → exit 2 with message.
3. `test/api.test.js`: start on port 0 with temp home and `scriptDirs=[fixtures]`; `GET /api/queue` → 24; `POST /api/done` → next current; `POST /api/priority` with unknown → 400 `{unknown:[…]}`; `GET /api/events` receives one `state` event after a mutation; `GET /api/health.uiClients` counts it.

Acceptance criteria:
- `npm test` passes.
- `TELEPROMPTER_HOME=/tmp/tp-smoke node src/server.js & sleep 1; curl -s 127.0.0.1:8765/api/health; curl -s -XPOST 127.0.0.1:8765/api/quit` → `{"ok":true,…}` twice.

Files touched: `src/api.js`, `src/server.js`, `test/api.test.js`.

---

### T7. ensure-daemon + CLI start/stop/status
Milestone: M3
Depends on: T6

Context: §3.2 shim and launcher both need "make sure the daemon is up". Implement once.

Steps:
1. `src/ensure-daemon.js`: `isUp(port)` (GET health, 500 ms timeout), `ensureDaemon({port, home})` → if up return `{started:false}`; else `spawn(process.execPath, [server.js], {detached:true, stdio:['ignore', log, log], env})`, `unref()`, poll health every 200 ms up to 5 s; throw if still down. `log` = `daemon.log` fd appended.
2. `bin/teleprompter.js`: `start [--open]` (ensureDaemon; `--open` runs `open http://127.0.0.1:<port>`), `stop` (POST quit or "not running"), `status` (health + `GET /api/status` summary, exit 1 if down).
3. `test/ensure-daemon.test.js`: temp home + `TELEPROMPTER_PORT` free port → `ensureDaemon` starts it (`started:true`), second call `started:false`, then `POST /api/quit`.

Acceptance criteria:
- `npm test` passes.
- `node bin/teleprompter.js start && node bin/teleprompter.js status && node bin/teleprompter.js stop` exits 0 on each.

Files touched: `src/ensure-daemon.js`, `bin/teleprompter.js`, `test/ensure-daemon.test.js`.

---

### T8. MCP shim: read tools
Milestone: M4
Depends on: T7

Context: §3.2, §6.1–6.4, §6.12. Shim = `McpServer` + `StdioServerTransport`; each tool = one `fetch` to the daemon; `ensureDaemon()` before the first call (lazy, so Claude Desktop startup is instant). stderr only for logs.

Steps:
1. `bin/mcp.js`: build server named `teleprompter`, version from package.json. `call(method, path, body)` helper: ensureDaemon once, fetch, map non-2xx to `{isError:true, content:[{type:"text", text: JSON}]}`. Register `get_status`, `list_queue`, `open_video` (exactly one of id/number, zod `refine`), `next_video`, `rescan_scripts` with the schemas of §6.
2. `test/mcp.test.js`: start a test daemon (port 0, fixtures), spawn `bin/mcp.js` via `StdioClientTransport` with `TELEPROMPTER_PORT`/`TELEPROMPTER_HOME` env; `listTools` includes the 5 names; `callTool get_status` → `queueLength 24`; `open_video {number:2}` → current id matches queue[1]; `open_video {}` → isError.

Acceptance criteria:
- `npm test` passes.
- `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`-style check not required; the sdk test is the gate.

Files touched: `bin/mcp.js`, `test/mcp.test.js`.

---

### T9. MCP shim: write tools
Milestone: M4
Depends on: T8

Context: §6.5–6.10.

Steps:
1. Add `mark_done`, `mark_skipped`, `reopen`, `undo`, `add_note`, `set_priority` to `bin/mcp.js` with the §6 schemas and descriptions that tell Claude what each does (one line each, mention default = current video).
2. Extend `test/mcp.test.js`: `set_priority` reorders (`list_queue` first id changes); unknown id → isError and order unchanged; `mark_done` → `next` returned and `list_queue include:"done"` has it; `undo` → back in queue; `add_note` → `notes.length 1`.

Acceptance criteria:
- `npm test` passes; `listTools` returns 11 names.

Files touched: `bin/mcp.js`, `test/mcp.test.js`.

---

### T10. MCP shim: import_priority (CSV/JSON)
Milestone: M4
Depends on: T9

Context: §6.11. Lets Claude paste a Sheet export. Unknown ids ignored (not error), reported.

Steps:
1. `src/import-priority.js`: `parseIds(text, format) -> string[]` (csv: split lines, first cell trimmed, strip quotes, skip header if not matching `/^[A-Z]+-?\d+$/`; json: array of strings or objects with `id`). Dedupe preserving order.
2. `POST /api/priority` accepts `{ids, ignoreUnknown:true}` → filters unknown into `ignored`. `import_priority` tool calls it with the parsed ids.
3. `test/import-priority.test.js`: csv with header + quotes; json objects; unknown ids ignored; mcp call reorders.

Acceptance criteria:
- `npm test` passes; `listTools` returns 12 names.

Files touched: `src/import-priority.js`, `src/api.js`, `src/actions.js`, `bin/mcp.js`, `test/import-priority.test.js`, `test/mcp.test.js`.

---

### T11. UI: list view (queue / done / skipped)
Milestone: M5
Depends on: T6

Context: §7 "Lista". Start from `prototype/index.html` styling. Static files under `ui/` served by the daemon. No framework.

Steps:
1. `ui/index.html`, `ui/style.css`, `ui/app.js` (ESM). `app.js`: `api(path, body)` fetch helper; `state` from `GET /api/status` + `GET /api/queue`; tabs Cola/Hechos/Saltados via `GET /api/queue` and `list` endpoints (`/api/queue?include=done|skipped` — add the query param to T6's route in this task); rows per §7; click → `POST /api/open` then show stage placeholder (`#stage` div with the title only; real prompter is T12). `Reabrir` button → `POST /api/reopen`.
2. SSE: `EventSource('/api/events')`; on `state` re-render list; on `open` switch to stage; on error show "sin conexión" bar and let EventSource auto-retry.
3. Keyboard: `Esc` list, `1–9` open position, `→/←` next/previous (§7.1 subset that does not need the stage).

Acceptance criteria:
- `npm test` passes (api test for `include` param added).
- Manual: `npm start`, open `http://127.0.0.1:8765`, see 24 rows, first marked "Siguiente"; `curl -XPOST 127.0.0.1:8765/api/open -d '{"number":3}' -H content-type:application/json` switches the browser to video 3 without reload.

Files touched: `ui/index.html`, `ui/style.css`, `ui/app.js`, `src/api.js`, `test/api.test.js`.

---

### T12. UI: prompter stage (scroll, countdown, reading line, mirror, persisted settings)
Milestone: M5
Depends on: T11

Context: §7 "Escenario" steps 1–3, §7.1 keys marked "yes" plus Esc/Home. Port scroll loop from the prototype (`requestAnimationFrame`, px/s).

Steps:
1. Stage DOM: title bar, `#scroller` with `say`/`cue` paragraphs from `GET /api/video/:id`, `#guide` line positioned at `guideY*100%`, bottom bar (speed, size, mirror, mic placeholder, heard text).
2. Settings: load `GET /api/settings` on boot; every change updates DOM immediately and `PUT /api/settings` debounced 500 ms.
3. Play: countdown overlay when `scrollTop===0 && countdown>0`; auto-stop at bottom with the "Fin" hint. Mirror = `transform: scaleX(-1)` on the scroller.
4. Keys: Space/PageDown, ↑↓, +−, Shift+↑↓, Home/PageUp, M, Esc (pause first).

Acceptance criteria:
- `npm test` passes (unchanged).
- Manual checklist in the issue comment: countdown shows 3-2-1; speed/size survive a reload; reading line moves with Shift+↑; mirror flips; PageDown toggles.

Files touched: `ui/index.html`, `ui/style.css`, `ui/app.js`.

---

### T13. UI: hands-free done flow (listo / saltar / deshacer / toma)
Milestone: M5
Depends on: T12

Context: §7 steps 4–5, §7.1 keys Enter/N/U/T. All keys ignored while scrolling (prevents a pedal mis-press mid-take from closing the video).

Steps:
1. `Enter` → `POST /api/done` → overlay "Grabado ✓ <id> — siguiente: <id> (pos/len)" 3 s → open `next` paused at top; empty queue → "Cola vacía" then list.
2. `N` → `/api/skip` same overlay pattern ("Saltado"). `U` → `/api/undo` → overlay "Deshecho" → open returned `current`. `T` → `/api/take`, scroll top, badge updates.
3. Title bar shows takes and notes (notes listed in a collapsible under the title, read-only).
4. Stage ignores Enter/N/U/T while `playing`.

Acceptance criteria:
- `npm test` passes.
- Manual: press Enter at end of video 1 → video 2 opens; `curl 127.0.0.1:8765/api/queue` shows 23; `U` restores 24.

Files touched: `ui/app.js`, `ui/style.css`, `ui/index.html`.

---

### T14. Launch packaging: Teleprompter.command, mcp-config, README install
Milestone: M6
Depends on: T7, T9

Context: §8. Make it double-clickable and Claude-Desktop-installable with copy-paste only.

Steps:
1. `Teleprompter.command` at repo root (`#!/bin/zsh`, `cd "$(dirname "$0")"`, `exec /usr/bin/env node bin/teleprompter.js start --open`), `chmod +x`, committed executable.
2. `bin/teleprompter.js mcp-config`: prints the §8 JSON with `process.execPath` and the absolute `bin/mcp.js` path.
3. `open_video`/`next_video` when `uiClients===0`: daemon runs `open http://127.0.0.1:<port>` (`child_process.execFile('open', [url])`, errors logged only).
4. README: install (`npm install`), launch (double-click or `npm start`), Claude Desktop setup (paste `npm run mcp-config` output, restart Claude Desktop), where state lives, how to change `scriptDirs`, troubleshooting (port busy, daemon.log).

Acceptance criteria:
- `npm run mcp-config` prints valid JSON (`npm run -s mcp-config | node -e "JSON.parse(require('fs').readFileSync(0,'utf8'))"`).
- `./Teleprompter.command` opens the browser on the list; second run says already running.
- `npm test` passes.

Files touched: `Teleprompter.command`, `bin/teleprompter.js`, `src/server.js`, `src/api.js`, `README.md`.

---

### T15. Voice commands (es-ES) with safe-while-scrolling gating
Milestone: M7
Depends on: T13

Context: §7.2 table. The parser is a pure module so it is unit-tested; the Web Speech wiring is a thin layer ported from the prototype.

Steps:
1. `ui/commands.js`: `normalize(s)`, `parseCommand(transcript, {playing, queueLength, ids})` → `{cmd, arg}|null` exactly per the §7.2 table; number words 1–24 (prototype `NUM` map); id match by compacting (`cmp 02` → `CMP-02`) against `ids`.
2. `test/commands.test.js` (imports `ui/commands.js` directly): one assertion per table row, plus: `listo` while playing → null; `para` while playing → pause; `video doce` → open 12; `cmp 02` → open CMP-02; unknown → null.
3. `ui/app.js`: mic button toggles `SpeechRecognition` (`es-ES`, continuous, restart on `onend`), dispatches `parseCommand` results to the same handlers as the keys, shows the heard text (dimmed when ignored). No SpeechRecognition → button disabled with message. Mic on/off remembered in `localStorage`.

Acceptance criteria:
- `npm test` passes, commands tests ≥18.
- Manual (Chrome): say "listo" while paused → next video; say "listo" while scrolling → ignored, shown dimmed.

Files touched: `ui/commands.js`, `ui/app.js`, `ui/index.html`, `test/commands.test.js`.

---

### T16. Polish: delete prototype, docs sync, final checks
Milestone: M7
Depends on: T14, T15

Context: Locked decision 10. Make docs match what was built.

Steps:
1. `git rm -r prototype/`; README no longer mentions it.
2. Re-read spec §5–§8 against the code; fix any drift in the **docs** (behaviour wins only if a task deliberately changed it and said so in its issue; otherwise fix the code).
3. `node bin/teleprompter.js check` against the real script dir; confirm 24 videos, 0 duplicates; note the count in the README.
4. Run the full manual checklist from T12/T13/T15 once more and paste results in the issue.

Acceptance criteria:
- `npm test` passes; `test -d prototype` fails.
- `git grep -n prototype -- README.md docs` returns only the spec's locked decision 10 line.

Files touched: `prototype/` (deleted), `README.md`, `docs/superpowers/specs/2026-10-13-teleprompter-design.md` (only if drift found).

---

### T17. File watchers: live rescan of scripts and external state edits
Milestone: M8
Depends on: T6

Context: §12 channel 2. Cowork edits script `.md` files and possibly `state.json` while the daemon runs; the daemon must pick both up without restart.

Steps:
1. `src/watch.js`: `watch({dirs, stateFile, onScripts, onState, debounceMs=300})` using `node:fs` `watch` (recursive on macOS, skip `_archive`); returns `{close()}`. Debounce per kind. For `stateFile`, ignore events whose mtime+size equal the last value reported by `store.lastWrite()` (add that getter in `store.js`).
2. `server.js`: on scripts change → `rescan()` (same code as `POST /api/rescan`), emit SSE `rescan`; if a prompter client reports `playing=true` (add `POST /api/playing {playing}` called by the UI on play/pause), defer until pause. On state change → parse, require `version===1`, replace in-memory state, emit SSE `state`; invalid → log warning, keep state.
3. `GET /api/status` and MCP `get_status` add `watching`, `lastRescanAt`, `lastExternalStateReloadAt` (ISO or null).
4. Tests with a temp home and temp scripts dir: append a new video to a script → within 2 s `/api/queue` contains it and done status of others is intact; rewrite `state.json` with a changed `order` → reflected; write garbage → ignored and server still serves; the daemon's own save does not trigger a reload (counter stays 0).

Acceptance criteria:
- `npm test` passes.
- Manual: with daemon running, `echo` a new `## ZZ-1. Test` + `> "hi"` block into a fixture copy of the scripts dir → `node bin/teleprompter.js status` shows it counted without restart.

Files touched: `src/watch.js`, `src/server.js`, `src/store.js`, `src/api.js`, `bin/mcp.js` (get_status passthrough), `ui/app.js` (playing report, rescan/state events), `test/watch.test.js`.

---

### T18. Desktop Extension package (.mcpb) for Claude Desktop and Cowork
Milestone: M8
Depends on: T9, T14

Context: §12 channel 1. One-click install replaces hand-editing `claude_desktop_config.json`, and makes the tools available where Cowork runs.

Steps:
1. Check the current `.mcpb` manifest spec at install time (`npx @anthropic-ai/mcpb --help` or the published manifest docs); do not guess field names.
2. `extension/manifest.json`: name `teleprompter`, server type `node`, entry `bin/mcp.js`, user config for `scriptDirs` and `home` (defaults from config.js), tools list = section 6 names.
3. `npm run pack` script that builds `dist/teleprompter.mcpb` (bundle `bin`, `src`, `ui`, `node_modules` prod deps, `package.json`); `dist/` in `.gitignore`.
4. README section "Install in Claude Desktop / Cowork": double-click the `.mcpb`, approve, restart; fallback = config snippet. Document that Cowork can edit script files in `scriptDirs` and that the prompter picks them up (T17).
5. Verify by installing it in Claude Desktop on this Mac and calling `get_status` and `list_queue` from a chat; if Cowork is available, repeat from a Cowork task and record the result in the issue (works / does not reach the tools, and exactly what the error is). If Cowork cannot reach the tools, comment on the issue and stop; the user decides the next channel.

Acceptance criteria:
- `npm run pack` produces `dist/teleprompter.mcpb`; `unzip -l dist/teleprompter.mcpb` lists `manifest.json` and `bin/mcp.js`.
- Manual: tools visible in Claude Desktop after install; result for Cowork recorded in the issue.
- `npm test` passes.

Files touched: `extension/manifest.json`, `package.json`, `.gitignore`, `README.md`.
