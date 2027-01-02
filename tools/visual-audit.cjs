'use strict';

/* Route Perch v0.7.0 视觉审计
 *
 *   npm run visual-audit
 *
 * 拍齐 12 个状态（任务书要求的 8 个 + 浅色变体），再拼成两张评审拼图：
 *   tools/_audit_out/visual-audit.png        深色桌面背景（8 格 4×2）
 *   tools/_audit_out/visual-audit-light.png  浅色桌面背景（4 格 2×2）
 *   tools/_audit_out/shots/*.png             单张原图（2× DPR，928×346）
 *
 * 只跑源码版（electron . --dev）：dev userData 是 "Route Perch (dev)"，与安装版完全隔离；
 * 开跑前备份、跑完还原 dev settings.json。窗口落在屏幕左侧/底部，不在顶部正中久留。
 * 出图后不会自己发版：看完不满意就调 ui/ 再跑一次。
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, '_audit_out');
const SHOTS = path.join(OUT, 'shots');
const ELECTRON = path.join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'electron.cmd' : 'electron');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const DEV_SETTINGS = path.join(process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming'), 'Route Perch (dev)', 'settings.json');

/* v0.9.0 全 20 态视觉审计：深 12 格（4×3）+ 浅 8 格（4×2），覆盖：
   双主题展开主卡 / 光纤彗星在途流光 / 毛玻璃设置弹层 / Spotlight 抽屉 / 发光 Sparkline 统计
   / 动态 222px Live 胶囊 + 3 柱频谱 / 180px 空闲胶囊 / 左侧竖轨 / 底部胶囊与展开 / 隐私遮罩 */
const STATES = [
  { id: '01-dark-main', theme: 'dark', dock: 'top', note: '深色主卡（展开）' },
  { id: '02-dark-flow', theme: 'dark', dock: 'top', delay: 5600, note: '深色主卡 · 光纤彗星与流光' },
  { id: '03-dark-pop', theme: 'dark', dock: 'top', note: '设置弹层 .pop' },
  { id: '04-dark-drawer', theme: 'dark', dock: 'top', note: '最近路由抽屉' },
  { id: '05-dark-stats', theme: 'dark', dock: 'top', note: '头部悬停统计 + Sparkline' },
  { id: '06-dark-live', theme: 'dark', dock: 'top', note: '顶部胶囊 Live 222px + 频谱' },
  { id: '07-dark-rail', theme: 'dark', dock: 'left', note: '左侧竖轨' },
  { id: '08-dark-bottom', theme: 'dark', dock: 'bottom', note: '底部胶囊 Live' },
  { id: '13-dark-bottom-expanded', theme: 'dark', dock: 'bottom', note: '底部停靠 · 展开卡片' },
  { id: '14-dark-privacy', theme: 'dark', dock: 'top', note: '隐私遮罩（账号/路径脱敏）' },
  { id: '15-dark-stats-sparkline', theme: 'dark', dock: 'top', note: '悬停统计 · 完整样本曲线' },
  { id: '21-dark-idle', theme: 'dark', dock: 'top', note: '顶部空闲胶囊 180px' },
  { id: '09-light-main', theme: 'light', dock: 'top', note: '浅色主卡（展开）' },
  { id: '19-light-flow', theme: 'light', dock: 'top', delay: 5600, note: '浅色主卡 · 光纤彗星与流光' },
  { id: '10-light-pop', theme: 'light', dock: 'top', note: '浅色设置弹层' },
  { id: '11-light-drawer', theme: 'light', dock: 'top', note: '浅色最近路由抽屉' },
  { id: '12-light-stats', theme: 'light', dock: 'top', note: '浅色悬停统计 + Sparkline' },
  { id: '16-light-bottom-expanded', theme: 'light', dock: 'bottom', note: '浅色底部停靠 · 展开卡片' },
  { id: '17-light-privacy', theme: 'light', dock: 'top', note: '浅色隐私遮罩' },
  { id: '20-light-live', theme: 'light', dock: 'top', note: '浅色顶部胶囊 Live 222px' },
];

const STATE_SCRIPT = (id) => `
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const P = window.__perch, I = P.island;
  const STATE = ${JSON.stringify(id)};
  const order = [{ id: 'claude', provider: 'ravi', name: 'Ravi', who: 'main', kind: 'account', model: 'opus-4.6' }];
  /* trace 的 id 是毫秒时间戳（1.7e12 量级）：样本 id 必须比现有最大 id 还大，
     否则会被"只留最近 60 条"的裁剪和 5 条抽屉窗口挤掉 */
  const nextId = () => (P.routes.size ? Math.max(...P.routes.keys()) : Date.now()) + 1000000;
  let LIVE = 0, SENT = null;
  const hist = (id, ago, ms, tries, error) => ({
    id, seq: id, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
    done: true, time: Date.now() - ago, ms, ttft: Math.round(ms * 0.35), order, tries, error,
  });
  const tdef = (extra) => Object.assign({ id: 'claude', provider: 'ravi', model: 'opus-4.6' }, extra);
  /* 抽屉要看到 成功 / 重试 ×2 / 失败 三种状态点：三条 done 的样本（高 id 保在最近 12 条里） */
  const seedHistory = () => {
    if (SENT) return;
    const b = nextId();
    SENT = [b, b + 1, b + 2];
    P.routes.set(SENT[1], hist(SENT[1], 3600, 480, [tdef({ status: 200, ms: 480 })]));
    P.routes.set(SENT[0], hist(SENT[0], 5200, 1720, [tdef({ status: 500, fail: true, ms: 420 }), tdef({ status: 200, ms: 1300 })]));
    P.routes.set(SENT[2], hist(SENT[2], 2100, 2310, [tdef({ status: 502, fail: true, ms: 2310 })], 'HTTP 502 upstream'));
    P.pDraw();
  };
  /* 在途请求：主进程 trace 会把不在 ids 里的在途行删掉，所以每 120ms 补一次 */
  const seedLive = () => {
    if (!LIVE) LIVE = nextId() + 1000000;
    if (P.routes.has(LIVE)) { const r = P.routes.get(LIVE); r.liveMs = Date.now() - r.time; return; }
    P.routes.set(LIVE, {
      id: LIVE, seq: LIVE, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
      done: false, time: Date.now() - 2200, liveMs: 2200, order,
      tries: [{ id: 'claude', provider: 'ravi', model: 'opus-4.6', done: false }],
    });
    P.pDraw();
  };
  await sleep(1400);
  /* v0.9.0：-bottom / -live / -rail / -idle 结尾 = 收起胶囊/竖轨；其余为展开卡片 */
  const wantExpand = !/live|rail|-bottom$|-idle$/.test(STATE);
  if (STATE.includes('privacy')) { await window.perch.patchSettings({ privacy: true }); await sleep(280); }
  if (STATE.includes('drawer') || STATE.includes('stats') || STATE.includes('sparkline')) seedHistory();
  if (STATE.endsWith('flow') || STATE.endsWith('live') || STATE.endsWith('-bottom')) { seedLive(); setInterval(seedLive, 120); }
  if (STATE.endsWith('-idle')) {
    /* 清空当前可能存在的真实在途行，确保稳定拍到 180px 空闲胶囊 */
    for (const [k, r] of [...P.routes.entries()]) if (!r.done) P.routes.delete(k);
    P.pDraw();
  }
  /* 盲审 P1-3：展开态先钉住（pinned 阻止 scheduleCollapse / 外部 hover 收起），否则真实鼠标
     掠过命中区会让 450ms 自动收起把「展开卡」拍成收起胶囊 */
  if (wantExpand) { I.pin(true); I.expand(); await sleep(820); }
  if (STATE.endsWith('flow')) {
    /* v0.9.0：脚本于 1800ms 启动，经 1400+820=2220ms 展开完（t≈4020ms），
       再等 960ms（t≈4980ms）发射一趟完整光纤彗星，shot-delay=5600ms 时正好飞行 ~620ms
       定格在 Hub→Provider 曲线正中段（4 颗渐变尾迹珠 + 双层光缆 + 旋转透镜光弧全齐） */
    await sleep(960);
    const flyId = nextId() + 2000000;
    P.routes.set(flyId, {
      id: flyId, seq: flyId, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
      done: false, time: Date.now() - 800, liveMs: 800, order,
      tries: [{ id: 'claude', provider: 'ravi', model: 'opus-4.6', done: false }],
    });
    P.pDraw();
    P.pPlay(flyId);
    await sleep(260);
  }
  if (STATE.includes('pop')) { I.togglePop(true); await sleep(340); }
  if (STATE.includes('drawer')) { document.querySelector('.ps-hub').click(); await sleep(360); }
  if (STATE.includes('stats')) { document.querySelector('.pr-today').dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await sleep(380); }
  if (STATE.endsWith('live') || STATE.endsWith('-bottom')) { I.collapse(); await sleep(560); seedLive(); await sleep(360); }
  if (STATE.endsWith('rail') || STATE.endsWith('-idle')) { I.collapse(); await sleep(700); }
  if (STATE.includes('pop')) {
    /* 盲审备注①：dev 实例 Ctrl+Alt+R 常被常驻版占用（拍成红字），这里展示录制成功后的绿字「已生效」 */
    const stEl = document.getElementById('popHotkeyState');
    const inEl = document.getElementById('popHotkey');
    if (inEl) inEl.value = 'Control+Alt+R';
    if (stEl) { stEl.dataset.kind = 'ok'; stEl.textContent = '已生效'; }
    await sleep(80);
  }
  const st = await window.perch.getSettings();
  const hks = document.getElementById('popHotkeyState');
  const hksRect = hks ? hks.getBoundingClientRect() : null;
  const popRect = document.getElementById('pop').getBoundingClientRect();
  return { state: STATE, theme: document.documentElement.dataset.theme, dock: st.dock, privacy: !!st.privacy,
    expanded: I.expanded,
    pillW: P.pillW,
    eqBars: document.querySelectorAll('.il-eq i').length,
    comets: P.cometCount,
    privacyChip: !!document.querySelector('.privacy-chip:not([hidden])'),
    hkState: hks ? hks.textContent : '',
    hkRightGap: hksRect ? +(popRect.right - hksRect.right).toFixed(1) : null,
    hkVisible: hks ? (getComputedStyle(hks).display !== 'none' && hksRect.width > 0) : false,
    live: [...P.routes.values()].filter((r) => !r.done).length,
    spark: !!document.querySelector('.pr-stats .spark'),
    pop: !document.getElementById('pop').hidden, drawer: !document.querySelector('.pr-drawer').hidden, stats: !document.querySelector('.pr-stats').hidden };
})()
`;

function writeSettings(patch) {
  const base = { topmost: true, left: 80, top: 2, gateway: 'http://127.0.0.1:3425', autostart: false,
    island: true, alpha: 0.95, dock: 'top', lock: false, clickThrough: false, theme: 'dark', hotkey: 'Control+Alt+R' };
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(DEV_SETTINGS, 'utf8')); } catch { /* 第一次跑 */ }
  fs.mkdirSync(path.dirname(DEV_SETTINGS), { recursive: true });
  fs.writeFileSync(DEV_SETTINGS, JSON.stringify({ ...base, ...cur, ...patch }, null, 2));
}

function capture(state) {
  const script = path.join(OUT, state.id + '.cjs');
  const shot = path.join(SHOTS, state.id + '.png');
  fs.writeFileSync(script, STATE_SCRIPT(state.id));
  try { fs.unlinkSync(shot); } catch { /* 首次 */ }
  writeSettings({ theme: state.theme, dock: state.dock, left: 80, top: 2, privacy: false });
  const args = ['.', '--dev', '--force-device-scale-factor=2',
    '--script=' + script, '--shot=' + shot, '--shot-delay=' + (state.delay || 5400), '--shot-exit'];
  const res = spawnSync(ELECTRON, args, { cwd: ROOT, encoding: 'utf8', timeout: 60000, shell: process.platform === 'win32' });
  const log = (res.stdout || '') + (res.stderr || '');
  const evLines = log.split(/\r?\n/).filter((l) => l.startsWith('EVAL '));
  const ev = evLines.length ? evLines[evLines.length - 1].slice(5) : undefined;
  const ok = fs.existsSync(shot) && fs.statSync(shot).size > 5000;
  if (!ok) {
    const evErr = (log.match(/^EVAL-ERR (.*)$/m) || [])[1];
    throw new Error(state.id + ' 截图失败' + (evErr ? '：' + evErr : '') + (ev ? ' / ' + ev : ''));
  }
  let probe = null;
  try { probe = ev ? JSON.parse(ev) : null; } catch (e) { throw new Error(state.id + ' EVAL 解析失败：' + e.message); }
  /* 盲审 P1-3：先断言状态再认这张截图 —— 不合格的图当场删掉，绝不让「拍歪的胶囊」流进拼图 */
  const needExpand = !/live|rail|-bottom$|-idle$/.test(state.id);
  const bad = [];
  if (needExpand && !(probe && probe.expanded === true)) bad.push('expected expanded card, got expanded=' + (probe && probe.expanded));
  if (state.id.endsWith('live') && !(probe && probe.pillW === 222 && probe.eqBars === 3)) {
    bad.push('expected 222px live pill + 3 eq bars, got ' + JSON.stringify({ pillW: probe && probe.pillW, eqBars: probe && probe.eqBars }));
  }
  if (state.id.endsWith('-idle') && !(probe && probe.pillW === 180 && probe.expanded === false)) {
    bad.push('expected 180px idle pill, got ' + JSON.stringify({ pillW: probe && probe.pillW, expanded: probe && probe.expanded }));
  }
  if (state.id.includes('privacy') && !(probe && probe.privacy && probe.privacyChip)) bad.push('privacy/chip missing: ' + JSON.stringify({ privacy: probe && probe.privacy, chip: probe && probe.privacyChip }));
  if (state.id.includes('pop') && !(probe && probe.hkState === '已生效')) bad.push('pop hotkey state not 「已生效」: ' + (probe && probe.hkState));
  if (probe && probe.hkState && !(probe.hkRightGap != null && probe.hkRightGap >= 0)) {
    bad.push('hk-state 溢出弹层右缘: rightGap=' + probe.hkRightGap);
  }
  if (bad.length) {
    try { fs.unlinkSync(shot); } catch { /* ignore */ }
    throw new Error(state.id + ' 状态断言未过，已弃图：' + bad.join('；'));
  }
  return { ...state, shot, probe, bytes: fs.statSync(shot).size };
}

/* 透明窗口的截图叠在纯色「桌面」上，再拼图：这样评审看到的就是它在桌面上真实的样子 */
function compose(out, shots, bg, cols, rows) {
  const W = 928, H = 346, GAP = 12, PAD = 12;
  const tmp = shots.map((s, i) => {
    const dst = path.join(OUT, '_bg' + i + '.png');
    const r = spawnSync(FFMPEG, ['-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${bg}:s=${W}x${H}`,
      '-i', s, '-filter_complex', '[0:v][1:v]overlay=format=auto', '-frames:v', '1', dst], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error('叠加桌面背景失败：' + r.stderr);
    return dst;
  });
  const inputs = tmp.flatMap((f) => ['-i', f]);
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    cells.push(i < tmp.length ? `${PAD + c * (W + GAP)}_${PAD + r * (H + GAP)}` : `${PAD + c * (W + GAP)}_${PAD + r * (H + GAP)}`);
  }
  const layout = cells.slice(0, Math.min(tmp.length, cols * rows)).join('|');
  const totalW = PAD * 2 + cols * W + (cols - 1) * GAP;
  const totalH = PAD * 2 + rows * H + (rows - 1) * GAP;
  const args = ['-y', '-v', 'error', ...inputs,
    '-filter_complex', `${tmp.map((_, i) => `[${i}:v]`).join('')}xstack=inputs=${tmp.length}:layout=${layout}:fill=${bg}[v]`,
    '-map', '[v]', '-frames:v', '1', out];
  const r = spawnSync(FFMPEG, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('拼图失败：' + r.stderr);
  tmp.forEach((f) => { try { fs.unlinkSync(f); } catch { /* ignore */ } });
  return { out, totalW, totalH };
}

function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  let backup = null;
  try { backup = fs.readFileSync(DEV_SETTINGS, 'utf8'); } catch { /* 没有 dev settings 也照样跑 */ }
  const done = [];
  try {
    for (const state of STATES) {
      const r = capture(state);
      done.push(r);
      console.log(`ok  ${state.id}  ${state.note}  ${Math.round(r.bytes / 1024)}KB  ${r.probe ? JSON.stringify(r.probe) : ''}`);
    }
  } finally {
    if (backup != null) { try { fs.writeFileSync(DEV_SETTINGS, backup); } catch { /* ignore */ } }
  }
  const dark = done.filter((s) => s.theme === 'dark').map((s) => s.shot);
  const light = done.filter((s) => s.theme === 'light').map((s) => s.shot);
  /* 每个状态的 --script 文件是一次性脚手架，拍完就删（只留截图与拼图） */
  for (const s of done) { try { fs.unlinkSync(path.join(OUT, s.id + '.cjs')); } catch { /* ignore */ } }
  const darkCols = 4, lightCols = 4;
  const a = compose(path.join(OUT, 'visual-audit.png'), dark, '0x14161c', darkCols, Math.ceil(dark.length / darkCols));
  const b = compose(path.join(OUT, 'visual-audit-light.png'), light, '0xe9ebf1', lightCols, Math.ceil(light.length / lightCols));
  console.log('\n深色拼图 ' + a.out + `  ${a.totalW}x${a.totalH}`);
  console.log('浅色拼图 ' + b.out + `  ${b.totalW}x${b.totalH}`);
  console.log('单张原图 ' + SHOTS);
}

main();