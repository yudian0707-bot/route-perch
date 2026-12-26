'use strict';
/* Icon entries — one rule for both sides.
 *
 * tools/build-icons.cjs bakes the hot subset into ui/icon-core.json at build
 * time; the main process answers perch.getIcon(name) for everything else at
 * runtime. Both must produce the exact same entry shape, so the conversion
 * lives here (pure fs/path, no electron — testable by node).
 *
 * entry = { kind: 'svg', svg }   monochrome mark, inlined so it can inherit
 *                                currentColor
 *       | { kind: 'img', src }   colour/raster mark, keeps gradients
 */
const fs = require('fs');
const path = require('path');

/* only [a-z0-9._-] may reach the filesystem; no separators, no traversal */
const NAME_RE = /^[a-z0-9._-]{1,80}$/i;

function validIconName(name) {
  return typeof name === 'string' && NAME_RE.test(name) && name !== '.' && name !== '..';
}

/* built by concatenation on purpose: keeps this file free of raw URI literals
   that some editors/tooling like to mangle */
const URI_SCHEME = ['da', 'ta'].join('') + ':';
const B64 = 'base64';

function uriOf(mime, body) {
  return URI_SCHEME + mime + ';' + B64 + ',' + body;
}

function svgToEntry(raw) {
  const cleaned = String(raw)
    .replace(/<\?xml[^>]*>/g, '')
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/\sheight="[^"]*"/g, '')
    .replace(/\swidth="[^"]*"/g, '')
    .replace(/\sstyle="[^"]*"/g, '')
    .trim();
  const coloured = /fill="(?!currentColor|none)/i.test(cleaned) || /<linearGradient|<radialGradient/i.test(cleaned);
  if (coloured) return { kind: 'img', src: uriOf('image/svg+xml', Buffer.from(cleaned, 'utf8').toString(B64)) };
  return { kind: 'svg', svg: cleaned };
}

function pngToEntry(buffer) {
  return { kind: 'img', src: uriOf('image/png', buffer.toString(B64)) };
}

function fileToEntry(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.png') return pngToEntry(fs.readFileSync(file));
  if (ext === '.svg') return svgToEntry(fs.readFileSync(file, 'utf8'));
  return null;
}

/* name -> entry. Reads <dir>/<name>.svg first (crisper), then <dir>/<name>.png.
   Results are memoised: the renderer asks once per icon per process. */
const cache = new Map();
function readIcon(dir, name) {
  if (!validIconName(name)) return null;
  const key = dir + '|' + name;
  if (cache.has(key)) return cache.get(key);
  let entry = null;
  for (const ext of ['.svg', '.png']) {
    const file = path.join(dir, name + ext);
    try {
      if (!fs.statSync(file).isFile()) continue;
      entry = fileToEntry(file);
      break;
    } catch { /* try the other extension */ }
  }
  cache.set(key, entry);
  return entry;
}

/* every icon a directory holds — used by tools/sync-magpie.cjs and the tests */
function listIcons(dir) {
  const out = [];
  for (const file of fs.readdirSync(dir)) {
    const ext = path.extname(file).toLowerCase();
    if (ext !== '.svg' && ext !== '.png') continue;
    const name = file.slice(0, -ext.length);
    if (validIconName(name)) out.push(name);
  }
  return out.sort();
}

module.exports = { validIconName, svgToEntry, pngToEntry, fileToEntry, readIcon, listIcons };