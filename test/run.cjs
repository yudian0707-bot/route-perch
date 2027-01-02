'use strict';
/* npm test：语法检查 + 纯函数单测（不依赖 electron / 网络） */
const { execFileSync } = require('child_process');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const files = ['main.cjs', 'preload.cjs', 'lib/core.cjs', 'lib/icons.cjs', 'ui/app.js', 'ui/gl.js', 'ui/spring.js', 'ui/shared.js',
  'tools/build-icons.cjs', 'tools/doctor.cjs', 'tools/probe-v070.cjs', 'tools/visual-audit.cjs'];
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
const { mergeRects, pointInRect, islandRectOf, cardRectOf } = require(path.join(root, 'ui/shared.js'));
const { resolveAutostartPath, validateTrace, needSettingsResend } = require(path.join(root, 'lib/core.cjs'));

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

check('dock=bottom 命中区/卡片坐标（464x173）', () => {
  assert.deepStrictEqual(islandRectOf('bottom', 464, 173), { x: 142, y: 135, w: 180, h: 34 });
  assert.deepStrictEqual(cardRectOf('bottom', 464, 173, true), { x: 12, y: 12, w: 440, h: 157 });
  assert.deepStrictEqual(cardRectOf('bottom', 464, 173, false), { x: 12, y: 12, w: 440, h: 149 });
  assert.deepStrictEqual(islandRectOf('top', 464, 173), { x: 142, y: 4, w: 180, h: 34 });
  assert.deepStrictEqual(cardRectOf('left', 464, 173, true), { x: 0, y: 12, w: 440, h: 149 });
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

check('needSettingsResend: dock 未变 + theme 必须补发（P0）', () => {
  assert.strictEqual(needSettingsResend({ dock: 'top', theme: 'light' }, false), true);
  assert.strictEqual(needSettingsResend({ theme: 'light' }, false), true);
  assert.strictEqual(needSettingsResend({}, false), true);
  assert.strictEqual(needSettingsResend({ dock: 'top' }, false), false);
  assert.strictEqual(needSettingsResend({ dock: 'top' }, true), false);
  assert.strictEqual(needSettingsResend({ dock: 'top', theme: 'light' }, true), true);
  assert.strictEqual(needSettingsResend(null, false), false);
});

check('build.files 覆盖了主进程的本地 require（打包不缺文件）', () => {
  const pkg = require(path.join(root, 'package.json'));
  const globToRe = (g) => {
    let x = g.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    x = x.replace(/\*\*\/\*/g, '.*').replace(/\*/g, '[^/]*');
    return new RegExp('^' + x + '$');
  };
  const globs = pkg.build.files.map(globToRe);
  const src = ['main.cjs', 'preload.cjs']
    .map((f) => fs.readFileSync(path.join(root, f), 'utf8'))
    .join('\n');
  const reqs = [...src.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)].map((m) => m[1]);
  assert.ok(reqs.length > 0, 'no local require found');
  const missing = [];
  for (const r of new Set(reqs)) {
    let rel = path.posix.normalize(r.split('\\').join('/').replace(/^\.\//, ''));
    if (!path.posix.extname(rel)) rel += '.cjs';
    if (!globs.some((re) => re.test(rel))) missing.push(rel);
  }
  assert.deepStrictEqual(missing, [], 'missing from build.files: ' + missing.join(', '));
});

const iconLib = require(path.join(root, 'lib/icons.cjs'));

check('icons: 名称白名单只放行 [a-z0-9._-]', () => {
  for (const good of ['alma', 'claudecode-color', 'app-alma', 'pi', 'x1.svg', 'a_b-c']) {
    assert.ok(iconLib.validIconName(good), 'should accept ' + good);
  }
  for (const bad of ['', '../evil', 'a/b', 'a b', 'x\\y', '.', '..', 'x'.repeat(81), null, 42]) {
    assert.ok(!iconLib.validIconName(bad), 'should reject ' + String(bad));
  }
});

check('icons: readIcon 给 png/svg 正确形状，越界与不存在返回 null', () => {
  const dir = path.join(root, 'assets/icons');
  const png = iconLib.readIcon(dir, 'alma');
  assert.strictEqual(png.kind, 'img');
  assert.ok(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png.src), 'png entry is not a png data uri');
  const mono = iconLib.readIcon(dir, 'cursor');
  assert.strictEqual(mono.kind, 'svg');
  assert.ok(/^<svg /.test(mono.svg) && !/<title>/.test(mono.svg), 'mono svg not cleaned: ' + mono.svg.slice(0, 40));
  assert.strictEqual(iconLib.readIcon(dir, '../lib/core'), null);
  assert.strictEqual(iconLib.readIcon(dir, 'definitely-not-an-icon'), null);
});

check('icon-core.json: 20-25 个、< 35 KB、键都能在 assets/icons 找到', () => {
  const file = path.join(root, 'ui/icon-core.json');
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.length < 35 * 1024, 'icon-core.json is ' + text.length + ' B (budget 35 KB)');
  const core = JSON.parse(text);
  const keys = Object.keys(core);
  assert.ok(keys.length >= 20 && keys.length <= 25, 'core size ' + keys.length);
  const dir = path.join(root, 'assets/icons');
  for (const k of keys) {
    assert.ok(iconLib.validIconName(k), 'bad core key ' + k);
    assert.ok(iconLib.readIcon(dir, k), 'core key without an asset: ' + k);
    assert.ok(core[k].kind === 'img' || core[k].kind === 'svg', 'bad entry for ' + k);
  }
  /* 最常用的三个必须内联，否则首帧就要走 IPC */
  for (const must of ['alma', 'claudecode-color', 'codex-color']) assert.ok(core[must], 'missing hot icon ' + must);
});

check('打包覆盖：assets/icons 与 ui/icon-core.json 都在 build.files 里', () => {
  const pkg = require(path.join(root, 'package.json'));
  const globToRe = (g) => {
    let x = g.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    x = x.replace(/\*\*\/\*/g, '.*').replace(/\*/g, '[^/]*');
    return new RegExp('^' + x + '$');
  };
  const globs = pkg.build.files.map(globToRe);
  for (const file of ['ui/icon-core.json', 'assets/icons/alma.png', 'assets/icons/antigravity-color.svg', 'assets/icons/openai.svg']) {
    assert.ok(fs.existsSync(path.join(root, file)), 'missing on disk: ' + file);
    assert.ok(globs.some((re) => re.test(file)), 'not shipped (build.files): ' + file);
  }
});

check('1MB icon-data 大表已拆掉：代码里不再引用 icon-data', () => {
  assert.ok(!fs.existsSync(path.join(root, 'ui/icon-data.json')), 'ui/icon-data.json should be gone');
  for (const f of ['main.cjs', 'preload.cjs', 'ui/app.js', 'ui/index.html', 'tools/sync-magpie.cjs']) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    assert.ok(!/icon-data/.test(src), f + ' still mentions icon-data');
  }
});

check('index.html 引用的本地脚本都存在', () => {
  const html = fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8');
  const srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(srcs.length >= 5);
  for (const s of srcs) {
    assert.ok(fs.existsSync(path.join(root, 'ui', s)), 'missing ui/' + s);
  }
});

/* ── v0.8.0 纯函数单测 ── */
const core = require(path.join(root, 'lib/core.cjs'));
const { bottomDockX, snapBottomX, clickThroughRestore, maskAccount, fmtResetIn, keyEventToAccelerator, tightestQuota } = core;
const { dragGuardNeeded } = require(path.join(root, 'ui/shared.js'));

check('dock=bottom 几何：已保存 left 优先（偏左/偏右），未保存则居中', () => {
  const area = { x: 0, y: 0, width: 1920, height: 1040 };
  assert.strictEqual(bottomDockX(null, area, 464), Math.round((1920 - 464) / 2));
  assert.strictEqual(bottomDockX(120, area, 464), 120);
  assert.strictEqual(bottomDockX(1400, area, 464), 1400);
  const area2 = { x: -1920, y: 0, width: 1920, height: 1080 };
  assert.strictEqual(bottomDockX(null, area2, 464), -1920 + Math.round((1920 - 464) / 2));
});

check('dock=bottom 松手吸附：±24px 内居中，否则保留松手处', () => {
  assert.strictEqual(snapBottomX(728, 728, 24), 728);
  assert.strictEqual(snapBottomX(740, 728, 24), 728);   // 偏 12px → 居中
  assert.strictEqual(snapBottomX(705, 728, 24), 728);   // 偏 23px → 居中
  assert.strictEqual(snapBottomX(704, 728, 24), 704);   // 偏 24px → 保留
  assert.strictEqual(snapBottomX(300, 728, 24), 300);   // 底偏左
  assert.strictEqual(snapBottomX(1300, 728, 24), 1300); // 底偏右
});

check('clickThrough 恢复：开着才返回 {clickThrough:false}', () => {
  assert.deepStrictEqual(core.clickThroughRestore({ clickThrough: true }), { clickThrough: false });
  assert.strictEqual(core.clickThroughRestore({ clickThrough: false }), null);
  assert.strictEqual(core.clickThroughRestore(null), null);
  assert.strictEqual(core.clickThroughRestore({}), null);
});

check('dragGuardNeeded：吸附边（含底边）与跨停靠切换要冻结', () => {
  for (const e of ['left', 'right', 'bottom', 'top']) assert.strictEqual(dragGuardNeeded(e, 'top'), true, e);
  assert.strictEqual(dragGuardNeeded('', 'left'), true);
  assert.strictEqual(dragGuardNeeded('', 'bottom'), true);
  assert.strictEqual(dragGuardNeeded('', 'top'), false);
});

check('maskAccount：邮箱/短名/本地路径脱敏', () => {
  assert.strictEqual(maskAccount('irisc7110@gmail.com'), 'ir***@gmail.com');
  assert.strictEqual(maskAccount('main'), 'm***');
  assert.strictEqual(maskAccount('D:\\proj\\route-perch'), '…/ro***');
  assert.strictEqual(maskAccount('C:/Users/SSSSS/work'), '…/w***');   // 4 字以内的尾名只留首字
  assert.strictEqual(maskAccount(''), '');
  assert.strictEqual(maskAccount(null), '');
  assert.ok(!maskAccount('D:\\proj\\route-perch').includes('SSSSS'));
  assert.ok(!maskAccount('longaccountname@x.io').includes('longaccountname'));
});

check('fmtResetIn：天/小时/分/即将重置', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const at = (ms) => new Date(now + ms).toISOString();
  assert.strictEqual(fmtResetIn(at((2 * 24 + 17) * 3600e3), now), '2天17小时后重置');
  assert.strictEqual(fmtResetIn(at((5 * 60 + 12) * 60e3), now), '5小时12分后重置');
  assert.strictEqual(fmtResetIn(at(18 * 60e3), now), '18分后重置');
  assert.strictEqual(fmtResetIn(at(30e3), now), '即将重置');
  assert.strictEqual(fmtResetIn(at(-5 * 60e3), now), '即将重置');
  assert.strictEqual(fmtResetIn('', now), '');
  assert.strictEqual(fmtResetIn('not-a-date', now), '');
  assert.strictEqual(fmtResetIn(at(2 * 24 * 3600e3), now), '2天后重置');
});

check('keyEventToAccelerator：修饰键 + 主键规范化', () => {
  const K = (o) => Object.assign({ key: '', code: '', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }, o);
  assert.strictEqual(keyEventToAccelerator(K({ key: 'r', code: 'KeyR', ctrlKey: true, altKey: true })), 'Control+Alt+R');
  assert.strictEqual(keyEventToAccelerator(K({ key: 'r', code: 'KeyR', ctrlKey: true, altKey: true, shiftKey: true })), 'Control+Alt+Shift+R');
  assert.strictEqual(keyEventToAccelerator(K({ key: ' ', code: 'Space', ctrlKey: true, shiftKey: true })), 'Control+Shift+Space');
  assert.strictEqual(keyEventToAccelerator(K({ key: 'F5', code: 'F5', altKey: true })), 'Alt+F5');
  assert.strictEqual(keyEventToAccelerator(K({ key: 'Escape', code: 'Escape', ctrlKey: true })), 'Control+Esc');
  assert.strictEqual(keyEventToAccelerator(K({ key: '1', code: 'Digit1', ctrlKey: true })), 'Control+1');
  assert.strictEqual(keyEventToAccelerator(K({ key: 'ArrowUp', code: 'ArrowUp', altKey: true })), 'Alt+Up');
  assert.strictEqual(keyEventToAccelerator(K({ key: 'Control', code: 'ControlLeft', ctrlKey: true })), null);
  assert.strictEqual(keyEventToAccelerator(K({ key: 'Shift', code: 'ShiftLeft', shiftKey: true })), null);
  assert.strictEqual(keyEventToAccelerator(K({ key: 'Alt', code: 'AltLeft', altKey: true })), null);
  assert.strictEqual(keyEventToAccelerator(null), null);
});

check('tightestQuota：最紧窗口 + resetsAt/plan/display 提取，账号报错标明', () => {
  const rows = [
    { provider: 'claude', name: 'A', user: 'main', plan: 'Pro', error: '', windows: [
      { name: '5h', remaining: 62, display: '62%', resetsAt: '2026-12-29T17:00:00Z' },
      { name: '7d', remaining: 18, display: '18%', resetsAt: '2027-01-05T00:00:00Z' },
      { name: 'bonus', remaining: 5, aside: true },
    ] },
    { provider: 'claude', name: 'B', user: 'work', plan: '', error: '', windows: [{ name: '5h', remaining: 90 }] },
  ];
  const q = tightestQuota(rows, 'claude', 'main');
  assert.strictEqual(q.ratio, 0.18);
  assert.strictEqual(q.windowName, '7d');
  assert.strictEqual(q.resetsAt, '2027-01-05T00:00:00Z');
  assert.strictEqual(q.plan, 'Pro');
  assert.strictEqual(q.display, '18%');
  assert.strictEqual(q.pct, 18);
  assert.strictEqual(q.err, false);
  const anyAcct = tightestQuota(rows, 'claude', '');
  assert.strictEqual(anyAcct.ratio, 0.18);
  const err = tightestQuota([{ provider: 'x', user: 'u', error: 'token expired', windows: [] }], 'x', 'u');
  assert.strictEqual(err.err, true);
  assert.strictEqual(err.error, 'token expired');
  assert.strictEqual(tightestQuota(rows, 'nope', ''), null);
  assert.strictEqual(tightestQuota(null, 'claude', ''), null);
});

check('v0.8.0：ui/index.html 快捷键输入框带录制状态位，app.js 无死代码 svgCube', () => {
  const html = fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8');
  assert.ok(/id="popHotkey"/.test(html) && /id="popHotkeyState"/.test(html));
  const app = fs.readFileSync(path.join(root, 'ui/app.js'), 'utf8');
  assert.ok(!/svgCube\s*\(/.test(app), 'svgCube should be gone');
  assert.ok(/keyEventToAccelerator/.test(app));
  assert.ok(/sparkSvg/.test(app));
});

check('v0.8.0：island.css 底边引导线 + js-spring bottom 不再写 bottom:4px', () => {
  const css = fs.readFileSync(path.join(root, 'ui/island.css'), 'utf8');
  assert.ok(/body\[data-snap="bottom"\]::before/.test(css));
  assert.ok(/body\.js-spring\.dock-bottom \.morph \{ bottom: auto; \}/.test(css));
  assert.ok(/body\.dock-bottom:not\(\.js-spring\) \.morph \{ top: auto; bottom: 4px; \}/.test(css));
});

check('fmtResetIn：支持 Unix 秒/毫秒数字与时间戳字符串 + runsOut verb', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  const iso = new Date(now + 26 * 3600e3).toISOString();
  assert.strictEqual(fmtResetIn(iso, now), '1天2小时后重置');
  const sec = Math.floor((now + 26 * 3600e3) / 1000);
  const ms = now + 26 * 3600e3;
  assert.strictEqual(fmtResetIn(sec, now), '1天2小时后重置');
  assert.strictEqual(fmtResetIn(ms, now), '1天2小时后重置');
  assert.strictEqual(fmtResetIn(String(sec), now), '1天2小时后重置');
  assert.strictEqual(fmtResetIn(ms, now, '用完'), '1天2小时后用完');
  assert.strictEqual(fmtResetIn(now + 30e3, now, '用完'), '即将用完');
});

check('tightestQuota：runsOutAt 与行 until 兜底 + plan/user 真实字段', () => {
  const rows = [{ provider: 'maas-antdigital', user: '132****9040', plan: '邀请奖励(被推荐人)', until: '2027-01-20T00:00:00Z', windows: [
    { name: 'Credits', remaining: 23, display: '14002 / 61000 credits left', runsOutAt: '2027-01-21T00:00:00Z' },
    { name: 'Balance', remaining: 100, balance: true },
  ] }];
  const q = tightestQuota(rows, 'maas-antdigital', '132****9040');
  assert.strictEqual(q.windowName, 'Credits');
  assert.strictEqual(q.plan, '邀请奖励(被推荐人)');
  assert.strictEqual(q.resetsAt, '2027-01-21T00:00:00Z');
  assert.strictEqual(q.resetMode, 'runsOut');
  const onlyUntil = tightestQuota([{ provider: 'x', user: 'u', until: '2027-02-01T00:00:00Z', windows: [{ name: 'w', remaining: 50 }] }], 'x', 'u');
  assert.strictEqual(onlyUntil.resetsAt, '2027-02-01T00:00:00Z');
  assert.strictEqual(onlyUntil.resetMode, 'runsOut');
  const periodic = tightestQuota([{ provider: 'p', plan: 'Pro', windows: [{ name: '5h', remaining: 60, resetsAt: '2026-12-29T15:31:28Z', runsOutAt: '2027-01-01T00:00:00Z' }] }], 'p', '');
  assert.strictEqual(periodic.resetsAt, '2026-12-29T15:31:28Z');
  assert.strictEqual(periodic.resetMode, 'reset');
});

check('maskText：错误文案里内嵌的邮箱与 Windows 路径脱敏', () => {
  const { maskText } = core;
  const out = maskText('login failed for irisc7110@gmail.com at D:\\Users\\SSSSS\\work\\a.txt');
  assert.ok(out.includes('ir***@gmail.com'), out);
  assert.ok(!out.includes('irisc7110'), out);
  assert.ok(!out.includes('SSSSS'), out);
  assert.ok(out.startsWith('login failed for'));
});

check('盲审回归静态断言：hk-state 不吃 40px、空态隐藏、.med 不套胶囊、pHub 有 aria-label', () => {
  const css = fs.readFileSync(path.join(root, 'ui/island.css'), 'utf8');
  assert.ok(css.includes('.pop-row > span:not(.hk-state), .pop-row > label { flex: none; width: 40px; }'), 'pop-row selector should exclude hk-state');
  assert.ok(css.includes('.hk-state:empty { display: none; }'), 'empty hk-state must be hidden');
  assert.ok(/\.hk-state\s*\{[^}]*width: auto;/.test(css), 'hk-state must override width to auto');
  assert.ok(css.includes('.pr-stats > span {'), 'stats cell selector must be direct child');
  assert.ok(!/\n\.pr-stats span \{/.test(css), 'broad .pr-stats span selector should be gone');
  const app = fs.readFileSync(path.join(root, 'ui/app.js'), 'utf8');
  assert.ok(app.includes("pHub.setAttribute('aria-label', '最近路由')"), 'pHub aria-label');
  assert.ok(app.includes('maskAcct(seatOf.sub)'), 'copySeat masks seat.sub');
  assert.ok(!app.includes("classList.toggle('privacy-on'"), 'dead body.privacy-on toggle removed');
  const mainSrc = fs.readFileSync(path.join(root, 'main.cjs'), 'utf8');
  assert.ok(mainSrc.includes('if (prevDock !== \'bottom\') x = cursor.x'), 'P1-1 bottom drag-end keeps x on same dock');
  assert.ok(mainSrc.includes('x = core.bottomDockX(settings.left, area, WIN_WIDTH)'), 'P2-2 bottom preset honours saved left');
});

check('v0.8.0：胶囊图标套 .island-mark 原地叠放（无 21px 占位空洞）', () => {
  const html = fs.readFileSync(path.join(root, 'ui/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'ui/island.css'), 'utf8');
  const mark = html.match(/<span class="island-mark">([\s\S]*?)<\/span>\s*<span class="island-sum"/);
  assert.ok(mark && /class="island-bird"/.test(mark[1]) && /id="islandAgent"/.test(mark[1]), 'bird + agent must be wrapped in .island-mark');
  assert.ok(/\.island-mark\s*\{[^}]*position:\s*relative;[^}]*width:\s*14px;[^}]*height:\s*14px;/.test(css), '.island-mark must be 14×14 relative');
  assert.ok(/\.island-mark\s*>\s*\.island-bird,\s*\.island-mark\s*>\s*\.island-agent\s*\{[^}]*position:\s*absolute;[^}]*inset:\s*0;/.test(css), 'bird + agent must overlap via absolute inset:0');
});

check('v0.9.0：动态胶囊宽度命中区（空闲 180 / Live 222，竖轨不受影响）', () => {
  assert.deepStrictEqual(islandRectOf('top', 464, 173, 222), { x: 121, y: 4, w: 222, h: 34 });
  assert.deepStrictEqual(islandRectOf('bottom', 464, 173, 222), { x: 121, y: 135, w: 222, h: 34 });
  assert.deepStrictEqual(islandRectOf('left', 464, 173, 222), { x: 0, y: 38.5, w: 34, h: 96 });
  assert.deepStrictEqual(islandRectOf('right', 464, 173, 222), { x: 430, y: 38.5, w: 34, h: 96 });
});

check('v0.9.0：WebGL 液态光学 uniform 与双色渐变/微晕/光标反光齐备', () => {
  const gl = fs.readFileSync(path.join(root, 'ui/gl.js'), 'utf8');
  for (const u of ['uColorTop', 'uColorBot', 'uAuraA', 'uPtr']) {
    assert.ok(gl.includes(u), 'gl.js missing uniform ' + u);
  }
});

check('v0.9.0：光纤彗星尾迹、3 柱频谱、方向性波浪、快捷键零动画与毛玻璃降级齐备', () => {
  const app = fs.readFileSync(path.join(root, 'ui/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'ui/island.css'), 'utf8');
  const styles = fs.readFileSync(path.join(root, 'ui/styles.css'), 'utf8');
  assert.ok(app.includes('makePacket') && app.includes('spawnRipple') && app.includes('pGlowLayer'), 'optical packet + glow layer');
  assert.ok(app.includes('PILL_LIVE_W') && app.includes("el('span', 'il-eq')"), 'dynamic live pill + equalizer');
  assert.ok(app.includes('med-line') && app.includes('end-dot'), 'upgraded sparkline');
  assert.ok(css.includes('body.expanded:not(.kbd-open) .ps-from') && css.includes('@keyframes ilEq'), 'directional wave + equalizer CSS');
  assert.ok(css.includes('backdrop-filter: blur(') && css.includes('prefers-reduced-transparency: reduce'), 'frosted glass + fallback');
  assert.ok(styles.includes('.ps-wire-glow') && styles.includes('.ps-hub::after') && styles.includes('.ps-ripple'), 'dual wire + optical hub + ripple');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
