#!/usr/bin/env node
const TASKS = { start: 7, stop: 7, status: 7, check: 3, golden: 3, 'mcp-config': 14 };

const cmd = process.argv[2];
if (!(cmd in TASKS)) {
  console.error(`usage: teleprompter <${Object.keys(TASKS).join('|')}>`);
  process.exit(2);
}
console.error(`not implemented (T${TASKS[cmd]})`);
process.exit(1);
