'use strict';

/* Bakes the *hot* icon subset into ui/icon-core.json so first paint has the
 * marks that show up all the time without touching the filesystem at all.
 * Everything else (220+ marks) stays in assets/icons/ and is fetched on demand
 * through the main process: perch.getIcon(name) -> lib/icons.cjs.
 *
 *   npm run icons           # rewrite ui/icon-core.json
 *   npm run icons -- --check  # exit 1 if the file is stale
 *
 * Budget: the whole point is a small renderer payload, so the file must stay
 * under 35 KB (tests/run.cjs enforces it). antigravity-color.svg is 15.9 KB on
 * its own — bigger than the rest of the set combined — so it is deliberately
 * left to the lazy path instead of blowing the budget.
 */

const fs = require('fs');
const path = require('path');
const icons = require('../lib/icons.cjs');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'assets', 'icons');
const out = path.join(root, 'ui', 'icon-core.json');

/* ordered by how often the agent shows up in a routing stage on this machine */
const CORE = [
  'alma',
  'claudecode-color',
  'codex-color',
  'geminicli-color',
  'cursor',
  'opencode',
  'deepseek-color',
  'githubcopilot',
  'kimi',
  'qwen-color',
  'trae',
  'magpie',
  'deveco-color',
  'grok',
  'xai',
  'amp-color',
  'pi',
  'omp',
  'omo',
  'claude-color',
];

const data = {};
const missing = [];
for (const name of CORE) {
  const entry = icons.readIcon(dir, name);
  if (!entry) missing.push(name);
  else data[name] = entry;
}
if (missing.length) {
  console.error('build-icons: missing assets for ' + missing.join(', '));
  process.exit(1);
}

const json = JSON.stringify(data) + '\n';
const KB = (n) => (n / 1024).toFixed(1) + ' KB';

if (process.argv.includes('--check')) {
  let current = '';
  try { current = fs.readFileSync(out, 'utf8'); } catch { /* missing counts as stale */ }
  if (current !== json) {
    console.error('build-icons: ui/icon-core.json is stale — run npm run icons');
    process.exit(1);
  }
  console.log('icon-core.json up to date: ' + Object.keys(data).length + ' icons, ' + KB(json.length));
} else {
  fs.writeFileSync(out, json);
  console.log('wrote ' + Object.keys(data).length + ' icons (' + KB(json.length) + ') -> ' + path.relative(root, out));
  console.log('the other ' + (icons.listIcons(dir).length - Object.keys(data).length) + ' icons ship in assets/icons/ and load through perch.getIcon');
}