import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlist, LABEL } from '../src/autostart.js';

test('plist runs the daemon at login, once, with the right paths', () => {
  const x = buildPlist({ node: '/opt/homebrew/bin/node', dir: '/repo/tele & co', teleprompterHome: '/h/.tp', log: '/h/.tp/daemon.log' });
  assert.match(x, new RegExp(`<key>Label</key><string>${LABEL}</string>`));
  assert.match(x, /<string>\/opt\/homebrew\/bin\/node<\/string><string>\/repo\/tele &amp; co\/src\/server\.js<\/string>/);
  assert.match(x, /<key>RunAtLoad<\/key><true\/>/);
  assert.match(x, /<key>TELEPROMPTER_HOME<\/key><string>\/h\/\.tp<\/string>/);
  assert.match(x, /StandardOutPath<\/key><string>\/h\/\.tp\/daemon\.log/);
  assert.ok(!x.includes('KeepAlive'), 'stop must stay stopped');
});
