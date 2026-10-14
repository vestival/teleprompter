# teleprompter

Local Mac teleprompter for recording videos one by one. It reads your video scripts (markdown), serves them as a queue ordered by priority, and **Claude Desktop (and Cowork) drive it over MCP**: set priorities, mark videos recorded, add notes, open a video.

Design: [docs/superpowers/specs/2026-10-13-teleprompter-design.md](docs/superpowers/specs/2026-10-13-teleprompter-design.md). Plan and tasks: `docs/superpowers/plans/`.

## Install

Needs Node 22+.

```bash
npm install
```

## Launch

Double-click `Teleprompter.command` (or run `npm start`). It starts the daemon in the background if it is not running and opens http://127.0.0.1:8765. A second launch says "already running". The daemon keeps running after you close the browser tab.

```bash
node bin/teleprompter.js status   # running? queue / done / skipped counts
node bin/teleprompter.js stop     # stop the daemon
node bin/teleprompter.js check    # parse the real scripts and list the videos
```

## Deployed on nuc02 (current setup)

The prompter runs at **https://teleprompter.vestival.es** (Authentik login in the browser). Claude Desktop and Cowork reach it through the MCP shim, which talks to that URL with a service-account token stored in `~/.teleprompter/config.json`.

```bash
node bin/teleprompter.js remote status                              # is the server reachable and are the credentials accepted
TELEPROMPTER_TOKEN=... node bin/teleprompter.js remote set https://teleprompter.vestival.es svc-teleprompter-mcp
node bin/teleprompter.js remote unset                               # back to the local daemon
./scripts/deploy-nuc02.sh                                           # build, push and roll out a new version
```

Scripts live on the server. Claude (Cowork) creates and edits them with `write_script`, `get_script`, `list_scripts`, `archive_script`; there is no folder to sync. Details, rotation of the token and the infra pieces (tunnel, DNS, Authentik) are in spec section 13. The sections below describe the local mode, still available when `remote` is not set.

## Start at login

```bash
node bin/teleprompter.js autostart on     # LaunchAgent: the daemon starts at every login
node bin/teleprompter.js autostart status
node bin/teleprompter.js autostart off
```

`on` writes `~/Library/LaunchAgents/es.vestival.teleprompter.plist` and loads it (it restarts the daemon once so launchd owns it). There is no auto-restart on purpose: `stop` stays stopped, and the MCP shim starts the daemon again the next time Claude uses a tool. Without autostart the daemon is still started on demand by Claude or by `Teleprompter.command`. If you move the repo folder or change Node, run `autostart on` again.

## Install in Claude Desktop / Cowork (one click)

```bash
npm run pack          # builds dist/teleprompter.mcpb (needs network once: npm ci + the mcpb packer)
open dist/teleprompter.mcpb
```

Claude Desktop shows an install dialog; approve it and restart Claude Desktop. The extension needs Claude's bundled Node to be 22 or newer (declared in the manifest). The extension runs on this Mac, so it reaches the prompter even from Cowork; script files are edited in the folder set in `config.json`.

Caveats: the daemon started by the extension runs the code of the installed extension and keeps running when Claude closes. After updating the extension run `node bin/teleprompter.js stop` so the new version starts on the next use. The extension has no settings of its own: script folders live in `~/.teleprompter/config.json`.

## Use it from Claude Desktop (manual config, alternative)

1. Print the config block with the real paths:
   ```bash
   npm run -s mcp-config
   ```
2. Paste it into `~/Library/Application Support/Claude/claude_desktop_config.json` (merge into `mcpServers` if you already have some) and restart Claude Desktop.
3. Ask Claude things like "show the teleprompter queue", "put SER-01 and CMP-03 first", "mark this one as recorded", "open video 3".

The MCP process is a thin shim; it starts the daemon on first use, so you do not need the prompter open first.

Tools (20, see the list in the manifest). `set_priority` and `import_priority` take `dry_run: true` to preview the resulting order; `write_script` returns bytes, sha256 and where each id came from; `upload_scripts` uploads a `.md` file or folder from this Mac byte for byte (path inside the home folder) and verifies each by sha256. Unranked videos keep their previous relative order after the ranked ones, which for a fresh library is file-name order then position in the file.

Tools: `get_status`, `list_queue`, `open_video`, `next_video`, `rescan_scripts`, `mark_done`, `mark_skipped`, `reopen`, `undo`, `add_note`, `set_priority`, `import_priority` (paste a CSV/JSON list of ids, e.g. a Sheet export; ids without a script are ignored and reported).

## Where things live

| What | Where |
|---|---|
| Config | `~/.teleprompter/config.json` (`scriptDirs`, `port`) |
| State (queue order, done/skipped, takes, notes, settings) | `~/.teleprompter/state.json` |
| Daemon log | `~/.teleprompter/daemon.log` |

Override the folder with `TELEPROMPTER_HOME` and the port with `TELEPROMPTER_PORT`.

**Change the script folders:** edit `scriptDirs` in `config.json` (a list of absolute paths; `_archive` subfolders are skipped), then restart the daemon.

**Live editing (Claude Cowork, any editor).** The daemon watches the script folders and `state.json`: save a script and it appears in the prompter within about a second; a hand-edited valid `state.json` is picked up too (invalid JSON is ignored and the next save overwrites it). While the prompter is scrolling, changes wait until you pause. `get_status` reports `watching`, `lastRescanAt` and `lastExternalStateReloadAt` so you can confirm an edit landed.

**Script format.** A video starts at a heading `## ID. Title` or `### ID. Title` (e.g. `CMP-02`, `L1`). Spoken text is the `> "..."` quote lines; `**0:00**` lines and sub-headings show as small cues. Entries without spoken lines are ignored. The same ID in two files: the file with the greater name wins. The long demo file is handled as `CMP-01`. With the current script folder the parser finds 24 videos and 0 duplicates.

## Categories

Each video has a category derived from its script's **file name prefix** (no field in the files): `sra-`, `rancher-`, `suse-` are SUSE; `aius-` is AIUS; anything else is Other. The mapping lives in one place, `src/categories.js`: a new prefix is one line in `PREFIXES`. The category is returned per video by `list_scripts`, `list_queue`, `write_script`, `get_status` (`current.category`, plus `categories` and `queueByCategory`), and shown as a small tag in the queue and the sidebar, with an All / SUSE / AIUS / Other filter in both (one shared selection, remembered in the browser).

## Keys (prompter)

| Key | Action |
|---|---|
| Space / PageDown | play / pause (3-2-1 countdown from the top) |
| ↑ / ↓ | speed ±5 |
| + / − | font size ±4 |
| Shift+↑ / Shift+↓ | move the reading line |
| M | mirror |
| Home / PageUp | back to top |
| Enter | recorded (listo) → next video |
| N | skip (postpone) → next video |
| U | undo |
| T | another take |
| ← / → (also the ⏮ ⏭ buttons) | previous / next video in the queue (ignored while scrolling) |
| 1–9 | open by queue position |
| Q (☰ button) | show / hide the queue sidebar; click a row to jump |
| / (list) | search by id or title; Esc clears |
| Esc | back to the list |

Back to the list with Esc or ← Lista and the video resumes where you left it (a new take starts from the top). The bar shows a running clock and, when a script has `**m:ss**` cues, how far ahead or behind each marker you were the moment you reached it (only when you started from the top). `≈ m:ss` is the duration at the current speed; the `~N min` badges in the queue use the pace measured from the last video you opened.

Enter, N, U, T, arrows and digits are ignored while the text is scrolling, so a pedal mis-press mid-take cannot close the video.

## Troubleshooting

- **Port busy:** another process owns 8765. `node bin/teleprompter.js status`; change `port` in `config.json` if it is not a teleprompter.
- **Claude says the daemon is not reachable:** run `Teleprompter.command` once and read `~/.teleprompter/daemon.log`.
- **Node not found by Claude Desktop:** the config uses the absolute node path from `npm run -s mcp-config`; re-run it after upgrading Node.
- **State file corrupted:** it is moved to `state.json.broken-<timestamp>` and the app starts empty.

## Develop

```bash
npm test                # node --test
npm run golden          # regenerate the parser golden file (review the diff)
```
