# CLAUDE.md — instructions for the implementing agent (Claude Sonnet)

You implement ONE task per session. Tasks are GitHub issues in `vestival/teleprompter` labelled `task`, titled `T<n>. <title>`, mirroring `docs/superpowers/plans/2026-10-13-teleprompter.md`. The spec is `docs/superpowers/specs/2026-10-13-teleprompter-design.md`; its section 11 lists locked decisions. Never reopen them, never redesign; if a task is impossible as written, comment on the issue and stop.

## Session start

1. `gh issue list --repo vestival/teleprompter --label task --state open --json number,title --jq 'sort_by(.title|capture("T(?<n>[0-9]+)").n|tonumber)[] | "\(.number) \(.title)"'`
2. For each candidate in ascending T-number, read its `Depends on:` line in the plan. Pick the lowest T whose dependencies are all closed (`gh issue list --state closed --label task`). If an open issue has a comment "blocked", skip it.
3. `gh issue view <number>` and read the matching task in the plan AND the spec sections it cites. Do not read other tasks' code paths unless the task touches them.
4. `git pull --ff-only origin main`, `npm install` if `package.json` changed, `npm test` must be green before you start. If red, fix only what the previous task broke, in a separate commit `fix: …`.

## Conventions

- Node 22+ ESM, plain JavaScript, no TypeScript, no build step, no new dependencies (only `@modelcontextprotocol/sdk` and `zod`). Use `node:` built-ins.
- One file per concern as laid out in spec section 3.3. Keep functions small; no abstractions the task does not need.
- Errors thrown by actions are `{code: "unknown_id"|"bad_request", detail}`; the HTTP layer maps them to 404/400. The MCP shim never holds state.
- Tests: `node --test`, files `test/*.test.js`, use a temp `TELEPROMPTER_HOME` and `test/fixtures/scripts` as script dir, port 0 for servers. Every new non-trivial function gets a test in the same task. Parser changes must keep `npm run golden` diff-free unless the task says otherwise.
- UI: single static page in `ui/`, Spanish labels, dark theme, no framework. Keyboard and voice tables in spec 7.1/7.2 are the contract.
- Do not touch `prototype/` except in T16.
- Do not edit `claude_desktop_config.json` or anything outside the repo and `~/.teleprompter`.

## Commands

```
npm test                       # all tests, must pass before commit
npm run check                  # parse real scripts, list videos
npm run golden                 # regenerate golden JSON (review the diff!)
npm start                      # daemon in foreground
node bin/teleprompter.js stop  # stop a background daemon
```

## Finishing

1. Run every command in the task's **Acceptance criteria**; paste the real output in the issue comment. Manual UI checks: list each item with ok/fail.
2. If behaviour differs from the spec in any observable way, update the spec/README in the same commit and say so in the issue comment.
3. Commit on `main` (no branches, no PRs), one or two commits, message style:
   ```
   T<n>: <imperative summary under 60 chars>

   <what changed, 1–5 lines; mention spec sections touched>

   Closes #<issue>

   Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
   ```
4. `git push origin main`.
5. `gh issue close <number> --comment "<acceptance output summary>"` (the `Closes #` footer closes it on push too; the comment is still required).
6. Stop. Do not start the next task in the same session.
