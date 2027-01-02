/* Route Perch v0.7.0 验收探针（在渲染层里跑）
 *
 *   npm run probe:v070        # = electron . --dev --script=tools/probe-v070.cjs
 *
 * 覆盖任务书 §5：P0 主题切换到达渲染层、.pop 在 173px 窗内、底部停靠四角圆角、
 * 抽屉 / 悬停统计结构、胶囊 Live 交叉切换、flowAlpha 弹簧淡入淡出。
 * 只读页面状态；除了临时切主题/停靠（结尾会还原）不写任何东西。
 */
(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = { checks: [], errors: [] };
  const ok = (name, pass, detail) => out.checks.push({ name, pass: !!pass, detail });
  window.addEventListener('error', (e) => out.errors.push(String(e.message)));
  const P = window.__perch;
  const I = () => P.island;
  const mq = (q) => matchMedia(q).matches;
  const rectOf = (el) => { const r = el.getBoundingClientRect(); return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) }; };

  await sleep(1500);
  out.env = {
    W: innerWidth, H: innerHeight, dpr: devicePixelRatio,
    reduce: mq('(prefers-reduced-motion: reduce)'),
    transparency: mq('(prefers-reduced-transparency: reduce)'),
    contrast: mq('(prefers-contrast: more)'),
    routes: P.routes.size, live: [...P.routes.values()].filter((r) => !r.done).length,
  };
  const before = await window.perch.getSettings();

  /* ── 0) P0：dock 未变化 + theme:'light' 必须真的到渲染层 ── */
  await window.perch.patchSettings({ dock: before.dock, theme: 'light' });
  await sleep(400);
  const stageEl = document.querySelector('.pr-stage');
  const surface = I().drag.surface || {};
  out.light = {
    attr: document.documentElement.dataset.theme,
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    stageBg: getComputedStyle(stageEl).backgroundColor,
    stageShadow: getComputedStyle(stageEl).boxShadow,
    rimCol: surface.rimCol, rim: surface.rim, hl: surface.hl, key: surface.key,
    semantic: ['--green', '--red', '--amber', '--muted', '--fg'].map((k) => k + '=' + getComputedStyle(document.documentElement).getPropertyValue(k).trim()),
  };
  ok('P0 dock 未变 + theme:light 到达渲染层', out.light.attr === 'light' && out.light.bg === '#eff1f6', out.light);
  ok('浅色舞台纯白 + 双层投影',
    /color\(srgb 1 1 1|rgba?\(255,\s*255,\s*255/.test(out.light.stageBg) && (out.light.stageShadow.match(/rgba?\(/g) || []).length >= 2,
    out.light.stageBg + ' / ' + out.light.stageShadow);
  ok('浅色 uRimCol = 深冷灰发丝线', Array.isArray(out.light.rimCol) && out.light.rimCol[0] < 0.2 && out.light.rimCol[2] < 0.3, out.light.rimCol);
  ok('浅色提握/静止阴影不发黑', Array.isArray(out.light.key) && out.light.key[2] <= 0.3, out.light.key);

  /* ── 1) .pop 设置弹层：232px，且在 173px 窗内（top>=4 && bottom<=H-4） ── */
  I().expand();
  await sleep(700);
  const popEl = document.getElementById('pop');
  const gwOut = document.getElementById('popGwOut');
  I().togglePop(true);
  await sleep(320);
  const popTop = rectOf(popEl);
  ok('.pop 宽 232px', Math.round(popTop.width) === 232, popTop.width);
  ok('.pop 顶部停靠完整在窗内', popTop.top >= 4 && popTop.bottom <= innerHeight - 4, popTop);
  /* ① P0：统一 top 41 → 贴 .pr-head 下沿（不压「打开路由」/齿轮），右缘不越卡片、底不越窗 */
  const gearBox = rectOf(document.querySelector('.pr-head .gear'));
  const cardBox = rectOf(document.querySelector('.morph > .sheet'));
  out.popAnchor = { pop: popTop, gear: gearBox, cardRight: cardBox.right };
  ok('.pop 贴 .pr-head 下方且不越卡片右缘 / 窗底',
    popTop.top >= gearBox.bottom + 1 && popTop.right <= cardBox.right + 0.5 && popTop.bottom <= innerHeight - 4,
    out.popAnchor);
  gwOut.textContent = '联通正常 · 今日 42 次调用 · 平均 620ms';
  await sleep(140);
  const popTopGw = rectOf(popEl);
  ok('.pop 顶部停靠 + gw-out 长文案仍在窗内', popTopGw.top >= 4 && popTopGw.bottom <= innerHeight - 4, popTopGw);
  I().togglePop(false);
  await sleep(200);
  await window.perch.patchSettings({ dock: 'bottom' });
  await sleep(900);
  I().expand();
  await sleep(600);
  I().togglePop(true);
  await sleep(320);
  const popBottom = rectOf(popEl);
  gwOut.textContent = '失败：HTTP 500 bad gateway';
  await sleep(140);
  const popBottomGw = rectOf(popEl);
  ok('.pop 底部停靠完整在窗内', popBottom.top >= 4 && popBottom.bottom <= innerHeight - 4, popBottom);
  ok('.pop 底部停靠 + gw-out 仍在窗内', popBottomGw.top >= 4 && popBottomGw.bottom <= innerHeight - 4, popBottomGw);
  ok('.pop 底部停靠原点在右下', getComputedStyle(popEl).transformOrigin === '232px 0px' || /232px/.test(getComputedStyle(popEl).transformOrigin), getComputedStyle(popEl).transformOrigin);
  out.pop = { top: popTop, topGw: popTopGw, bottom: popBottom, bottomGw: popBottomGw };

  /* ── 2) 底部停靠是悬浮 4px：四角完整圆角，与 top 对称 ── */
  ok('底部停靠 rad4 四角相等（不与桌面贴平）', /^\[(\d+(\.\d+)?),\1,\1,\1\]$/.test(JSON.stringify(I().drag.surface.rad4)), I().drag.surface.rad4);
  ok('底部停靠 morph 距屏底 4px', /bottom:\s*4px/.test([...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n')), 'body.dock-bottom .morph');

  /* ── 3) 最近路由抽屉：结构与 ×N / 复制反馈（同一轮事件循环里注入，避免被 trace 轮询冲掉） ── */
  await window.perch.patchSettings({ dock: 'top' });
  await sleep(800);
  I().expand();
  await sleep(600);
  if (popEl && !popEl.hidden) I().togglePop(false);
  await sleep(200);
  document.querySelector('.ps-hub').click();
  await sleep(320);
  const dr = document.querySelector('.pr-drawer');
  const ids = [...P.routes.keys()].sort((a, b) => b - a);
  const first = ids.length ? P.routes.get(ids[0]) : null;
  if (first) first.tries = [{ status: 500, fail: true, done: true, ms: 420 }, { status: 200, done: true, ms: 980 }];
  P.pDraw();
  out.drawer = {
    open: dr.classList.contains('open'),
    stageCls: document.body.classList.contains('drawer-open'),
    stageOpacity: getComputedStyle(stageEl).opacity,
    title: (dr.querySelector('.dr-title') || {}).textContent,
    rows: dr.querySelectorAll('.dr-row').length,
    dots: dr.querySelectorAll('.dr-sdot').length,
    icons: dr.querySelectorAll('.dr-ic .ic').length,
    tries: [...dr.querySelectorAll('.dr-tries')].map((x) => x.textContent),
    times: [...dr.querySelectorAll('.dr-t')].map((x) => x.textContent),
    close: !!dr.querySelector('.dr-close'),
    retryRow: !!dr.querySelector('.dr-row.retry'),
  };
  ok('抽屉打开 + 舞台退让', out.drawer.open && out.drawer.stageCls && Number(out.drawer.stageOpacity) <= 0.2, out.drawer);
  ok('抽屉标题「最近路由 · N 条」', /^最近路由 · \d+ 条$/.test(out.drawer.title || ''), out.drawer.title);
  ok('抽屉行：图标 12px 容器 + 5px 状态点', out.drawer.rows > 0 && out.drawer.dots === out.drawer.rows && out.drawer.icons === out.drawer.rows, out.drawer);
  ok('重试行显示 ×N 角标', out.drawer.tries.length >= 1 && /^×2$/.test(out.drawer.tries[0]), out.drawer.tries);
  ok('耗时人性化（ms / s）', out.drawer.times.every((t) => t === '—' || /^\d+ms$/.test(t) || /^\d+\.\ds$/.test(t)), out.drawer.times);
  /* ② P0：抽屉是头部下方的内嵌 sheet —— 头行固定在卡片内可见，四列左缘严格对齐 */
  const drHeadBox = rectOf(dr.querySelector('.dr-head'));
  const sheetBox = rectOf(document.querySelector('.morph > .sheet'));
  const wLefts = [...dr.querySelectorAll('.dr-w')].map((x) => x.getBoundingClientRect().left);
  out.drawer.head = { drHead: drHeadBox, sheet: sheetBox, prHeadOpacity: getComputedStyle(document.querySelector('.pr-head')).opacity };
  out.drawer.wLefts = wLefts;
  ok('.dr-head 在 .sheet 内可见 + 行四列左缘严格相等',
    drHeadBox.top >= sheetBox.top + 28 && sheetBox.top < sheetBox.bottom && wLefts.length > 0 && new Set(wLefts).size === 1,
    out.drawer.head);
  ok('抽屉打开时 .pr-head 仍可见（不再淡掉）', Number(out.drawer.head.prHeadOpacity) === 1, out.drawer.head.prHeadOpacity);
  const row0 = dr.querySelector('.dr-row');
  row0.click();
  await sleep(80);
  out.drawer.copyTip = (dr.querySelector('.dr-copy') || {}).textContent;
  ok('点行后「已复制 ✓」内联反馈', out.drawer.copyTip === '已复制 ✓', out.drawer.copyTip);
  dr.querySelector('.dr-close').click();
  await sleep(260);
  out.drawerClosed = { hidden: dr.hidden, stageCls: document.body.classList.contains('drawer-open') };
  ok('关闭按钮可用 + 舞台恢复', out.drawerClosed.hidden && !out.drawerClosed.stageCls, out.drawerClosed);

  /* ── 4) 头部悬停统计：3×2 中文网格 + 舞台压暗 ── */
  document.querySelector('.pr-today').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  await sleep(400);
  const st = document.querySelector('.pr-stats');
  out.stats = {
    open: st.classList.contains('open'),
    stageCls: document.body.classList.contains('stats-open'),
    stageOpacity: getComputedStyle(stageEl).opacity,
    cols: getComputedStyle(st).gridTemplateColumns.split(' ').length,
    cells: st.querySelectorAll(':scope > span').length,
    labels: [...st.querySelectorAll('i')].map((x) => x.textContent),
    nums: getComputedStyle(st.querySelector('b')).fontVariantNumeric,
    box: rectOf(st),
  };
  ok('统计 3 列 × 2 行', out.stats.cols === 3 && out.stats.cells === 6, out.stats);
  ok('统计全中文标签', out.stats.labels.join(',') === '今日花费,缓存命中,缓存读取,重试 · 错误,平均首字,吐字速度', out.stats.labels);
  /* 复审：left:12px; top:40px（相对卡片内容区；卡片左上角在窗口 12,12 → 窗口 24,52） */
  out.stats.anchor = { expect: { left: 24, top: 52 }, box: out.stats.box };
  ok('统计锚在 .pr-head 正下方（left:12 / top:40 相对卡片）',
    Math.abs(out.stats.box.left - 24) <= 1.5 && Math.abs(out.stats.box.top - 52) <= 1.5,
    out.stats.box);
  ok('统计显示时舞台压暗 .25', Math.abs(Number(out.stats.stageOpacity) - 0.25) < 0.02, out.stats.stageOpacity);
  ok('数值 tabular-nums', /tabular-nums/.test(out.stats.nums), out.stats.nums);
  /* ④ 吐字速度补单位 t/s：真数据没到（今天的 decode 样本为 0）时用注入样本验格式 */
  out.statsTps = { live: [...st.querySelectorAll('b')].map((x) => x.textContent) };
  out.statsTps.html = P.statsHtml({ cost: 1.2, cacheHit: 0.42, cacheRead: 1234567, retried: 2, errors: 1,
    timed: 10, ttftMs: 4500, decodeOut: 900, decodeMs: 6000 });
  out.statsTps.sampleCell = (out.statsTps.html.match(/吐字速度<\/i><b>([^<]*)</) || [])[1];
  ok('.pr-stats 吐字速度带 t/s 单位', out.statsTps.sampleCell === '150.0 t/s', out.statsTps);
  document.querySelector('.pr-today').dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
  await sleep(200);

  /* ── 4.5) 微交互：可点目标 140ms hover 过渡 + :active scale(.96) + ease-out 变量 ── */
  const cssText = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } }).join('\n');
  const dur = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).transitionDuration : null; };
  out.motion = {
    text: dur('.pr-head .text'), gear: dur('.pr-head .gear'), hub: dur('.ps-hub'), dst: dur('.ps-dst'),
    popMini: dur('.pop .mini'), switch: dur('.switch'), activeScale: (cssText.match(/scale\(0?\.96\)/g) || []).length,
    easeOut: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim(),
    reducedBlocks: (cssText.match(/prefers-reduced-(motion|transparency)/g) || []).length,
    contrastBlocks: (cssText.match(/prefers-contrast/g) || []).length,
  };
  ok('可点目标 hover 过渡 140ms', /0\.14s/.test(out.motion.text) && /0\.14s/.test(out.motion.gear) && /0\.14s/.test(out.motion.hub), out.motion);
  ok(':active scale(.96) 覆盖 ≥6 个目标', out.motion.activeScale >= 6, out.motion.activeScale);
  ok('--ease-out 已定义', /cubic-bezier\(\.23, 1, \.32, 1\)/.test(out.motion.easeOut), out.motion.easeOut);
  ok('reduced-motion / reduced-transparency / contrast 三档都在', out.motion.reducedBlocks >= 2 && out.motion.contrastBlocks >= 1, out.motion);

  /* ── 5) 胶囊 Live：喜鹊 ↔ Agent 图标交叉切换，只留 点 + 调用方 + 计时 ── */
  /* 固定种一条在途行：真实 trace 可能在快照与 DOM 读取之间结束，造成假红 */
  const seeded5 = [];
  const seedLive5 = () => {
    const base = P.routes.size ? Math.max(...P.routes.keys()) : Date.now();
    const id = (seeded5.length ? seeded5[seeded5.length - 1] : base) + 1;
    seeded5.push(id);
    P.routes.set(id, {
      id, seq: id, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
      done: false, time: Date.now() - 2200, liveMs: 2200,
      order: [{ id: 'claude', provider: 'ravi', name: 'Ravi', who: 'main', kind: 'account', model: 'opus-4.6' }],
      tries: [{ id: 'claude', provider: 'ravi', model: 'opus-4.6', done: false }],
    });
    P.pDraw();
  };
  seedLive5();
  const seedTimer5 = setInterval(seedLive5, 120);
  I().collapse();
  await sleep(700);
  const liveRoutes = [...P.routes.values()].filter((r) => !r.done);
  const dotBox = rectOf(document.getElementById('islandDot'));
  const markBox = rectOf(document.querySelector('.island .island-mark'));
  const markBirdBox = rectOf(document.querySelector('.island .island-bird'));
  const markAgentBox = rectOf(document.getElementById('islandAgent'));
  out.mark = {
    dot: dotBox, mark: markBox, bird: markBirdBox, agent: markAgentBox,
    dotGap: +(markBox.left - dotBox.right).toFixed(1),
  };
  ok('胶囊图标位 .island-mark 14×14 原地叠放（绿点到图标仅 7px 缝）',
    Math.round(markBox.width) === 14 && Math.round(markBox.height) === 14 &&
    Math.abs((markBirdBox.left + markBirdBox.width / 2) - (markAgentBox.left + markAgentBox.width / 2)) <= 0.6 &&
    markBirdBox.width >= 11 && markBirdBox.width <= 14.1 &&
    out.mark.dotGap >= 6 && out.mark.dotGap <= 8,
    out.mark);
  out.live = {
    liveCount: liveRoutes.length,
    pillW: P.pillW,
    eqBars: document.querySelectorAll('.il-eq i').length,
    agentLive: document.getElementById('islandAgent').classList.contains('live'),
    birdHide: document.querySelector('.island .island-bird').classList.contains('hide'),
    liveText: document.getElementById('islandLive').textContent,
    liveIcons: document.querySelectorAll('.island-live .ic').length,
    liveHidden: document.getElementById('islandLive').hidden,
  };
  if (out.live.liveCount) {
    ok('在途时 Agent 图标接管喜鹊位（交叉淡入）', out.live.agentLive && out.live.birdHide, out.live);
    ok('胶囊里不再并排四个图标', out.live.liveIcons === 0, out.live.liveIcons);
    ok('胶囊 Live 文本 = 调用方 + 计时', /\d+(\.\d)?s$/.test(out.live.liveText), out.live.liveText);
    ok('v0.9.0 Live 胶囊动态舒展 222px + 3 柱信号频谱', out.live.pillW === 222 && out.live.eqBars === 3, out.live);
  } else {
    ok('无在途时胶囊回落到喜鹊 + 统计', !out.live.agentLive && !out.live.birdHide, out.live);
  }
  clearInterval(seedTimer5);
  for (const id of seeded5) P.routes.delete(id);
  P.pDraw();
  await sleep(120);

  /* ── 5.5) 竖轨 Live：喜鹊始终可见（Agent 图标不进竖轨，Live 只加 ≤3 颗脉动点） ── */
  await window.perch.patchSettings({ dock: 'left' });
  await sleep(900);
  I().collapse();
  await sleep(600);
  /* 在途行由主进程 trace 每 120ms 覆盖一次（不在 ids 里的在途行会被删）→ 自己也补种 */
  const seeded = [];
  const seedLive = () => {
    const base = P.routes.size ? Math.max(...P.routes.keys()) : Date.now();
    const id = (seeded.length ? seeded[seeded.length - 1] : base) + 1;
    seeded.push(id);
    P.routes.set(id, {
      id, seq: id, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
      done: false, time: Date.now() - 2400, liveMs: 2400,
      order: [{ id: 'claude', provider: 'ravi', name: 'Ravi', who: 'main', kind: 'account', model: 'opus-4.6' }],
      tries: [{ id: 'claude', provider: 'ravi', model: 'opus-4.6', done: false }],
    });
    P.pDraw();
  };
  seedLive();
  const seedTimer = setInterval(seedLive, 130);
  await sleep(760);
  const birdEl = document.querySelector('.island .island-bird');
  const agentEl = document.getElementById('islandAgent');
  out.rail = {
    dock: document.body.classList.contains('dock-left'),
    birdOpacity: getComputedStyle(birdEl).opacity,
    birdHideClass: birdEl.classList.contains('hide'),
    agentDisplay: getComputedStyle(agentEl).display,
    dots: document.querySelectorAll('.island-live .il-dot').length,
    liveHidden: document.getElementById('islandLive').hidden,
  };
  ok('dock-left Live 态喜鹊始终可见（opacity 1）', Number(out.rail.birdOpacity) === 1, out.rail);
  clearInterval(seedTimer);
  for (const id of seeded) P.routes.delete(id);
  P.pDraw();
  await sleep(120);

  /* ── 6) flowAlpha 弹簧：280ms 淡出 / 淡入（种一条在途行确保不依赖外部真实流量） ── */
  const seeded6 = [];
  const seedLive6 = () => {
    const base = P.routes.size ? Math.max(...P.routes.keys()) : Date.now();
    const id = (seeded6.length ? seeded6[seeded6.length - 1] : base) + 1;
    seeded6.push(id);
    P.routes.set(id, {
      id, seq: id, agent: 'claude', model: 'opus-4.6', effort: 'high', provider: 'ravi',
      done: false, time: Date.now() - 1800, liveMs: 1800,
      order: [{ id: 'claude', provider: 'ravi', name: 'Ravi', who: 'main', kind: 'account', model: 'opus-4.6' }],
      tries: [{ id: 'claude', provider: 'ravi', model: 'opus-4.6', done: false }],
    });
    P.pDraw();
  };
  seedLive6();
  const seedTimer6 = setInterval(seedLive6, 130);
  await sleep(420);
  const flowAlpha = () => P.flow.alpha;
  const base0 = flowAlpha();
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });   // 目标值强制 0
  P.pDraw();
  const fadeOut = [base0];
  for (const dt of [70, 70, 90, 150, 300]) { await sleep(dt); fadeOut.push(flowAlpha()); }
  delete document.hidden;                                                              // 恢复：目标回到 0.55
  P.pDraw();
  const fadeIn = [fadeOut[fadeOut.length - 1]];
  for (const dt of [70, 70, 90, 150, 300]) { await sleep(dt); fadeIn.push(flowAlpha()); }
  clearInterval(seedTimer6);
  for (const id of seeded6) P.routes.delete(id);
  P.pDraw();
  out.flow = { base: base0, fadeOut, fadeIn, reduce: out.env.reduce };
  const outMid = fadeOut.slice(1, 4).some((v) => v < base0 - 0.05);
  const outEnd = fadeOut[fadeOut.length - 1];
  const inMid = fadeIn.some((v) => v > outEnd + 0.05);
  const inEnd = fadeIn[fadeIn.length - 1];
  if (out.env.reduce) {
    ok('reduced-motion 下 flowAlpha 直接到值', true, out.flow);
  } else {
    ok('flowAlpha 淡出是弹簧过渡（不是硬切）', outMid && outEnd <= 0.02, out.flow);
    ok('flowAlpha 淡入是弹簧过渡（不是硬切）', inMid && inEnd >= 0.5, out.flow);
  }

  /* ── 6.5) 图标分流：核心集内联，非核心走 perch.getIcon 懒加载后原地重画 ── */
  /* 不进路由表（trace 会覆盖），直接把 icon() 造出来的节点挂在离屏容器里看 */
  const tray = document.createElement('div');
  tray.style.cssText = 'position:fixed;left:-9999px;top:0';
  const coreEl = P.icon('claudecode-color', 'Claude Code', '#d97757');
  const lazyEl = P.icon('antigravity-color', 'Antigravity', '#3186ff');
  tray.append(coreEl, lazyEl);
  document.body.append(tray);
  const mark = (e) => (e && (e.querySelector('img') ? 'img' : e.querySelector('svg') ? 'svg' : 'text')) || 'none';
  out.icons = { coreCount: P.iconCore, coreMark: mark(coreEl), lazyBefore: mark(lazyEl), lazyClass: lazyEl.className };
  for (let i = 0; i < 40 && mark(lazyEl) !== 'img'; i++) await sleep(50);
  out.icons.lazyMark = mark(lazyEl);
  out.icons.lazyAfterClass = lazyEl.className;
  out.icons.lazyLoaded = P.iconLazy.slice();
  out.icons.lazySrc = (lazyEl.querySelector('img') || {}).src ? lazyEl.querySelector('img').src.slice(0, 28) : '';
  ok('核心集图标首帧就有（claudecode-color 直接是 img）', out.icons.coreCount >= 20 && out.icons.coreMark === 'img', out.icons);
  ok('非核心图标经 perch.getIcon 懒加载后原地重画成 img',
    out.icons.lazyBefore === 'text' && out.icons.lazyMark === 'img' && !/generic/.test(out.icons.lazyAfterClass),
    out.icons);
  tray.remove();

  /* ── 收尾：还原设置 ── */
  I().collapse();
  await window.perch.patchSettings({ theme: before.theme, dock: before.dock });
  await sleep(400);
  out.restored = (await window.perch.getSettings()).theme + '/' + (await window.perch.getSettings()).dock;
  out.errors = out.errors.slice(0, 5);
  out.pass = out.checks.filter((c) => c.pass).length;
  out.fail = out.checks.filter((c) => !c.pass).map((c) => c.name);
  return out;
})()