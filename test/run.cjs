'use strict';
/* npm test：语法检查 + 纯函数单测（不依赖 electron / 网络） */
const { execFileSync } = require('child_process');
const assert = require('assert');
const path = require('path');

const root = path.join(__dirname, '..');
const files = ['main.cjs', 'preload.cjs', 'ui/app.js', 'ui/gl.js', 'ui/spring.js', 'ui/shared.js'];
let failed = 0;
let passed = 0;

function check(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (err) { failed++; console.error('FAIL ' + name + ': ' + (err && err.message)); }
}

for (const f of files) {
  check('node --check ' + f, () => execFileSync(process.execPath, ['--check', path.join(root, f)], { stdio: 'pipe' }));
}

const { springAdvance } = require(path.join(root, 'ui/spring.js'));
const { mergeRects, pointInRect } = require(path.join(root, 'ui/shared.js'));
const { resolveAutostartPath, validateTrace } = require(path.join(root, 'lib/core.cjs'));

check('spring: ζ1 从 0 收敛到 1 且不过冲', () => {
  let x = 0, v = 0;
  for (let i = 0; i < 200; i++) [x, v] = springAdvance(x, v, 1, { r: 0.28, z: 1 }, 1 / 240);
  assert.ok(x > 0.999 && x <= 1.0000001, 'x=' + x);
});

check('spring: 欠阻尼会过冲但不发散', () => {
  let x = 0, v = 0, peak = 0;
  for (let i = 0; i < 300; i++) { [x, v] = springAdvance(x, v, 1, { r: 0.42, z: 0.78 }, 1 / 240); peak = Math.max(peak, x); }
  assert.ok(peak > 1.0 && peak < 1.06, 'peak=' + peak);
  assert.ok(Math.abs(x - 1) < 0.01, 'settled x=' + x);
});

check('spring: dt=0 保持原值', () => {
  const [x, v] = springAdvance(0.3, 0.5, 1, { r: 0.3, z: 0.8 }, 0);
  assert.ok(Math.abs(x - 0.3) < 1e-12, 'x=' + x);
  assert.ok(Math.abs(v - 0.5) < 1e-12, 'v=' + v);
});

check('mergeRects: 弹层伸出卡片右缘时并集正确', () => {
  const r = mergeRects({ x: 0, y: 12, w: 440, h: 149 }, { x: 250, y: 20, w: 200, h: 120 });
  assert.deepStrictEqual(r, { x: 0, y: 12, w: 450, h: 149 });
});

check('mergeRects/pointInRect: null 与边界', () => {
  assert.strictEqual(mergeRects(null, null), null);
  assert.deepStrictEqual(mergeRects(null, { x: 1, y: 2, w: 3, h: 4 }), { x: 1, y: 2, w: 3, h: 4 });
  assert.ok(pointInRect({ x: 0, y: 0, w: 10, h: 10 }, 10, 10));
  assert.ok(!pointInRect({ x: 0, y: 0, w: 10, h: 10 }, 10.5, 5));
  assert.ok(!pointInRect(null, 1, 1));
});

check('autostart: portable 版用外层便携 exe，不用 %TEMP% 解包副本', () => {
  const temp = 'C:\\Users\\x\\AppData\\Local\\Temp\\abc\\Route Perch.exe';
  const portable = 'D:\\apps\\RoutePerch-0.4.1-portable.exe';
  assert.strictEqual(resolveAutostartPath(temp, portable, (p) => p === portable), portable);
  assert.strictEqual(resolveAutostartPath(temp, 'D:\\gone.exe', () => false), temp);
  assert.strictEqual(resolveAutostartPath(temp, '', () => false), temp);
});

check('validateTrace: 畸形负载返回 null', () => {
  assert.strictEqual(validateTrace(null), null);
  assert.strictEqual(validateTrace({ seq: 1 }), null);
  assert.strictEqual(validateTrace({ seq: 'x', routes: [] }), null);
  const ok = { seq: 7, routes: [] };
  assert.strictEqual(validateTrace(ok), ok);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
