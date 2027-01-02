/* Route Perch — the magpie tray panel's Routing block (yetone/magpie v0.1.6963),
   lifted out into its own window.
   This is a port of the tray panel's Routing tab from
   internal/gui/assets/plugins/routing/client.js: the stage (pStage), its draw
   (pDraw), its wires (pLayout/pPut), its flights (pFly/pTick/pPlay), the seat
   naming (pSeat) and the colour rule (hueOf/hues). Same DOM, same classes,
   same timings — the CSS in styles.css is magpie's own. */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  if (/^Win/.test(navigator.platform)) document.documentElement.classList.add('win');
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text instanceof Node) e.append(text);
    else if (text !== undefined) e.textContent = text;
    return e;
  };
  const setAttr = (e, k, v) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
  const svgEl = (tag) => document.createElementNS(NS, tag);

  /* ── bird symbol (#bird, from index.html of magpie) ── */
  const birdPath = $('bird');
  if (birdPath && window.BIRD_PATH) birdPath.setAttribute('d', window.BIRD_PATH);

  /* ── agents: id → { name, icon } (internal/agent) ── */
  const AGENTS = window.MAGPIE_AGENTS || {};
  const agentOf = (id) => AGENTS[id] || null;
  const agentName = (id) => agentOf(id)?.name || (id && id !== 'other' ? id : '你的 Agent');

  /* ── icons ──────────────────────────────────────────────────────────────
     ui/icon-core.json holds the ~20 marks that appear all the time (one small
     fetch at startup). The other 220+ live in assets/icons/ and are pulled on
     demand: window.perch.getIcon(name) → main reads assets/icons/<name>.{svg,png}
     with the same lib/icons.cjs rule the build uses. Unknown names fall back to
     the coloured first-letter badge (no request, no placeholder flicker). */
  const ICON_NAME_RE = /^[a-z0-9._-]{1,80}$/i;
  const ICON_CORE = {};      // filled by the startup fetch
  const ICON_LAZY = {};      // name -> entry, filled by getIcon
  const iconAsked = new Set();
  let iconCoreReady = false;
  const iconOf = (name) => (name && (ICON_CORE[name] || ICON_LAZY[name])) || null;
  function paintIcon(e, name) {
    const d = iconOf(name);
    if (!d) return false;
    e.classList.remove('generic', 'ic-badge');
    e.style.removeProperty('--agent');
    e.replaceChildren();
    if (d.kind === 'img') {
      const img = el('img');
      img.src = d.src; img.alt = ''; img.draggable = false;
      e.append(img);
    } else {
      e.innerHTML = d.svg;
    }
    return true;
  }
  /* repaint every live element that shows this icon (stage node / island / drawer row) */
  function repaintIcon(name) {
    for (const e of document.querySelectorAll('[data-icon="' + name + '"]')) paintIcon(e, name);
  }
  function askIcon(name) {
    if (!iconCoreReady || !name || iconAsked.has(name) || !ICON_NAME_RE.test(name)) return;
    if (!window.perch || typeof window.perch.getIcon !== 'function') return;
    iconAsked.add(name);
    window.perch.getIcon(name).then((d) => {
      /* null = no such asset (first-letter badge is correct); anything else must
         look like an entry, otherwise a broken IPC payload would blank the icon */
      if (!d || (d.kind !== 'img' && d.kind !== 'svg')) return;
      ICON_LAZY[name] = d;
      repaintIcon(name);
    }).catch(() => { /* IPC hiccup: keep the badge */ });
  }
  function icon(name, label, color) {
    const e = el('span', 'ic');
    e.dataset.icon = name || '';
    if (paintIcon(e, name)) return e;
    /* 未知/未取到的 Agent：彩色首字母微徽章（比默认立方体更像「有身份」），
       同时向后取一次图标，拿到后原地重画（不用整块重渲染） */
    const text = String(label || name || '?').trim().charAt(0).toUpperCase() || '?';
    e.classList.add('generic', 'ic-badge');
    if (color) e.style.setProperty('--agent', color);
    e.textContent = text;
    askIcon(name);
    return e;
  }

  /* ── colours: 12 hues, none red (red is failure) ── */
  const PALETTE = ['#d97757', '#bd8638', '#a59234', '#849e4a', '#5aa66c', '#25a98f', '#00a6b0', '#2e9fc9', '#5e95d7', '#858ad7', '#a47fca', '#bb77b1'];
  const HUES = {
    claude: 0, codex: 9, gemini: 7, copilot: 10, cursor: 5, opencode: 2, crush: 11, goose: 3, pi: 4, omp: 11, omo: 10, dsh: 6,
    commandcode: 1, mimocode: 8, deveco: 7,
  };
  const given = new Map(); // agent → its colour
  function hueOf(id, near) {
    let c = given.get(id);
    if (c && !near?.has(c)) return c;
    let h = HUES[id];
    if (h == null) { h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; }
    const had = new Set(given.values()), from = (k) => PALETTE[(h + k) % PALETTE.length];
    const ks = [...PALETTE.keys()];
    c = from(ks.find((k) => !had.has(from(k)) && !near?.has(from(k))) ?? ks.find((k) => !near?.has(from(k))) ?? 0);
    given.set(id, c);
    return c;
  }
  function hues(ids) {
    const near = new Set();
    for (const id of ids) near.add(hueOf(id, near));
  }

  /* ── trace helpers (client.js) ── */
  const seat = (x) => x.id + '\u0000' + (x.model || '') + (x.fixed ? ':' + x.fixed : '');
  const tried = (r, tr) => r.order.find((x) => seat(x) === seat(tr))
    || r.order.find((x) => x.id === tr.id && (x.model || '') === (tr.model || ''))
    || r.order.find((x) => x.id === tr.id);
  const tryOk = (tr) => tr.status < 400 && !tr.fail;
  const whoShown = (w) => w.who || '';
  const srcOf = (r) => (r.callerKey ? r.agent + '\u0001' + r.callerKey : r.agent)
    + (r.client ? '\u0002' + (r.clientFwd ? '\u0003' + r.clientFwd : r.client) : '')
    + (r.agentHost ? '\u0004' + r.agentHost : '');
  function whoName(r) {
    const k = r.callerKey && r.callerKeyName;
    const ag = r.agentHost ? `${agentName(r.agentHost)} · ${agentName(r.agent)}` : agentOf(r.agent)?.name;
    if (!k) return ag || agentName(r.agent);
    return ag && ag !== k ? `${ag} · ${k}` : k;
  }
  const whoText = (r) => whoName(r);
  const computerOf = (r) => r.clientFwd ? `${r.clientFwd} via ${r.clientName || r.client}` : r.client ? (r.clientName || r.client) : '';
  const nodeComputer = (r) => r.clientFwd || computerOf(r);
  const foldersOf = (rs) => [...new Set(rs.map((r) => r.folder).filter(Boolean))];
  function callerLines(r) {
    const c = [whoName(r), computerOf(r)].filter(Boolean).join(' · '), a = agentName(r.agent);
    return [...(r.agentHost || c === a || c.startsWith(a + ' · ') ? [c] : [c, a]), ...(r.clientFwd ? [] : r.client && r.clientName ? [r.client] : [])];
  }

  /* ── panel state (client.js poll) ── */
  const routes = new Map();
  let seq = 0, loaded = false, offMsg = '';
  let today = null, headSig = '';
  let pStale = false;
  /* v0.8.0：窗口是否「在视线内」（onSight 同步；Electron backgroundThrottling:false，
     win.hide() 不会改 document.hidden，所以不能只靠 visibilitychange） */
  let inSight = true;
  const hiddenNow = () => !inSight || document.hidden;
  /* U3 隐私遮罩：账号 / 邮箱 / 本地路径脱敏（设置里持久化，托盘同名开关） */
  let privacyOn = false;
  const maskAcct = (s) => (privacyOn && s ? window.Shared.maskAccount(s) : (s || ''));
  function maskLine(s, r) {
    if (!privacyOn) return s;
    let out = String(s == null ? '' : s);
    for (const v of [r && r.callerKeyName, r && r.clientName, r && r.clientFwd]) {
      if (v && typeof v === 'string' && v.length > 1) out = out.split(v).join(window.Shared.maskAccount(v));
    }
    return out;
  }

  const pBox = $('panelRouting');
  document.body.dataset.ptab = 'routing';

  const still = () => document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pShown = () => pBox && document.body.dataset.ptab === 'routing';
  const anyLive = () => loaded && [...routes.values()].some((r) => !r.done);
  function liveDots() {
    const on = anyLive();
    for (const d of document.querySelectorAll('.rt-livedot')) d.classList.toggle('on', on);
  }

  /* ── the stage (pStage) ── */
  const P_SIDE = 3;
  const pStage = el('div', 'pr-stage');
  const pWires = svgEl('svg'), pSky = svgEl('svg');
  pWires.setAttribute('class', 'ps-wires');
  pSky.setAttribute('class', 'ps-sky');
  /* v0.9.0：双层光缆组 —— 底层环境光晕轨始终在表层纤细光芯之下 */
  const pGlowLayer = svgEl('g'), pCoreLayer = svgEl('g');
  pWires.append(pGlowLayer, pCoreLayer);
  const pFrom = el('div', 'ps-col ps-from'), pTo = el('div', 'ps-col ps-to'), pHub = el('div', 'ps-hub');
  pHub.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><use href="#bird"/></svg>';
  pHub.title = '点击查看最近路由';
  pHub.setAttribute('aria-label', '最近路由');
  pHub.setAttribute('role', 'button');
  pHub.tabIndex = 0;   // ⑯ 键盘可达
  pStage.append(pWires, pFrom, pHub, pTo, pSky);
  /* v0.8.0：喜鹊圆核/芯片可键盘聚焦（role=button），舞台不能再 aria-hidden */
  pStage.removeAttribute('aria-hidden');
  let pAg = [], pDst = [];
  const pNodes = new Map();     // "a:<agent>" / "d:<provider>" → { node, wire, glow, lit, sig, hitCls }
  const pPlays = new Set();     // the requests flying
  let pTrips = [], pWait = [], pRaf = 0;
  const pAt = new Map();        // pkt → { n, back }
  let pHubCenter = { x: 0, y: 0 };

  /* v0.9.0：抵达微环涟漪（仅在可见且未开减弱动效时触发，440ms 后自动清理零泄漏） */
  function spawnRipple(x, y, color) {
    if (still() || hiddenNow() || !pShown() || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const c = svgEl('circle');
    c.setAttribute('class', 'ps-ripple');
    c.setAttribute('cx', x.toFixed(1));
    c.setAttribute('cy', y.toFixed(1));
    c.setAttribute('r', '5.5');
    if (color) c.style.setProperty('--rip', color);
    pSky.appendChild(c);
    setTimeout(() => c.remove(), 440);
  }
  function pulseChip(n, cls) {
    if (!n || still() || hiddenNow()) return;
    if (n.hitTimer) clearTimeout(n.hitTimer);
    if (n.hitCls) n.node.classList.remove(n.hitCls);
    n.hitCls = cls;
    n.node.classList.add(cls);
    n.hitTimer = setTimeout(() => {
      n.hitTimer = 0;
      n.node.classList.remove(cls);
      if (n.hitCls === cls) n.hitCls = '';
    }, 380);
  }

  function pSeat(r, tr) {
    const w = tr && tried(r, tr);
    if (!w) return { key: r.provider || '?', name: r.provider || '?', sub: '' };
    const sub = w.kind === 'provider' ? '' : whoShown(w) || '';
    return { key: w.provider || r.provider || '?', name: w.name || w.provider, sub };
  }
  function pPlace(had, want) {
    const out = had.map((k) => want.includes(k) ? k : null);
    for (const k of want) if (!out.includes(k)) { const i = out.indexOf(null); if (i >= 0) out[i] = k; else out.push(k); }
    return out.filter(Boolean).slice(0, P_SIDE);
  }
  function prKids(box, nodes) {
    nodes.forEach((n, i) => { if (box.childNodes[i] !== n) box.insertBefore(n, box.childNodes[i] || null); });
    while (box.childNodes.length > nodes.length) box.lastChild.remove();
  }
  function morphRow(old, neu) {
    if (old.nodeName !== neu.nodeName || (old.nodeType !== 1 && old.nodeType !== 3)) { old.replaceWith(neu); return; }
    if (old.nodeType === 3) { if (old.data !== neu.data) old.data = neu.data; return; }
    for (const a of [...old.attributes]) if (!neu.hasAttribute(a.name)) old.removeAttribute(a.name);
    for (const a of neu.attributes) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
    const was = [...old.childNodes], kids = [...neu.childNodes];
    kids.forEach((k, i) => { if (i < was.length) morphRow(was[i], k); else old.append(k); });
    for (let i = kids.length; i < was.length; i++) was[i].remove();
  }

  function pDraw() {
    if (!pBox) return;
    /* v0.8.0：收起态（灵动岛胶囊）或窗口不可见时不重建舞台 DOM——只维护胶囊 Live 与在途流光，
       展开瞬间 / 重新可见时由 pStale 触发补绘（收起时每来一条 trace 重建整棵舞台是浪费） */
    if (hiddenNow() || (islandMode && !expanded)) {
      pStale = true;
      renderIslandLive();
      ensureFlow();
      return;
    }
    if (!pStage.isConnected) return;
    pStale = false;
    const recent = [...routes.values()].sort((a, b) => b.id - a.id);
    const flying = recent.filter((r) => pPlays.has(r.id));
    const ags = [], dst = new Map(); // seat key → { name, sub, how }
    const byOf = new Map(); // a caller (srcOf) → its latest request
    for (const r of recent) if (!byOf.has(srcOf(r))) byOf.set(srcOf(r), r);
    for (const r of flying) {
      if (!ags.includes(srcOf(r))) ags.push(srcOf(r));
      for (const tr of r.tries) { const s = pSeat(r, tr); if (!dst.has(s.key)) dst.set(s.key, s); }
    }
    for (const r of recent) {
      if (ags.length < P_SIDE && !ags.includes(srcOf(r))) ags.push(srcOf(r));
      const tr = r.tries[r.tries.length - 1];
      if (tr) { const s = pSeat(r, tr); if (!dst.has(s.key) && dst.size < P_SIDE) dst.set(s.key, s); }
    }
    // each provider on the stage names the account its latest try went to, and says how that went
    for (const r of recent) {
      for (const x of r.tries.slice().reverse()) {
        const s = pSeat(r, x), d = dst.get(s.key);
        if (d && !d.how) { d.how = !x.done ? 'wait' : tryOk(x) ? 'ok' : 'bad'; d.sub = s.sub; }
      }
    }
    pAg = pPlace(pAg, ags.slice(0, P_SIDE));
    hues(pAg);
    pDst = pPlace(pDst, [...dst.keys()].slice(0, P_SIDE));
    const keep = new Set();
    const fill = (node, kids) => { if (kids.length !== node.childNodes.length || kids.some((k, i) => !k.isEqualNode(node.childNodes[i]))) node.replaceChildren(...kids); };
    prKids(pFrom, pAg.map((id) => {
      const n = pNode('a:' + id);
      keep.add('a:' + id);
      const r = byOf.get(id), ag = agentOf(r.agent);
      const agCls = 'ps-node ps-ag' + (n.lit > 0 ? ' live' : '');
      if (n.node.className !== agCls) n.node.className = agCls;
      const col = hueOf(id);
      n.node.style.setProperty('--agent', col);
      n.wire.style.setProperty('--agent', col);
      n.glow.style.setProperty('--agent', col);
      const comp = nodeComputer(r);
      const titleLines = [...callerLines(r), ...foldersOf(recent.filter((x) => srcOf(x) === id).slice(0, 20).reverse()).map((f) => '文件夹: ' + f)];
      /* U3：隐私遮罩下，title 里的账号名与本地文件夹路径全部脱敏 */
      const title = (privacyOn
        ? titleLines.map((s) => (s.startsWith('文件夹: ') ? '文件夹: ' + window.Shared.maskAccount(s.slice(4)) : maskLine(s, r)))
        : titleLines).join('\n');
      /* v0.8.0：签名没变就不重建芯片（保住已加载的 <img data:...> 与已懒加载的图标） */
      const sig = [ag?.icon || '', whoText(r), comp, col, title].join('\u0001');
      if (n.sig !== sig) {
        n.sig = sig;
        const nm = el('span', 'ps-name', whoText(r));
        if (comp) nm.append(el('small', '', comp));
        fill(n.node, [icon(ag?.icon, whoText(r), col), nm]);
        setAttr(n.node, 'title', title);
      }
      return n.node;
    }));
    prKids(pTo, pDst.map((k) => {
      const n = pNode('d:' + k), d = dst.get(k);
      keep.add('d:' + k);
      /* 账号配额微条：有数据才画（2px，<15% 琥珀、耗尽红、账号报错灰） */
      const q = quotaFor(d.key, d.sub);
      const cls = 'ps-node ps-dst ' + (d.how || 'ok')
        + (n.lit > 0 ? ' live' : '')
        + (n.hitCls ? ' ' + n.hitCls : '')
        + (q ? (q.err ? ' q-err' : ' q-on' + (q.ratio > 0 && q.ratio < 0.15 ? ' q-low' : '') + (q.ratio <= 0 ? ' q-out' : '')) : '');
      if (n.node.className !== cls) n.node.className = cls;
      if (q && !q.err) n.node.style.setProperty('--q', q.ratio.toFixed(3));
      else if (n.node.style.getPropertyValue('--q')) n.node.style.removeProperty('--q');
      /* U3：账号副标在隐私遮罩下脱敏（title 与副标同一个显示值） */
      const subShown = d.sub ? maskAcct(d.sub) : '';
      const title = quotaTitle({ name: d.name, sub: subShown }, q);
      const qKey = q ? (q.err ? 'e:' + (q.error || '') : q.ratio.toFixed(3) + '|' + (q.display || '') + '|' + (q.resetsAt || '') + '|' + (q.plan || '') + '|' + (q.windowName || '')) : '-';
      const sig = [d.name, subShown, d.how || 'ok', qKey, title].join('\u0001');
      if (n.sig !== sig) {
        n.sig = sig;
        const name = el('span', 'ps-name');
        name.append(el('span', 'ps-of', d.name));
        if (subShown) name.append(el('small', '', subShown));
        fill(n.node, [el('i'), name]);
        setAttr(n.node, 'title', title);
      }
      return n.node;
    }));
    for (const [k, n] of pNodes) if (!keep.has(k)) {
      if (n.hitTimer) clearTimeout(n.hitTimer);
      n.wire.remove();
      n.glow.remove();
      pNodes.delete(k);
    }
    const hubBusy = pPlays.size > 0;
    pHub.classList.toggle('busy', hubBusy);
    if (hubBusy && flying.length) pHub.style.setProperty('--hub-agent', hueOf(srcOf(flying[0])));
    pLayout();
    renderIslandLive();
    ensureFlow();
    if (!prDrawer.hidden) paintDrawer();
  }
  function pNode(k) {
    let n = pNodes.get(k);
    if (!n) {
      const glow = svgEl('path');
      glow.setAttribute('class', k[0] === 'a' ? 'ps-wire-glow' : 'ps-wire-glow ps-out');
      pGlowLayer.appendChild(glow);
      const wire = svgEl('path');
      wire.setAttribute('class', k[0] === 'a' ? 'ps-wire' : 'ps-wire ps-out');
      pCoreLayer.appendChild(wire);
      n = { node: el('div'), wire, glow, lit: 0, sig: '', hitCls: '', hitTimer: 0 };
      n.node.tabIndex = 0;
      n.node.setAttribute('role', 'button');
      /* v0.7.0：点芯片复制该 Agent / 账号的最新路由摘要；v0.8.0 ⑯ 键盘 Enter/Space 同样可触发 */
      const copySeat = () => {
        const isAg = k[0] === 'a';
        const key = isAg ? k.slice(2) : k.slice(2);
        const recent = [...routes.values()].sort((a, b) => b.id - a.id);
        const r = recent.find((x) => {
          if (isAg) return srcOf(x) === key;
          const tr = x.tries[x.tries.length - 1];
          return tr && pSeat(x, tr).key === key;
        });
        if (!r) return;
        const tr = r.tries[r.tries.length - 1];
        const seatOf = tr ? pSeat(r, tr) : null;
        /* 隐私遮罩下复制到剪贴板的账号与错误里的邮箱/路径也脱敏（盲审 P2-6） */
        const text = [
          isAg ? whoText(r) : [seatOf && seatOf.name, seatOf && seatOf.sub ? maskAcct(seatOf.sub) : ''].filter(Boolean).join(' · '),
          [r.model, r.effort].filter(Boolean).join('/'),
          r.provider, r.ms ? fmtMs(r.ms) : '',
          r.error ? (privacyOn ? window.Shared.maskText(r.error) : r.error) : '',
        ].filter(Boolean).join(' | ');
        copyText(text);
      };
      n.node.addEventListener('click', (e) => { e.stopPropagation(); copySeat(); });
      n.node.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); e.stopPropagation();
        copySeat();
      });
      pNodes.set(k, n);
    }
    return n;
  }
  // the wires from each agent into magpie, and out of it to each account
  let pLayoutSig = '';
  function pLayout() {
    const sw = pStage.offsetWidth, sh = pStage.offsetHeight;
    if (!sw || !sh) return;
    const r = pStage.getBoundingClientRect();
    if (!r.width) return;
    /* v0.8.0：展开动画把 .sheet 缩放（veil.s < 1）时 getBoundingClientRect 全是缩放后的坐标，
       直接拿去写 SVG 会让连线和节点错位。用 offsetWidth（不受 transform 影响）算 scale，
       坐标统一还原到未缩放舞台坐标系。 */
    const scale = r.width / sw || 1;
    /* 每条 trace 都同步量一遍所有节点的 getBoundingClientRect 会强制回流。
       舞台尺寸 / 有序节点键 / 实际文本内容都没变时直接跳过（飞点位置由 pPut 自己维护）。 */
    let sig = sw + 'x' + sh + '|' + pAg.join(',') + '|' + pDst.join(',');
    for (const [k, n] of pNodes) sig += '|' + k + ':' + (n.node.textContent || '');
    if (sig === pLayoutSig) return;
    pLayoutSig = sig;
    for (const svg of [pWires, pSky]) svg.setAttribute('viewBox', `0 0 ${sw} ${sh}`);
    const nx = (px) => (px - r.left) / scale;
    const ny = (py) => (py - r.top) / scale;
    const h = pHub.getBoundingClientRect();
    const hy = ny((h.top + h.bottom) / 2), hl = nx(h.left), hr = nx(h.right);
    pHubCenter = { x: (hl + hr) / 2, y: hy };
    for (const [k, n] of pNodes) {
      const b = n.node.getBoundingClientRect();
      if (!b.width) continue;
      const y = ny((b.top + b.bottom) / 2);
      const [x1, y1, x2, y2] = k[0] === 'a' ? [nx(b.right) + 3, y, hl - 2, hy] : [hr + 2, hy, nx(b.left) - 3, y];
      const mx = (x1 + x2) / 2;
      const pathD = `M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`;
      n.wire.setAttribute('d', pathD);
      n.glow.setAttribute('d', pathD);
    }
    for (const [pkt, at] of pAt) pPut(pkt, at.n, at.back ? 0 : 1, at.back, true);
  }
  /* v0.9.0：光纤彗星尾迹数据包（1 颗高亮光头 + 中心白芯 + 4 颗渐变尾迹珠） */
  const TAIL_RAD = [2.45, 1.85, 1.3, 0.85];
  const TAIL_OP = [0.58, 0.36, 0.20, 0.09];
  function makePacket(color) {
    const g = svgEl('g');
    g.setAttribute('class', 'ps-pkt');
    g.setAttribute('visibility', 'hidden');
    g.style.setProperty('--agent', color);
    const tails = TAIL_RAD.map((rad, i) => {
      const t = svgEl('circle');
      t.setAttribute('class', 'ps-tail');
      t.setAttribute('r', rad);
      t.setAttribute('opacity', TAIL_OP[i]);
      t.setAttribute('visibility', 'hidden');
      g.appendChild(t);
      return t;
    });
    const head = svgEl('circle');
    head.setAttribute('class', 'ps-dot');
    head.setAttribute('r', 3.2);
    const core = svgEl('circle');
    core.setAttribute('class', 'ps-core');
    core.setAttribute('r', 1.25);
    g.append(head, core);
    return { g, head, core, tails, color };
  }
  function pPut(pkt, n, e, back, parked) {
    const L = n.wire.getTotalLength();
    if (!L) { pkt.g.setAttribute('visibility', 'hidden'); return; }
    const pt = n.wire.getPointAtLength(e * L);
    pkt.head.setAttribute('cx', pt.x);
    pkt.head.setAttribute('cy', pt.y);
    pkt.core.setAttribute('cx', pt.x);
    pkt.core.setAttribute('cy', pt.y);
    for (let i = 0; i < pkt.tails.length; i++) {
      const t = pkt.tails[i];
      if (parked) { t.setAttribute('visibility', 'hidden'); continue; }
      const step = (i + 1) * 0.036;
      const te = back ? Math.min(1, e + step) : Math.max(0, e - step);
      const tp = n.wire.getPointAtLength(te * L);
      t.setAttribute('cx', tp.x);
      t.setAttribute('cy', tp.y);
      t.removeAttribute('visibility');
    }
    pkt.g.removeAttribute('visibility');
    return pt;
  }
  new ResizeObserver(pLayout).observe(pStage);
  function lightNode(n, on, color) {
    if (!n) return;
    if (on) {
      n.lit++;
      if (n.wire.classList.contains('ps-out') && color) {
        n.wire.style.setProperty('--agent', color);
        n.glow.style.setProperty('--agent', color);
        n.node.style.setProperty('--agent', color);
      }
      n.wire.classList.add('on');
      n.glow.classList.add('on');
      n.node.classList.add('live');
    } else if (!--n.lit) {
      n.wire.classList.remove('on');
      n.glow.classList.remove('on');
      n.node.classList.remove('live');
      if (n.wire.classList.contains('ps-out')) {
        n.wire.style.removeProperty('--agent');
        n.glow.style.removeProperty('--agent');
        n.node.style.removeProperty('--agent');
      }
    }
  }
  // pFly carries a comet packet along a dual-layer optical wire, lighting the circuit
  function pFly(pkt, n, back, ms) {
    if (!n) return Promise.resolve();
    lightNode(n, true, pkt.color);
    pAt.delete(pkt);
    return new Promise((res) => {
      pTrips.push({ pkt, n, back, t0: performance.now(), ms, res });
      if (!pRaf) pRaf = requestAnimationFrame(pTick);
    }).finally(() => lightNode(n, false));
  }
  function pTick(ts) {
    pRaf = 0;
    const going = [];
    for (const tr of pTrips) {
      const k = pShown() && !still() ? Math.min(1, Math.max(0, (ts - tr.t0) / tr.ms)) : 1;
      const e = k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const pos = tr.back ? 1 - e : e;
      pPut(tr.pkt, tr.n, pos, tr.back, k >= 1);
      if (k >= 1) { pAt.set(tr.pkt, tr); tr.res(); } else going.push(tr);
    }
    pTrips = going;
    if (pTrips.length) pRaf = requestAnimationFrame(pTick);
  }
  const pUntil = (f) => f() ? Promise.resolve() : new Promise((res) => pWait.push({ f, res, by: performance.now() + 180e3 }));
  function pWake() {
    const w = pWait;
    pWait = [];
    for (const x of w) if (x.f() || performance.now() > x.by) x.res(); else pWait.push(x);
  }
  const pRest = (ms) => new Promise((res) => setTimeout(res, pShown() && !still() ? ms : 0));
  function wireEndPoint(n, end) {
    if (!n) return null;
    const L = n.wire.getTotalLength();
    return L ? n.wire.getPointAtLength(end ? L : 0) : null;
  }
  async function pPlay(id, opts) {
    /* 灵动岛收起时整张卡不可见：不要在后台跑 240Hz 的 SVG 飞点动画 */
    if (islandMode && !expanded) return;
    if (!pBox || !pShown() || hiddenNow() || still() || pPlays.has(id) || pPlays.size >= 4) return;
    /* v0.8.0 U2：展开接管在途 —— join:true 时从 Hub 出发直奔 Provider（已飞过的 Agent→Hub 段不重播） */
    const join = !!(opts && opts.join);
    let r = routes.get(id);
    if (!r) return;
    pPlays.add(id);
    pDraw();
    const color = hueOf(srcOf(r));
    const pkt = makePacket(color);
    pSky.appendChild(pkt.g);
    const home = () => pNodes.get('a:' + srcOf(r));
    const rt = () => routes.get(id) || { ...r, done: true, gone: true };
    /* 保持源头 Agent 芯片在整个在途周期亮起回路边光 */
    const srcNode = home();
    lightNode(srcNode, true, color);
    try {
      /* U2 接管在途：不从 Agent 重飞，直接从 Hub 顺着出线补到当前 Provider */
      if (!join) {
        await pFly(pkt, home(), false, 400);
        spawnRipple(pHubCenter.x, pHubCenter.y, color);
      }
      for (let i = 0; ; i++) {
        await pUntil(() => { r = rt(); return r.tries.length > i || r.done; });
        if (r.gone) break;
        const tr = r.tries[i];
        if (!tr) break;
        const k = 'd:' + pSeat(r, tr).key;
        pDraw();
        const n = pNodes.get(k);
        await pFly(pkt, n, false, 440);
        const ep = wireEndPoint(n, true);
        if (ep) spawnRipple(ep.x, ep.y, color);
        lightNode(n, true, color);
        pkt.g.classList.add('wait');
        await pUntil(() => { r = rt(); return r.tries[i]?.done || r.done; });
        pkt.g.classList.remove('wait');
        lightNode(n, false);
        if (r.gone) break;
        const t2 = r.tries[i];
        if (t2 && !tryOk(t2)) {
          pkt.g.classList.add('bad');
          const epBad = wireEndPoint(n, true);
          if (epBad) spawnRipple(epBad.x, epBad.y, 'var(--red)');
          pulseChip(n, r.tries.length > i + 1 ? 'hit-warn' : 'hit-bad');
          await pRest(240);
          await pFly(pkt, n, true, 340);
          await pUntil(() => { r = rt(); return r.tries.length > i + 1 || r.done; });
          if (r.gone) break;
          if (r.tries.length > i + 1) { pkt.g.classList.remove('bad'); continue; }
          await pFly(pkt, home(), true, 400); // nobody left: the error goes home
          break;
        }
        pkt.g.classList.add('ok');
        const epOk = wireEndPoint(n, true);
        if (epOk) spawnRipple(epOk.x, epOk.y, 'var(--green)');
        pulseChip(n, 'hit-ok');
        await pFly(pkt, n, true, 400);
        await pFly(pkt, home(), true, 400);
        break;
      }
    } finally {
      lightNode(srcNode, false);
      pAt.delete(pkt);
      pkt.g.classList.add('gone');
      setTimeout(() => pkt.g.remove(), 300);
      pPlays.delete(id);
      pDraw();
    }
  }

  /* U2：展开接管在途 —— 所有未完成请求以 join 模式加入飞点（已飞过的 Agent→Hub 段不重播） */
  function joinLivePlays() {
    if (still() || !pBox || !pShown()) return;
    const live = [...routes.values()].filter((x) => !x.done).sort((a, b) => b.id - a.id);
    for (const r of live) pPlay(r.id, { join: true });
    renderIslandLive();
  }

  /* ── the header: today's calls · tokens, and 打开路由 ── */
  const tokensOf = (t) => t.input + t.output;
  function fmtN(n) {
    if (n >= 1e8) return +(n / 1e8).toFixed(2) + ' 亿';
    if (n >= 1e4) return +(n / 1e4).toFixed(1) + ' 万';
    return String(n);
  }
  let prHead = null, lastCallsSeen = null;
  function buildHead() {
    const head = el('div', 'pr-head');
    const sum = el('span', 'pr-today');
    if (today) {
      sum.append(el('span', '', '今天'), ' ',
        el('b', '', String(today.calls || 0)), ' ', '次调用', ' · ',
        el('b', '', fmtN(tokensOf(today) || 0)), ' ', 'token');
    } else sum.append(el('span', 'skeleton pr-sk'));
    const open = el('button', 'text', '打开路由');
    open.type = 'button';
    open.onclick = (e) => { window.perch.openRouting(); e.currentTarget.blur(); };
    const gear = el('button', 'gear');
    gear.type = 'button';
    gear.setAttribute('aria-label', '设置');
    gear.setAttribute('aria-controls', 'pop');
    gear.setAttribute('aria-expanded', popOpen ? 'true' : 'false');
    gear.innerHTML = GEAR_SVG;
    gear.onclick = (e) => { e.stopPropagation(); togglePop(); };
    gearBtn = gear;
    if (popOpen) gear.classList.add('on');
    head.append(el('span', anyLive() ? 'rt-livedot on' : 'rt-livedot'), sum, el('span', 'grow'));
    /* U3：隐私徽标——始终占同一个子节点位（开关隐私只切 hidden）：morphRow 按位置对齐时
       不会因为插入/删掉一个节点把「打开路由」的 handler 安到徽标上（v0.8.0 验证抓到） */
    const pk = el('button', 'privacy-chip', '隐私');
    pk.type = 'button';
    pk.title = '隐私遮罩已开启：账号与路径已脱敏 · 点击关闭';
    pk.setAttribute('aria-label', '关闭隐私遮罩');
    pk.hidden = !privacyOn;
    pk.onclick = (e) => { e.stopPropagation(); window.perch.patchSettings({ privacy: false }); };
    head.append(pk, open, gear);
    return head;
  }
  function pGhost() {
    const stage = el('div', 'skeleton pr-ghost');
    stage.append(el('div', 'pr-stage'));
    return [stage];
  }
  function renderPanel(counted) {
    if (!pBox) return;
    const rs = [...routes.values()].sort((a, b) => b.id - a.id).slice(0, 6);
    /* 头部只在这几样东西真变了才重建（每条 trace 都重建 head 是纯浪费） */
    const sig = (today ? today.calls + '|' + (tokensOf(today) || 0) : '') + '|' + (anyLive() ? 1 : 0) + '|' + (privacyOn ? 'p' : '');
    if (!prHead || sig !== headSig) {
      const head = buildHead();
      if (prHead) morphRow(prHead, head); else prHead = head;
      headSig = sig;
      if (today && lastCallsSeen !== null && today.calls > lastCallsSeen && expanded && !still()) {
        const numEl = prHead.querySelector('.pr-today b');
        if (numEl) {
          numEl.classList.remove('num-tick');
          void numEl.offsetWidth;
          numEl.classList.add('num-tick');
        }
      }
      if (today) lastCallsSeen = today.calls || 0;
    }
    /* morphRow 只合属性、保留旧节点：gearBtn 要重新指到树里那个按钮，否则齿轮高亮要等下一次 trace */
    gearBtn = prHead.querySelector('.gear');
    if (gearBtn && popOpen) gearBtn.classList.add('on');
    const out = [prHead];
    if (!offMsg && loaded && rs.length) out.push(pStage);
    if (offMsg) out.push(el('p', 'pr-none', offMsg));
    else if (!loaded) out.push(...pGhost());
    else if (!rs.length) {
      const p = el('div', 'pr-none');
      p.append(el('b', '', '还没有请求'), 'Agent 发给 magpie 的每个请求都会在此显示，均为真实路由。');
      out.push(p);
    }
    prKids(pBox, out);
    pDraw();
    pWake();
    updateIsland();
  }
  /* today 全部由主进程的 5s usage 循环 push（第一条立刻发），渲染层不再自己打同一个接口 */

  document.addEventListener('visibilitychange', () => { if (pStale && !hiddenNow()) renderPanel(); });

  /* ── the trace arrives from the main process (long poll, after=seq&wait=1) ── */
  let traceFails = 0;
  function onTrace(msg) {
    if (!msg || !msg.ok) {
      traceFails++;
      /* 单次抖动（超时/网关重启）不要把已有数据整屏抹掉，连续 3 次才进「网关没运行」 */
      if (traceFails < 3 && loaded) return;
      offMsg = '网关没有运行，因此没有任何路由。';
      loaded = false;
      renderPanel();
      return;
    }
    traceFails = 0;
    offMsg = '';
    const d = msg.data;
    /* 主进程已经挡了畸形负载；这里再挡一道，避免一帧坏了整条合并链 */
    if (!d || typeof d.seq !== 'number' || !Array.isArray(d.routes)) return;
    if (d.seq < seq) routes.clear();
    const was = d.seq < seq ? 0 : seq;
    seq = d.seq;
    const first = !loaded;
    let fresh = [];
    for (const r of d.routes) {
      const old = routes.get(r.id);
      if (!old && !first && r.seq > was) fresh.push(r.id);
      routes.set(r.id, whole(r));
    }
    if (Array.isArray(d.ids)) {
      const kept = new Set(d.ids);
      for (const [id, r] of routes) if (!r.done && !kept.has(id)) routes.delete(id);
    }
    for (const id of [...routes.keys()].sort((a, b) => a - b).slice(0, -60)) routes.delete(id);
    fresh = fresh.filter((id) => routes.has(id));
    loaded = true;
    renderPanel(first || d.routes.some((r) => r.done));
    liveDots();
    if (!first) for (const id of fresh.slice(-4)) pPlay(id);
    pWake();
  }
  function whole(r) {
    if (r) { r.order ||= []; r.tries ||= []; r.left ||= []; }
    return r;
  }

  /* --bar: the scrollbar's width, as layout.js measures it (app.css .view) */
  function measureBar() {
    const p = el('div', 'view');
    p.style.cssText = 'position:absolute;visibility:hidden;height:9px';
    document.body.appendChild(p);
    document.documentElement.style.setProperty('--bar', p.offsetWidth - p.clientWidth + 'px');
    p.remove();
  }
  measureBar();
  addEventListener('resize', measureBar);

  window.perch.onTrace(onTrace);
  window.perch.onToday((t) => { if (t) { today = t; renderPanel(); } });
  window.perch.onQuotas((rows) => { quotaRows = Array.isArray(rows) ? rows : []; pDraw(); });

  /* ── 灵动岛：收起、悬停展开、鼠标穿透、透明度、设置弹层 ──
     spec: route-perch-island-spec.md —— 窗口恒定，只动 transform/opacity；
     常态忽略鼠标（forward 仍收 mousemove），指针进岛/卡矩形才关穿透；
     主进程 120ms 轮询光标兜底漏事件。 */
  const GEAR_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
  const islandSum = $('islandSum');

  /* ── JS 弹簧物理（几何）：闭式解析解（NodeLane Island 口径 response / dampingFraction）──
     展开 0.42s / ζ0.78（2.0% 过冲）、收起 0.34s / ζ0.88（0.3%）、圆角指数 n 2.0↔3.6 同步插值。
     闭式解按真实 Δt 推进 → 60/120/240Hz 轨迹一致；打断时保留当前 (x, v) 续解（惯性折返）。 */
  const morphEl = $('morph');
  /* C 方案：WebGL SDF 形变面（gl.js）。不可用时 GL_ON=false → 退回原来的 CSS 外观。 */
  const glCanvas = $('gl');
  let GL_ON = false;
  if (window.PerchGL && glCanvas) {
    /* 上下文丢失（GPU 重置/驱动更新/RDP）→ 摘掉 body.sdf 退回 CSS 外观；恢复了再切回来 */
    GL_ON = PerchGL.init(glCanvas, (ok) => {
      GL_ON = ok;
      document.body.classList.toggle('sdf', ok && geoInit);   // 还没拿到真实 geo 时先留在 CSS 外观
      if (ok) drawSurface();
    });
    /* 不在这里加 body.sdf：此时 geo 还是默认胶囊、dock 还是 top，
       提前切 SDF 会在 dock=left 的启动帧画一个居中胶囊。等首次真正下发形状时再加。 */
  }
  let CARD_TOP_RGB = [0x1c / 255, 0x1f / 255, 0x29 / 255];
  let CARD_BOT_RGB = [0x12 / 255, 0x14 / 255, 0x1b / 255];
  let themeMode = 'dark';
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  const resolvedTheme = () => (themeMode === 'system' ? (darkMq.matches ? 'dark' : 'light') : themeMode);
  function applyTheme() {
    const t = resolvedTheme();
    document.documentElement.dataset.theme = t;
    if (t === 'light') {
      CARD_TOP_RGB = [0xfa / 255, 0xfb / 255, 0xff / 255];
      CARD_BOT_RGB = [0xeb / 255, 0xee / 255, 0xf6 / 255];
    } else {
      CARD_TOP_RGB = [0x1c / 255, 0x1f / 255, 0x29 / 255];
      CARD_BOT_RGB = [0x12 / 255, 0x14 / 255, 0x1b / 255];
    }
    if (typeof drawSurface === 'function' && geoInit) drawSurface();
  }
  darkMq.addEventListener('change', () => { if (themeMode === 'system') applyTheme(); });
  let cardAlpha = 0.93;
  const DROP_ON = false;
  const SPRING_EXPAND = { r: 0.42, z: 0.78 };
  const SPRING_COLLAPSE = { r: 0.34, z: 0.88 };
  const SPRING_PILL = { r: 0.38, z: 0.80 };
  const SPRING_PTR = { r: 0.22, z: 1.0 };
  const PILL_IDLE_W = 180;
  const PILL_LIVE_W = 222;
  let pillLiveWide = false;
  const VMAX = 4000;
  const geo = { w: PILL_IDLE_W, h: 34, r: 17, ty: 4, vw: 0, vh: 0, vr: 0, vty: 0 };
  /* v0.9.0：悬停光标折射微光弹簧状态（指针静止/离开后收敛停帧，0% 后台空转） */
  const ptr = { x: 232, y: 86, a: 0, vx: 0, vy: 0, va: 0, tx: 232, ty: 86 };
  let springRAF = 0, springLast = 0, geoInit = false, holdUntil = 0, holdTarget = null;
  const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSide = () => dock === 'left' || dock === 'right';
  const pillWidth = () => (!isSide() && islandMode && !expanded && pillLiveWide ? PILL_LIVE_W : PILL_IDLE_W);
  const geoTarget = () => {
    /* 常显模式：440×149 @ y12，v0.9.0 温润 15px Apple 连续圆角（同心内腔 11px） */
    if (!islandMode) return { w: 440, h: 149, r: 15, ty: dock === 'bottom' ? innerHeight - 161 : 12, preset: SPRING_EXPAND };
    if (!expanded) {
      if (isSide()) return { w: 34, h: 96, r: 17, ty: 38.5, preset: SPRING_COLLAPSE };
      const pw = pillWidth();
      const preset = Math.abs(geo.h - 34) < 1 ? SPRING_PILL : SPRING_COLLAPSE;
      if (dock === 'bottom') return { w: pw, h: 34, r: 17, ty: innerHeight - 38, preset };
      return { w: pw, h: 34, r: 17, ty: 4, preset };
    }
    if (isSide()) return { w: 440, h: 149, r: 15, ty: 12, preset: SPRING_EXPAND };
    if (dock === 'bottom') return { w: 440, h: 157, r: 15, ty: innerHeight - 161, preset: SPRING_EXPAND };
    return { w: 440, h: 157, r: 15, ty: 4, preset: SPRING_EXPAND };
  };

  /* 弹簧闭式解从 ui/spring.js 来（同一份实现被 npm test 单测覆盖，不再手抄两遍） */
  const springAdvance = window.SpringSolver.springAdvance;
  const clampV = (v) => Math.max(-VMAX, Math.min(VMAX, v));

  /* 内容层弹簧（NodeLane：入场 0.28/ζ1.00 延迟 60ms；退场 0.18/ζ1.00 t=0） */
  const SPRING_CONTENT_IN = { r: 0.28, z: 1.0 };
  const SPRING_CONTENT_OUT = { r: 0.18, z: 1.0 };
  /* 微交互：悬停 1.025×（0.22/0.85）、按下 0.96×（0.16/0.90） */
  const SPRING_MICRO = { r: 0.22, z: 0.85 };
  const SPRING_PRESS = { r: 0.16, z: 0.90 };
  /* 降低动态：形变 0.12/1.00、内容 0.10/1.00（不再直接 snap） */
  const SPRING_REDUCED = { r: 0.12, z: 1.0 };
  const SPRING_REDUCED_CONTENT = { r: 0.10, z: 1.0 };
  const sheetEl = document.querySelector('.morph > .sheet');
  const veil = { o: 0, s: 0.88, vo: 0, vs: 0 };
  const micro = { v: 1, vv: 0 };
  let veilHoldUntil = 0;

  /* ── 提握（拖动）· 7 个归一化通道 D[k] 0→1 ─────────────────────────────
     通道：scale（只作标记，真正的缩放走 micro）/ key / contact / rim / hl / fill / dim。
     每通道一条 springAdvance：目标 = dragLive ? 1 : 0，进入与退出各一套 response/ζ + 延迟(ms)。
     目标值按「当前形态」插值：静止那组 → 拖动态那组；D 为 0 时逐值等于原来的硬编码外观。 */
  const DRAG_IN = {
    scale: { r: 0.24, z: 0.80, d: 0 },
    key: { r: 0.30, z: 0.82, d: 0 },
    contact: { r: 0.22, z: 0.90, d: 0 },
    rim: { r: 0.20, z: 0.92, d: 15 },
    hl: { r: 0.26, z: 0.88, d: 20 },
    fill: { r: 0.28, z: 1.00, d: 30 },
    dim: { r: 0.24, z: 1.00, d: 15 },
  };
  const DRAG_OUT = {
    scale: { r: 0.20, z: 0.88, d: 0 },
    contact: { r: 0.18, z: 0.95, d: 0 },
    rim: { r: 0.16, z: 0.95, d: 0 },
    fill: { r: 0.22, z: 1.00, d: 0 },
    dim: { r: 0.18, z: 1.00, d: 0 },
    hl: { r: 0.20, z: 0.95, d: 10 },
    key: { r: 0.24, z: 0.92, d: 20 },
  };
  const DRAG_CH = ['scale', 'key', 'contact', 'rim', 'hl', 'fill', 'dim'];
  const D = { scale: 0, key: 0, contact: 0, rim: 0, hl: 0, fill: 0, dim: 0 };
  const DV = { scale: 0, key: 0, contact: 0, rim: 0, hl: 0, fill: 0, dim: 0 };
  const DHold = { scale: 0, key: 0, contact: 0, rim: 0, hl: 0, fill: 0, dim: 0 };  // 该通道开始推进的时刻
  /* 静止态 = 现有外观（逐值等于 gl.js 里原来硬编码的数）；拖动目标按形态三选一 */
  const GRIP_REST = { key: [4, 9, 0.40], contact: [1, 2.5, 0.25], rim: [0.18, 0.08, 0.60], hl: [0.085, 44, 0] };
  const GRIP_ON = {
    /* 卡片不缩放、只压光影（1.000）；胶囊/轨道提起来更沉一点（1.035 / 1.040） */
    card: { scale: 1.000, key: [5, 8.5, 0.52], contact: [2, 3, 0.34], rim: [0.26, 0.11, 0.85], hl: [0.105, 28, 0], dim: 0.92 },
    pill: { scale: 1.035, key: [6.5, 11, 0.50], contact: [2, 4, 0.30], rim: [0.26, 0.12, 0.85], hl: [0.115, 30, 0], dim: 1 },
    rail: { scale: 1.040, key: [8, 14, 0.48], contact: [3, 5, 0.28], rim: [0.26, 0.14, 0.85], hl: [0.12, 26, 0], dim: 1 },
  };
  let dragLive = false;
  let dragGuardUntil = 0;   // 吸附衔接：这之前 7 通道冻结在拖动态（等新形态落定再衰减）
  let dragWatchdog = 0;
  const mixN = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  /* 拖动时是哪种形态：侧边停靠的竖轨道 / 顶部胶囊 / 其余（展开卡）= 卡片。
     注意卡片（含侧边停靠的展开卡）恒 1.000 —— 卡片只压光影不缩放。 */
  function gripForm() {
    /* v0.8.0：底部停靠的收起态是横胶囊（不是竖轨）→ 用 !isSide() 而不是 dock==='top' */
    if (islandMode && !expanded) return !isSide() ? 'pill' : 'rail';
    return 'card';
  }
  function dragScaleTarget() { return GRIP_ON[gripForm()].scale; }

  /* 按下反馈：卡片不缩放（只压光影，与提握同源）；胶囊/轨道按住 90ms 才给 0.96，
     这样「按下立刻拖走」不会先捏一下再提起来（两段动作，用户能看出来） */
  let pressAt = 0;
  const pressHeld = () => performance.now() - pressAt >= 90;
  function microTarget() {
    if (prefersReduced()) return 1;
    if (dragLive) return dragScaleTarget();   // 提握优先于按下：拖动中按下的 0.96 不该压过它
    if (pressing) {
      if (gripForm() === 'card') return 1;
      /* 按住 90ms 才压到 0.96；这之前保持悬停值（1.025），不要先掉回 1 再压再提 */
      if (pressHeld()) return 0.96;
      return inside && islandMode && !expanded ? 1.025 : 1;
    }
    return inside && islandMode && !expanded ? 1.025 : 1;
  }
  /* 提握通道目标：拖动 = 1；卡片按下 = 0.35（材质先起一点，点击也有反馈）；其余 0 */
  function gripTarget() {
    if (dragLive) return 1;
    return pressing && gripForm() === 'card' ? 0.35 : 0;
  }

  /* dragLive 变更：给 7 通道各打一个「开始推进」的时间戳（延迟就是规格里的 d） */
  function setDragLive(v) {
    v = !!v;
    if (v === dragLive) return;
    dragLive = v;
    const map = v ? DRAG_IN : DRAG_OUT;
    const at = performance.now();
    for (const ch of DRAG_CH) DHold[ch] = at + (map[ch] ? map[ch].d : 0);
    document.body.classList.toggle('drag-live', v);
    kickSpring();
  }

  /* 提握通道是否已经全部落定（settled 判定必须带上它们，否则几何一停就 snapGeo 把半路冻住） */
  function gripSettled() {
    const to = gripTarget();
    for (const ch of DRAG_CH) if (Math.abs(D[ch] - to) > 0.001 || Math.abs(DV[ch]) > 0.01) return false;
    return true;
  }
  /* 停靠侧那一侧的圆角压平（贴边），内侧保持 r */
  function radiusCss(r) {
    const v = r.toFixed(2) + 'px';
    if (dock === 'left') return '0 ' + v + ' ' + v + ' 0';
    if (dock === 'right') return v + ' 0 0 ' + v;
    return v;
  }
  function applyGeo() {
    morphEl.style.width = geo.w.toFixed(2) + 'px';
    morphEl.style.height = geo.h.toFixed(2) + 'px';
    morphEl.style.top = geo.ty.toFixed(2) + 'px';
    morphEl.style.borderRadius = radiusCss(geo.r);
    /* 只用 12px 正圆角（n 恒 2）。corner-shape 不再每帧写：Chromium 默认就是 round，
       之前那行 superellipse 插值在 §19 之后已经恒等于 round，纯属每帧空转 */
    /* v0.8.0：顶部与底部都是「水平居中」（left:50%），统一带 translateX(-50%)；侧边停靠贴边不带 */
    morphEl.style.transform = (!isSide() ? 'translateX(-50%) ' : '') + 'scale(' + micro.v.toFixed(4) + ')';
    /* 提握时卡片整面压暗一点（0.92），胶囊/轨道不压 → dim 通道按形态映射（卡片 .92，其余 1） */
    const dimTo = GRIP_ON[gripForm()].dim;
    sheetEl.style.opacity = (veil.o * (1 - (1 - dimTo) * D.dim)).toFixed(4);
    sheetEl.style.transform = 'scale(' + veil.s.toFixed(4) + ')';
    drawSurface();
  }
  /* 把当前几何喂给 SDF shader：主体四角圆角矩形 + 液滴（形变速度驱动，smooth-min 融合） */
  let lastSurface = null;   // 探针用：最近一次真正下发给 shader 的参数
  /* flowAlpha 弹簧状态（drawSurface 读；函数定义在下方 Live 区块） */
  let flowA = 0, flowAV = 0;
  function drawSurface() {
    if (!GL_ON) return;
    /* 第一帧真正下发形状时才摘掉 CSS 外观（见 init 那里的说明） */
    if (geoInit && !document.body.classList.contains('sdf')) document.body.classList.add('sdf');
    const W = innerWidth, H = innerHeight;
    /* 形变面跟着 micro 一起缩放（悬停 1.025 / 按下 0.96 / 提握胶囊·轨道 1.035·1.040）：
       之前 SDF 只按 geo 的尺寸画、外壳不动，悬停时内容层缩了而画出来的面没缩，两者错开。
       三个停靠位的缩放原点不同（CSS transform-origin：顶部居中、侧边贴屏幕边），所以中心 x 按缩放后算。 */
    const S = micro.v;
    const hw = geo.w * S / 2, hh = geo.h * S / 2;
    const cx = dock === 'left' ? hw : dock === 'right' ? W - hw : W / 2;
    const cy = geo.ty + geo.h / 2;
    const r = geo.r * S * (1 + Math.min(0.06, Math.hypot(geo.vw, geo.vh) * 0.00004));
    const rad4 = (dock === 'left' ? [0, r, r, 0] : dock === 'right' ? [r, 0, 0, r] : [r, r, r, r]);
    /* 液滴：动得越快，挂在外侧的液滴越大（展开时向下/向内鼓出，收起时被吸回去）；停稳归零 */
    /* 下沿「水面下垂」：跟主体同宽的扁椭圆（rx = 0.42·宽、ry 随速度 8–14px）贴在外侧边中点，
       smooth-min 融合后是整条边轻微下沉，而不是挂一颗球（球那版用户 19:17 否了） */
    const speed = Math.hypot(geo.vw * 0.35, geo.vh, geo.vty);
    const sag = DROP_ON && !prefersReduced() ? Math.min(14, Math.max(0, speed * 0.022)) : 0;
    let drop = [0, 0, 0, 0];
    if (sag > 0.5) {
      if (dock === 'top') drop = [cx, geo.ty + geo.h, Math.max(1, geo.w * 0.42), sag];
      else if (dock === 'bottom') drop = [cx, geo.ty, Math.max(1, geo.w * 0.42), sag];
      else if (dock === 'left') drop = [geo.w * S, cy, sag, Math.max(1, geo.h * 0.42)];
      else drop = [W - geo.w * S, cy, sag, Math.max(1, geo.h * 0.42)];
    }
    /* 提握 7 通道 → 四组材质参数（key/contact/rim/hl）+ 填充透明度；D=0 时逐值等于静止外观 */
    const liveTop = [...routes.values()].filter((x) => !x.done).sort((a, b) => b.id - a.id)[0];
    const flowRgb = [1, 1, 1];
    if (liveTop) {
      const hex = hueOf(srcOf(liveTop)).replace('#', '');
      flowRgb[0] = parseInt(hex.slice(0, 2), 16) / 255;
      flowRgb[1] = parseInt(hex.slice(2, 4), 16) / 255;
      flowRgb[2] = parseInt(hex.slice(4, 6), 16) / 255;
    }
    const light = resolvedTheme() === 'light';
    const REST = light
      ? { key: [0, 7, 0.18], contact: [0, 2, 0.11], rim: [0.36, 0.24, 0.62], hl: [0.46, 26, 0], rimCol: [0.08, 0.10, 0.16] }
      : { key: [4, 9.5, 0.44], contact: [1, 2.5, 0.28], rim: [0.22, 0.08, 0.62], hl: [0.09, 42, 0], rimCol: [0.95, 0.97, 1.0] };
    const g = GRIP_ON[gripForm()];
    /* 浅色下提握光影不能照抄深色档（会发黑），按同比例减淡 */
    const gk = light ? [g.key[0] * 0.7, g.key[1] * 0.9, g.key[2] * 0.42] : g.key;
    const gc = light ? [g.contact[0] * 0.7, g.contact[1] * 0.9, g.contact[2] * 0.42] : g.contact;
    const gr = light ? [g.rim[0] * 0.8, g.rim[1] * 0.8, g.rim[2]] : g.rim;
    const baseAlpha = cardAlpha;
    const fillTo = Math.min(1, baseAlpha + 0.05);
    const s = {
      cx, cy, hw, hh, rad4,
      drop,
      k: 24,
      alpha: baseAlpha + (fillTo - baseAlpha) * D.fill,
      colorTop: CARD_TOP_RGB,
      colorBot: CARD_BOT_RGB,
      topY: cy - hh, botY: cy + hh, shadow: 1,
      dir: dock === 'left' ? [1, 0.35] : dock === 'right' ? [-1, 0.35] : dock === 'bottom' ? [0, -1] : [0, 1],
      side: dock === 'top' || dock === 'bottom' ? 0 : 1,
      sideX: dock === 'left' ? cx + hw : dock === 'right' ? cx - hw : 0,
      flow: flowRgb, flowA: flowA, auraA: flowA, time: performance.now() / 1000,
      ptr: [ptr.x, ptr.y, ptr.a],
      light: light ? 1 : 0,
      rimCol: REST.rimCol,
      key: mixN(REST.key, gk, D.key),
      contact: mixN(REST.contact, gc, D.contact),
      rim: mixN(REST.rim, gr, D.rim),
      hl: mixN(REST.hl, g.hl, D.hl),
    };
    lastSurface = s;
    PerchGL.draw(s);
  }
  function snapGeo() {
    const t = geoTarget();
    geo.w = t.w; geo.h = t.h; geo.r = t.r; geo.ty = t.ty;
    geo.vw = geo.vh = geo.vr = geo.vty = 0;
    holdTarget = null;
    veil.o = expanded ? 1 : 0; veil.s = expanded ? 1 : 0.88; veil.vo = 0; veil.vs = 0;
    micro.v = microTarget(); micro.vv = 0;
    ptr.a = inside && !hiddenNow() && !prefersReduced() ? 1 : 0;
    ptr.x = ptr.tx; ptr.y = ptr.ty; ptr.vx = ptr.vy = ptr.va = 0;
    applyGeo();
    pLayout();
  }
  function springTick(now) {
    springRAF = 0;
    /* 隐藏到托盘时 backgroundThrottling:false 让 rAF 照跑：不空转，直接把 7 通道落定后收工，
       否则拖到一半被隐藏会把「被提着」的光影永久冻住（rAF 链断了没人再推进） */
    if (hiddenNow()) {
      const dTo = gripTarget();
      for (const ch of DRAG_CH) { D[ch] = dTo; DV[ch] = 0; }
      dragGuardUntil = 0;
      snapGeo();
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - springLast) / 1000));
    springLast = now;
    if (holdTarget && now < holdUntil) { springRAF = requestAnimationFrame(springTick); return; }
    holdTarget = null;
    const reduced = prefersReduced();
    const t = geoTarget();
    const p = reduced ? SPRING_REDUCED : t.preset;
    /* v0.6.0：X/Y 轻微相位差 —— 展开「宽略先、高略后」，收起「高略先、宽略后」 */
    const pw = reduced ? p : { r: p.r * (expanded ? 0.94 : 1.06), z: p.z };
    const ph = reduced ? p : { r: p.r * (expanded ? 1.06 : 0.94), z: p.z };
    [geo.w, geo.vw] = springAdvance(geo.w, geo.vw, t.w, pw, dt);
    [geo.h, geo.vh] = springAdvance(geo.h, geo.vh, t.h, ph, dt);
    [geo.r, geo.vr] = springAdvance(geo.r, geo.vr, t.r, p, dt);
    [geo.ty, geo.vty] = springAdvance(geo.ty, geo.vty, t.ty, p, dt);
    geo.vw = clampV(geo.vw); geo.vh = clampV(geo.vh);
    geo.vr = clampV(geo.vr); geo.vty = clampV(geo.vty);
    const vo = expanded ? 1 : 0, vs = expanded ? 1 : 0.88;
    if (!(expanded && now < veilHoldUntil)) {
      const vp = reduced ? SPRING_REDUCED_CONTENT : (expanded ? SPRING_CONTENT_IN : SPRING_CONTENT_OUT);
      [veil.o, veil.vo] = springAdvance(veil.o, veil.vo, vo, vp, dt);
      [veil.s, veil.vs] = springAdvance(veil.s, veil.vs, vs, vp, dt);
    }
    const mt = microTarget();
    /* micro 的预设：提握进出用它自己那套（进入 0.24/0.80、退出 0.20/0.88，与 scale 通道同参），
       否则沿用悬停/按下的两套 —— 提握时按下那套 0.16 收得太急，读不出「被提起来」 */
    const mp = dragLive ? DRAG_IN.scale
      : D.scale > 0.001 ? DRAG_OUT.scale
        : pressing ? SPRING_PRESS : SPRING_MICRO;
    [micro.v, micro.vv] = springAdvance(micro.v, micro.vv, mt, mp, dt);
    /* 提握 7 通道：目标 = dragLive ? 1 : 0；进入/退出各一套预设，延迟到点前保持原值；
       吸附衔接的 60ms 内整组冻结（等新形态落定），不让它提前衰减一半再被打断 */
    const dTo = gripTarget();
    const frozen = now < dragGuardUntil;
    for (const ch of DRAG_CH) {
      if (frozen) continue;
      if (reduced) { D[ch] = dTo; DV[ch] = 0; continue; }   // 降低动态：1 帧到目标，不跑弹簧
      if (now < DHold[ch]) continue;
      [D[ch], DV[ch]] = springAdvance(D[ch], DV[ch], dTo, dragLive ? DRAG_IN[ch] : DRAG_OUT[ch], dt);
    }
    const pa = inside && !hiddenNow() && !reduced ? 1 : 0;
    if (reduced) {
      ptr.x = ptr.tx; ptr.y = ptr.ty; ptr.a = 0; ptr.vx = ptr.vy = ptr.va = 0;
    } else {
      [ptr.x, ptr.vx] = springAdvance(ptr.x, ptr.vx, ptr.tx, SPRING_PTR, dt);
      [ptr.y, ptr.vy] = springAdvance(ptr.y, ptr.vy, ptr.ty, SPRING_PTR, dt);
      [ptr.a, ptr.va] = springAdvance(ptr.a, ptr.va, pa, SPRING_PTR, dt);
    }
    const settled = Math.abs(geo.w - t.w) < 0.05 && Math.abs(geo.vw) < 0.5
      && Math.abs(geo.h - t.h) < 0.05 && Math.abs(geo.vh) < 0.5
      && Math.abs(geo.r - t.r) < 0.05 && Math.abs(geo.vr) < 0.5
      && Math.abs(geo.ty - t.ty) < 0.05 && Math.abs(geo.vty) < 0.5
      && Math.abs(veil.o - vo) < 0.001 && Math.abs(veil.vo) < 0.01
      && Math.abs(veil.s - vs) < 0.001 && Math.abs(veil.vs) < 0.01
      && Math.abs(micro.v - mt) < 0.001 && Math.abs(micro.vv) < 0.01
      && Math.abs(ptr.x - ptr.tx) < 0.2 && Math.abs(ptr.vx) < 1
      && Math.abs(ptr.y - ptr.ty) < 0.2 && Math.abs(ptr.vy) < 1
      && Math.abs(ptr.a - pa) < 0.004 && Math.abs(ptr.va) < 0.02
      && gripSettled();
    if (settled) { snapGeo(); return; }
    applyGeo();
    springRAF = requestAnimationFrame(springTick);
  }
  function kickSpring() {
    if (!springRAF) { springLast = performance.now(); springRAF = requestAnimationFrame(springTick); }
  }
  document.body.classList.add('js-spring');
  const popEl = $('pop');
  const popIsland = $('popIsland');
  const popAlpha = $('popAlpha');
  const popAlphaOut = $('popAlphaOut');
  const popGw = $('popGw');
  const popGwTest = $('popGwTest');
  const popGwOut = $('popGwOut');
  const popHotkey = $('popHotkey');
  const popHotkeyState = $('popHotkeyState');
  let hkRecording = false, hkSaved = '', hkSeq = 0;
  function setHkState(kind, text) {
    if (!popHotkeyState) return;
    popHotkeyState.textContent = text || '';
    popHotkeyState.dataset.kind = kind || '';
  }
  let gearBtn = null;
  let islandMode = true, expanded = false, inside = false, ignoring = null, dock = 'top';
  let locked = false;
  let expandTimer = 0, collapseTimer = 0, alphaSave = 0, asleep = 0;
  let pressing = false, dragging = false, popOpen = false;
  let focusInside = false;   // 焦点在卡片/弹层里（键盘用户，防自动收起）
  let unmorphT = 0;          // 吸附时临时禁过渡的定时器（连续换停靠要能取消）
  let pinned = false;        // 键盘入口（Ctrl+Alt+R / 托盘）打开：钉住不收，直到用户动它
  let navMode = 'ptr';       // 输入模态：ptr / kbd（:focus-visible 会被之前的鼠标点击污染，自己记）

  const clampAlpha = (v) => Math.min(1, Math.max(0.90, Number.isFinite(Number(v)) ? Number(v) : 0.93));
  /* 命中区几何统一在 ui/shared.js（cardRectOf / islandRectOf）——
     v0.8.0 删掉了这里从来没人用的旧几何常量（CARD_W / CARD_H / CARD_Y / ISLE_W / ISLE_H / ISLE_Y / RAIL_W / RAIL_H / RAIL_Y / SIDE_CARD_Y） */
  const cardRect = () => window.Shared.cardRectOf(dock, innerWidth, innerHeight, islandMode);
  const islandRect = () => window.Shared.islandRectOf(dock, innerWidth, innerHeight, pillWidth());
  const activeRect = () => (!islandMode || expanded ? cardRect() : islandRect());
  const inRect = (r, x, y) => window.Shared.pointInRect(r, x, y);

  /* 命中区 = 可见形状 + 打开中的设置弹层（弹层在 dock-left 时会伸出卡片右缘 ~10px，
     两处必须用同一个矩形，否则鼠标停在弹层边缘会被判成「出卡」→ 穿透/收起打架） */
  function interactiveRect() {
    const r = activeRect();
    if (!popOpen) return r;
    const p = popEl.getBoundingClientRect();
    return window.Shared.mergeRects(r, { x: p.left, y: p.top, w: p.width, h: p.height });
  }
  function publishRect() {
    const r = interactiveRect();
    window.perch.setHitRect({ x: r.x, y: r.y, w: r.w, h: r.h });
  }
  function setIgnore(v) {
    /* 不再按 islandMode 短路：非岛模式窗口四周 12px 透明边也要穿透，否则会静默吞掉对下层的点击 */
    v = !!v && !pinned;   // 键盘入口钉住时不能被主进程轮询判成「指针在外面」而变穿透
    if (v === ignoring) return;
    ignoring = v;
    window.perch.setIgnoreMouse(v);
  }
  function clearTimers() {
    clearTimeout(expandTimer); expandTimer = 0;
    clearTimeout(collapseTimer); collapseTimer = 0;
  }
  function syncClasses() {
    document.body.classList.toggle('island-mode', islandMode);
    document.body.classList.toggle('expanded', expanded);
    document.body.classList.toggle('collapsed', islandMode && !expanded);
    /* 收起态内容不可见：让里面的按钮退出 Tab 序，焦点环不会画在 opacity:0 的层上 */
    if (sheetEl) sheetEl.toggleAttribute('inert', !expanded);
  }
  function setExpanded(v) {
    v = !!v;
    if (v === expanded) return;
    if (!v) { holdTarget = geoTarget(); holdUntil = performance.now() + 20; }
    else veilHoldUntil = performance.now() + 60;
    expanded = v;
    if (!v) { closePop(); if (window.__ovReady) closeOverlays(); }
    if (v) {
      /* U2：展开瞬间先补齐被折叠期间跳过的舞台 DOM，再让所有在途请求接管进飞点动画 */
      pDraw();
      joinLivePlays();
    }
    syncClasses();
    publishRect();
    setIgnore(!inside);
    kickSpring();
  }
  function scheduleExpand() {
    if (!islandMode || expanded || pressing || dragging) return;
    clearTimeout(expandTimer);
    expandTimer = setTimeout(() => {
      expandTimer = 0;
      if (!islandMode || expanded || pressing || dragging || !inside) return;
      document.body.classList.remove('kbd-open');
      setExpanded(true);
    }, 80);
  }
  function scheduleCollapse() {
    if (!islandMode || !expanded) return;
    clearTimeout(collapseTimer);
    collapseTimer = setTimeout(() => {
      collapseTimer = 0;
      if (!islandMode || !expanded || inside || pressing || dragging || popOpen || focusInside || pinned) return;
      setExpanded(false);
    }, 450);
  }
  function setInside(v, src) {
    v = !!v;
    if (v === inside) { if (src === 'open-panel') setIgnore(!v); return; }
    inside = v;
    if (dragging) return; // 拖动中不切穿透、不收
    if (v) {
      clearTimeout(collapseTimer); collapseTimer = 0;
      setIgnore(false);
      if (islandMode && !expanded) scheduleExpand();
    } else {
      clearTimeout(expandTimer); expandTimer = 0;
      setIgnore(true);
      if (islandMode && expanded) scheduleCollapse();
    }
    kickSpring();
  }

  /* 岛上的摘要：12 次 · 3.2万 */
  let islandSig = '';
  function updateIsland() {
    if (!islandSum) return;
    const sig = today ? (today.calls || 0) + '|' + (tokensOf(today) || 0) : '';
    if (sig === islandSig) return;
    islandSig = sig;
    islandSum.replaceChildren();
    if (!today) return;
    islandSum.append(String(today.calls || 0), ' 次 · ', el('b', '', fmtN(tokensOf(today) || 0).replace(/\s+/g, '')));
  }

  /* ── v0.5.0：胶囊/竖轨 Live Activity · 悬停统计 · 最近路由抽屉 · 配额微条 ── */
  const islandEl = $('island');
  const islandLive = $('islandLive');
  const islandAgent = $('islandAgent');
  const islandBirdEl = document.querySelector('.island .island-bird');
  let liveTimer = 0, liveSeenAt = 0, islandLiveSig = '', islandAgentSig = '';
  const liveRoutes = () => [...routes.values()].filter((r) => !r.done).sort((a, b) => b.id - a.id);
  function setPillWide(on) {
    const next = !!on && !isSide() && islandMode && !expanded;
    if (next === pillLiveWide) return;
    pillLiveWide = next;
    if (islandEl) islandEl.style.setProperty('--pill-w', (next ? PILL_LIVE_W : PILL_IDLE_W) + 'px');
    publishRect();
    kickSpring();
  }
  function liveElapsed(r) {
    const ms = Number.isFinite(r.liveMs) && r.liveMs > 0 ? r.liveMs : Math.max(0, Date.now() - (Number(r.time) || Date.now()));
    return (ms / 1000).toFixed(1) + 's';
  }
  /* v0.7.0 胶囊 Live：在途时喜鹊图标交叉淡出、活跃 Agent 图标 90–240ms 淡入（scale .84→1）；
     没有在途就换回喜鹊。只在岛收起时有意义（展开卡/常显卡不跑）。 */
  function setIslandAgent(top) {
    if (!islandAgent) return;
    const ag = top ? agentOf(top.agent) : null;
    /* v0.8.0：签名不带 top.id —— 同一 Agent 连续请求不重播交叉淡入 */
    const sig = top ? (ag && ag.icon) + '|' + srcOf(top) : '';
    if (sig === islandAgentSig) return;
    islandAgentSig = sig;
    islandAgent.classList.remove('live');
    if (!top) {
      islandAgent.replaceChildren();
      if (islandBirdEl) islandBirdEl.classList.remove('hide');
      return;
    }
    // 先让旧图标按 0–120ms 退，再换内容并 90–240ms 进（下一次 rAF 触发 transition）
    requestAnimationFrame(() => {
      islandAgent.replaceChildren(icon(ag && ag.icon, whoText(top), hueOf(srcOf(top))));
      islandAgent.style.setProperty('--agent', hueOf(srcOf(top)));
      islandAgent.classList.add('live');
      if (islandBirdEl) islandBirdEl.classList.add('hide');
    });
  }
  const islandDotEl = $('islandDot');
  /* U2：收尾 2s 窗口里胶囊状态点的柔光提示（重试过=琥珀 warn，失败=红 bad） */
  function setIslandDotFlash(kind) {
    if (!islandDotEl) return;
    islandDotEl.classList.toggle('flash-warn', kind === 'warn');
    islandDotEl.classList.toggle('flash-bad', kind === 'bad');
  }
  function renderIslandLive() {
    if (!islandLive) return;
    /* 只在「岛收起」时需要：隐藏 / 常显卡 / 展开卡都不该跑 250ms 定时器 */
    if (hiddenNow() || !islandMode || expanded) {
      if (liveTimer) { clearInterval(liveTimer); liveTimer = 0; }
      islandLive.hidden = true;
      islandSum.hidden = false;
      setIslandAgent(null);
      setIslandDotFlash('');
      setPillWide(false);
      return;
    }
    const live = liveRoutes();
    if (live.length) {
      liveSeenAt = Date.now();
      const top = live[0];
      const topHue = hueOf(srcOf(top));
      const sig = live.map((r) => r.id).join(',') + '|' + dock + '|' + liveElapsed(top) + '|' + (privacyOn ? 'p' : '');
      setIslandAgent(top);
      setIslandDotFlash('');
      setPillWide(true);
      if (sig !== islandLiveSig) {
        islandLiveSig = sig;
        islandLive.replaceChildren();
        if (dock === 'top' || dock === 'bottom') {
          /* v0.9.0：动态加宽胶囊（222px）内含 3 柱流式信号频谱 + 调用方 + 并发 +N + 计时 */
          const eq = el('span', 'il-eq');
          eq.setAttribute('aria-hidden', 'true');
          eq.style.setProperty('--agent', topHue);
          eq.append(el('i'), el('i'), el('i'));
          islandLive.append(eq, el('span', 'il-name', maskLine(whoText(top), top)));
          if (live.length > 1) islandLive.append(el('span', 'il-more', '+' + (live.length - 1)));
          islandLive.append(el('span', 'il-t', liveElapsed(top)));
        } else {
          for (const r of live.slice(0, 3)) {
            const d = el('i', 'il-dot');
            d.style.setProperty('--agent', hueOf(srcOf(r)));
            islandLive.append(d);
          }
        }
      }
      islandLive.hidden = false;
      islandSum.hidden = true;
      if (!liveTimer) liveTimer = setInterval(renderIslandLive, 250);
      return;
    }
    /* 请求结束不要立刻跳回统计：留 2s，避免一闪而过 */
    if (liveSeenAt && Date.now() - liveSeenAt < 2000) {
      setIslandAgent(null);
      setPillWide(false);
      /* U2：刚结束的请求若重试过（琥珀）或失败（红），在 2s 收尾窗口里给状态点一圈柔光 */
      const last = [...routes.values()].sort((a, b) => b.id - a.id)[0];
      setIslandDotFlash(last ? (last.error ? 'bad' : ((last.tries || []).length > 1 ? 'warn' : '')) : '');
      if (!liveTimer) liveTimer = setInterval(renderIslandLive, 250);
      return;
    }
    if (liveTimer) { clearInterval(liveTimer); liveTimer = 0; }
    islandLiveSig = '';
    setIslandAgent(null);
    setIslandDotFlash('');
    setPillWide(false);
    islandLive.hidden = true;
    islandSum.hidden = false;
    updateIsland();
  }

  /* 在途流光：弹簧停稳后 drawSurface 不再被调用 → 单独用 30fps rAF 驱动 uTime，请求结束补画一帧清掉 */
  let flowRAF = 0, flowLastDraw = 0;
  /* v0.8.0：inSight 已在顶部声明；隐藏/收起统一看 hiddenNow() */
  /* flowAlpha 不再 0↔0.55 硬切：280ms 弹簧淡入/淡出（reduced-motion 直接到值） */
  const FLOW_SPRING = { r: 0.28, z: 1.0 };
  let flowAnimRAF = 0, flowAnimLast = 0;
  function flowTarget() { return liveRoutes().length > 0 && !hiddenNow() ? 0.55 : 0; }
  function flowAnim(ts) {
    flowAnimRAF = 0;
    const dt = flowAnimLast ? Math.min(0.05, Math.max(0.001, (ts - flowAnimLast) / 1000)) : 1 / 60;
    flowAnimLast = ts;
    const t = prefersReduced() ? 0 : flowTarget();
    if (prefersReduced()) { flowA = t; flowAV = 0; drawSurface(); flowAnimLast = 0; return; }
    [flowA, flowAV] = springAdvance(flowA, flowAV, t, FLOW_SPRING, dt);
    drawSurface();
    if (Math.abs(flowA - t) > 0.002 || Math.abs(flowAV) > 0.02) flowAnimRAF = requestAnimationFrame(flowAnim);
    else { flowA = t; flowAV = 0; flowAnimLast = 0; drawSurface(); }
  }
  function kickFlowAnim() {
    const t = prefersReduced() ? 0 : flowTarget();
    if (flowAnimRAF) return;
    if (Math.abs(flowA - t) < 0.001 && Math.abs(flowAV) < 0.01) return;
    flowAnimLast = 0;
    flowAnimRAF = requestAnimationFrame(flowAnim);
  }
  function flowNeeded() { return liveRoutes().length > 0 && !hiddenNow() && !prefersReduced(); }
  function flowTick(ts) {
    flowRAF = 0;
    if (!flowNeeded()) { drawSurface(); kickFlowAnim(); return; }
    if (ts - flowLastDraw >= 33) { flowLastDraw = ts; drawSurface(); }
    flowRAF = requestAnimationFrame(flowTick);
  }
  function ensureFlow() {
    kickFlowAnim();
    if (flowNeeded()) {
      if (!flowRAF) { flowLastDraw = 0; flowRAF = requestAnimationFrame(flowTick); }
    } else {
      if (flowRAF) { cancelAnimationFrame(flowRAF); flowRAF = 0; }
      drawSurface();
    }
  }

  /* 配额：provider → 最紧的一条配额窗口，返回 U1 完整摘要
     {ratio, err, pct, display, windowName, resetsAt, plan, error}（纯函数在 ui/shared.js） */
  let quotaRows = [];
  function quotaFor(key, sub) {
    return window.Shared.tightestQuota(quotaRows, key, sub);
  }
  /* U1 芯片悬停 title：
     供应商 · 账号（套餐）／窗口名 剩余百分比 · 重置倒计时／账号异常显示简洁原因 */
  function quotaTitle(d, q) {
    const base = d.name + (d.sub ? ' · ' + d.sub : '');
    if (!q) return base;
    if (q.err) return base + '\n账号异常：' + (window.Shared.maskText(q.error) || '配额不可用');
    const head = base + (q.plan ? '（' + q.plan + '）' : '');
    const pct = q.display || ((q.pct != null ? q.pct : Math.round(q.ratio * 100)) + '%');
    const reset = q.resetsAt ? window.Shared.fmtResetIn(q.resetsAt, Date.now(), q.resetMode === 'runsOut' ? '用完' : '重置') : '';
    const line2 = [q.windowName, '剩余 ' + pct].filter(Boolean).join(' ') + (reset ? ' · ' + reset : '');
    return head + '\n' + line2;
  }

  /* 头部悬停微浮层：3×2 网格，全中文标签，锚在 .pr-today 正下方 */
  const prStats = el('div', 'pr-stats');
  prStats.hidden = true;
  sheetEl.append(prStats);
  let statsTimer = 0, statsHideTimer = 0;
  /* U4：极简 SVG Sparkline —— 最近 ≤16 次已完成路由的耗时曲线 + 柔光渐变底 + 右侧中位标尺。
     无样本隐藏；x 均分、y 按 min/max 归一留 ±1.5px，线 1.5px round cap/join（颜色走 CSS 变量）。 */
  function sparkSvg(msList) {
    let vals = (msList || []).filter((v) => Number.isFinite(v) && v > 0).slice(-16);
    if (!vals.length) return '';
    if (vals.length === 1) vals = [vals[0], vals[0]];
    const W = 194, H = 18, PAD = 2.5;
    const min = Math.min(...vals), max = Math.max(...vals);
    const yOf = (v) => (max === min ? H / 2 : PAD + (1 - (v - min) / (max - min)) * (H - PAD * 2));
    const n = vals.length;
    const pts = vals.map((v, i) => [PAD + (i * (W - PAD * 2)) / (n - 1), yOf(v)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = d + ' L' + pts[n - 1][0].toFixed(1) + ' ' + H + ' L' + pts[0][0].toFixed(1) + ' ' + H + ' Z';
    const sorted = [...vals].sort((a, b) => a - b);
    const med = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
    const medY = yOf(med);
    const lastPt = pts[n - 1];
    return '<div class="spark" title="最近 ' + vals.length + ' 次耗时 · 中位 ' + fmtMs(med) + '">'
      + '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">'
      + '<defs><linearGradient id="spkGrad" x1="0" y1="0" x2="0" y2="1"><stop class="s1" offset="0"/><stop class="s2" offset="1"/></linearGradient></defs>'
      + '<line class="med-line" x1="' + PAD + '" y1="' + medY.toFixed(1) + '" x2="' + (W - PAD).toFixed(1) + '" y2="' + medY.toFixed(1) + '"/>'
      + '<path class="area" d="' + area + '" fill="url(#spkGrad)"/>'
      + '<path class="line" d="' + d + '"/>'
      + '<circle class="end-dot" cx="' + lastPt[0].toFixed(1) + '" cy="' + lastPt[1].toFixed(1) + '" r="2.1"/></svg>'
      + '<span class="med">中位 ' + fmtMs(med) + '</span></div>';
  }
  /* sample 只给探针用（真数据没到的日子也能验单位/格式），线上调用不传 */
  function statsHtml(sample) {
    const t = sample || today || {};
    const cost = t.cost ? '$' + Number(t.cost).toFixed(2) : '—';
    const hit = t.cacheHit ? Math.round(t.cacheHit * 100) + '%' : '—';
    const ttft = t.timed ? (t.ttftMs / t.timed / 1000).toFixed(2) + 's' : '—';
    /* 吐字速度补单位：token/s */
    const tps = t.decodeMs ? (t.decodeOut / (t.decodeMs / 1000)).toFixed(1) + ' t/s' : '—';
    const rows = [['今日花费', cost], ['缓存命中', hit], ['缓存读取', fmtN(t.cacheRead || 0)],
      ['重试 · 错误', (t.retried || 0) + ' · ' + (t.errors || 0)], ['平均首字', ttft], ['吐字速度', tps]];
    const grid = rows.map(([k, v]) => '<span><i>' + k + '</i><b>' + v + '</b></span>').join('');
    const ms = sample && Array.isArray(sample.spark) ? sample.spark
      : [...routes.values()].filter((r) => r.done && Number.isFinite(r.ms) && r.ms > 0).sort((a, b) => a.id - b.id).map((r) => r.ms);
    return grid + sparkSvg(ms);
  }
  function openStats() {
    clearTimeout(statsTimer);
    statsTimer = setTimeout(() => {
      /* ⑭ 三者严格互斥：统计浮层打开时关掉设置弹层 / 抽屉 */
      if (popOpen) closePop();
      if (!prDrawer.hidden) toggleDrawer(false);
      prStats.innerHTML = statsHtml();
      prStats.hidden = false;
      requestAnimationFrame(() => prStats.classList.add('open'));
      document.body.classList.add('stats-open');
    }, 150);
  }
  function hideStatsNow() {
    clearTimeout(statsTimer);
    prStats.classList.remove('open');
    document.body.classList.remove('stats-open');
    clearTimeout(statsHideTimer);
    statsHideTimer = setTimeout(() => { prStats.hidden = true; }, 110);
  }
  /* 复制反馈：头部右侧「已复制」1.2s（芯片点击 / 抽屉行共用一套） */
  const copyFlash = el('span', 'copy-flash', '已复制');
  sheetEl.append(copyFlash);
  let copyFlashTimer = 0;
  function copyText(text) {
    try { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {}); } catch { /* ignore */ }
    copyFlash.classList.add('show');
    clearTimeout(copyFlashTimer);
    copyFlashTimer = setTimeout(() => copyFlash.classList.remove('show'), 1200);
  }
  /* v0.8.0 ⑬：悬停区 = 触发器（.pr-today/.rt-livedot）∪ 浮层本身（.pr-stats）。
     离开到联合区之外（relatedTarget 不在联合区）才关——原来 mouseout 只认触发器，
     指针进了 .pr-stats 后离开永远不触发隐藏，浮层卡死在屏幕上。 */
  const STATS_ZONE = '.pr-today, .rt-livedot, .pr-stats';
  /* P2-1：mouseover 只认触发器（.pr-stats 在浮层内移动会每 150ms 重建 innerHTML）；
     mouseout 关闭判定仍用联合区 STATS_ZONE */
  sheetEl.addEventListener('mouseover', (e) => {
    if (!e.target.closest || !e.target.closest('.pr-today, .rt-livedot')) return;
    clearTimeout(statsHideTimer);
    openStats();
  });
  sheetEl.addEventListener('mouseout', (e) => {
    if (!e.target.closest || !e.target.closest(STATS_ZONE)) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(STATS_ZONE) : null;
    if (to) return;   // 还在联合区里（触发器 ↔ 浮层）不关
    hideStatsNow();
  });

  /* 最近路由抽屉：点喜鹊圆核展开 5 条，点行复制摘要 + 「已复制 ✓」1.2s */
  const prDrawer = el('div', 'pr-drawer');
  prDrawer.hidden = true;
  sheetEl.append(prDrawer);
  window.__ovReady = true;
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  /* 人性化耗时：<1000ms → 480ms；≥1s → 1.7s */
  function fmtMs(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '—';
    return ms < 1000 ? Math.round(ms) + 'ms' : (ms / 1000).toFixed(1) + 's';
  }
  /* trace 随时会重画抽屉：已复制 ✓ 的 1.2s 窗口记在时间戳上，重画不丢 */
  let drawerCopyUntil = 0, drawerTipTimer = 0;
  /* U4：抽屉上限 5→12 条；存在失败/重试时头部出现「仅异常」过滤胶囊 */
  let drawerOnlyBad = false;
  const isBadRoute = (r) => !!(r && (r.error || ((r.tries || []).length > 1)));
  function drawerHtml() {
    const all = [...routes.values()].sort((a, b) => b.id - a.id).slice(0, 12);
    const hasIssue = all.some(isBadRoute);
    const activeFilter = drawerOnlyBad && hasIssue;
    const rs = activeFilter ? all.filter(isBadRoute) : all;
    const head = '<div class="dr-head"><span class="dr-title">最近路由 · ' + rs.length + ' 条</span>' +
      (hasIssue ? '<button class="dr-filter' + (activeFilter ? ' on' : '') + '" type="button" aria-pressed="' + (activeFilter ? 'true' : 'false') + '" title="只看失败与重试">仅异常</button>' : '') +
      '<span class="dr-copy">' + (Date.now() < drawerCopyUntil ? '已复制 ✓' : '') + '</span><button class="dr-close" type="button" aria-label="关闭">×</button></div>';
    /* 头固定、行列表自己滚：抽屉占 top 32 → bottom 8，行数再多也不会把标题顶出窗口 */
    const list = (body) => '<div class="dr-list">' + body + '</div>';
    if (!rs.length) return head + list('<div class="dr-empty">' + (activeFilter ? '没有异常请求' : '还没有请求') + '</div>');
    return head + list(rs.map((r) => {
      const tries = r.tries || [];
      const tr = tries[tries.length - 1];
      const seat = tr ? pSeat(r, tr) : null;
      /* U3：隐私遮罩下抽屉里的账号也脱敏 */
      const who = seat ? [seat.name, seat.sub ? maskAcct(seat.sub) : ''].filter(Boolean).join(' · ') : (r.provider || '?');
      const model = [r.model, r.effort].filter(Boolean).join('/') || '—';
      const ag = agentOf(r.agent);
      const retry = tries.length > 1;
      const cls = 'dr-row' + (r.error ? ' bad' : retry ? ' retry' : '');
      return '<button class="' + cls + '" data-id="' + r.id + '">' +
        '<span class="dr-ic">' + icon(ag && ag.icon, whoText(r), hueOf(srcOf(r))).outerHTML + '</span>' +
        '<span class="dr-m"><i class="dr-sdot"></i>' + escHtml(model) +
        (retry ? '<span class="dr-tries">×' + tries.length + '</span>' : '') + '</span>' +
        '<span class="dr-w">' + escHtml(who) + '</span>' +
        '<span class="dr-t">' + escHtml(fmtMs(r.ms)) + '</span>' +
        (r.error ? '<span class="dr-e">' + escHtml((privacyOn ? window.Shared.maskText(r.error) : String(r.error)).slice(0, 80)) + '</span>' : '') +
        '</button>';
    }).join('') + '</div>');
  }
  /* trace 随时重画：.dr-list 自己滚，换 innerHTML 会跳回顶部 → 重画前记、重画后还 */
  function paintDrawer() {
    const old = prDrawer.querySelector('.dr-list');
    const keep = old ? old.scrollTop : 0;
    prDrawer.innerHTML = drawerHtml();
    const next = prDrawer.querySelector('.dr-list');
    if (next && keep) next.scrollTop = keep;
  }
  let drawerCloseTimer = 0;
  function toggleDrawer(force) {
    const open = force === undefined ? prDrawer.hidden : !!force;
    if (open === !prDrawer.hidden) return;
    clearTimeout(drawerCloseTimer);
    if (open) {
      /* ⑭ 互斥：开抽屉先关弹层与统计浮层 */
      if (popOpen) closePop();
      hideStatsNow();
      drawerOnlyBad = false;
      prDrawer.innerHTML = drawerHtml();
      prDrawer.hidden = false;
      requestAnimationFrame(() => prDrawer.classList.add('open'));
      document.body.classList.add('drawer-open');
    } else {
      prDrawer.classList.remove('open');
      document.body.classList.remove('drawer-open');
      drawerCopyUntil = 0;
      clearTimeout(drawerTipTimer);
      drawerCloseTimer = setTimeout(() => { prDrawer.hidden = true; }, 130);
    }
  }
  pHub.addEventListener('click', (e) => { e.stopPropagation(); hideStatsNow(); toggleDrawer(); });
  pHub.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); e.stopPropagation();
    hideStatsNow(); toggleDrawer();
  });
  prDrawer.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.dr-close')) { toggleDrawer(false); return; }
    if (e.target.closest && e.target.closest('.dr-filter')) { drawerOnlyBad = !drawerOnlyBad; paintDrawer(); return; }
    const row = e.target.closest('.dr-row');
    if (!row) return;
    const r = routes.get(Number(row.dataset.id));
    if (!r) return;
    const errText = r.error ? (privacyOn ? window.Shared.maskText(r.error) : String(r.error)) : '';
    const text = [r.model, r.effort, r.provider, r.tries && r.tries.length ? r.tries.length + ' 次' : '', errText].filter(Boolean).join(' | ');
    try { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {}); } catch { /* ignore */ }
    drawerCopyUntil = Date.now() + 1200;
    const tip = prDrawer.querySelector('.dr-copy');
    if (tip) tip.textContent = '已复制 ✓';
    clearTimeout(drawerTipTimer);
    drawerTipTimer = setTimeout(() => {
      drawerCopyUntil = 0;
      const t = prDrawer.querySelector('.dr-copy');
      if (t) t.textContent = '';
    }, 1200);
  });
  function closeOverlays() { toggleDrawer(false); hideStatsNow(); }
  sheetEl.addEventListener('click', (e) => {
    if (e.target.closest && (e.target.closest('.ps-hub') || e.target.closest('.pr-drawer') || e.target.closest('.pr-stats'))) return;
    if (!prDrawer.hidden) toggleDrawer(false);
  });

  /* 设置弹层 */
  let popCloseTimer = 0;
  function fitPop() {
    /* 展开后必须完整落在窗口里（173px 高）：top>=4 && bottom<=innerHeight-4。
       四个停靠统一挂 top 41（头部下沿 + 5，不压「打开路由」/齿轮）；只有窗口变矮
       或弹层变高时才上推兜底。 */
    popEl.style.top = '';
    popEl.style.bottom = '';
    const r = popEl.getBoundingClientRect();
    const H = innerHeight;
    let top = 41;
    if (top + r.height > H - 4) top = Math.max(4, H - 4 - r.height);
    popEl.style.top = top + 'px';
  }
  function togglePop(force) {
    const open = force === undefined ? popEl.hidden : !!force;
    if (open === popOpen) return;
    popOpen = open;
    clearTimeout(popCloseTimer);
    if (open) {
      /* ⑭ 互斥：开设置弹层先关抽屉与统计浮层 */
      hideStatsNow();
      if (!prDrawer.hidden) toggleDrawer(false);
      popEl.hidden = false;
      requestAnimationFrame(() => {
        popEl.classList.add('open');
        fitPop();
        publishRect();
      });
    } else {
      popEl.classList.remove('open');
      popEl.classList.add('closing');
      popCloseTimer = setTimeout(() => {
        popEl.hidden = true;
        popEl.classList.remove('closing');
        publishRect();
      }, 110);
    }
    publishRect();   // 弹层开着时把它并进命中区（dock-left 会伸出卡片右缘）
    if (gearBtn) { gearBtn.classList.toggle('on', open); gearBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    if (open) { clearTimeout(collapseTimer); collapseTimer = 0; }
  }
  function closePop() { if (popOpen) togglePop(false); }
  /* 键盘：Esc 先关弹层（焦点还给齿轮），没有弹层时收起卡片 */
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!prDrawer.hidden) { toggleDrawer(false); hideStatsNow(); e.preventDefault(); return; }
    if (popOpen) {
      closePop();
      if (gearBtn) gearBtn.focus();
      focusInside = false;   // 关掉弹层后不要拦住自动收起（齿轮不算内容焦点）
      e.preventDefault();
    } else if (islandMode && expanded) {
      pinned = false;
      setExpanded(false);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      e.preventDefault();
    }
  });
  /* 只有「键盘焦点」进到卡片内容里才豁免自动收起：
     鼠标点按钮也会给焦点（Windows），那种情况下卡片必须照常收起。
     齿轮是外壳控件不算内容。 */
  const focusRoots = () => '.sheet, .pop';
  const isFocusInside = () => {
    if (navMode !== 'kbd') return false;   // 鼠标操作下不许把卡钉住（含按钮拿到焦点的情况）
    const a = document.activeElement;
    if (!a || !a.closest || !a.closest(focusRoots())) return false;
    if (a.closest('.gear')) return false;
    return true;
  };
  document.addEventListener('focusin', () => {
    focusInside = isFocusInside();
    if (focusInside) { clearTimeout(collapseTimer); collapseTimer = 0; }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      focusInside = isFocusInside();
      if (!focusInside && islandMode && expanded) scheduleCollapse();
    }, 0);
  });
  popIsland.addEventListener('change', () => window.perch.patchSettings({ island: popIsland.checked }));
  popAlpha.addEventListener('input', () => {
    const v = clampAlpha(Number(popAlpha.value) / 100);
    /* 滑杆要立刻反映到 SDF 面上：只写 --card-alpha 的话只有内层 DOM 跟着变，
       外面的形变面要等 160ms 去抖 + IPC 回来才跳一下 */
    cardAlpha = v;
    kickSpring();
    document.documentElement.style.setProperty('--card-alpha', v.toFixed(2));
    /* 轨道填充色跟随滑块位置（--v 百分比） */
    popAlpha.style.setProperty('--v', Math.round((Number(popAlpha.value) - 90) / 10 * 100) + '%');
    popAlphaOut.textContent = Math.round(v * 100) + '%';
    if (alphaSave) clearTimeout(alphaSave);
    alphaSave = setTimeout(() => { alphaSave = 0; window.perch.patchSettings({ alpha: v }); }, 160);
  });
  popAlpha.addEventListener('change', () => window.perch.patchSettings({ alpha: clampAlpha(Number(popAlpha.value) / 100) }));

  /* 网关地址：改了立刻落盘；「测试」直接打一次 usage 验证连通 */
  if (popGwTest) {
    popGwTest.addEventListener('click', async () => {
      popGwOut.textContent = '测试中…';
      let r = null;
      try { r = await window.perch.testGateway(popGw.value.trim()); } catch { /* ignore */ }
      popGwOut.textContent = r && r.ok
        ? '联通了 · 今日 ' + (r.calls || 0) + ' 次调用'
        : '失败：' + ((r && (r.error || ('HTTP ' + r.status))) || '未知错误');
    });
  }
  if (popGw) {
    popGw.addEventListener('change', () => window.perch.patchSettings({ gateway: popGw.value.trim() }));
  }
  /* U5 快捷键录制器：聚焦即录、按键规范化成 Electron Accelerator、Esc 取消不改值，
     提交后行内绿色「已生效」/ 红色「已被占用或无效」（以主进程注册结果为准） */
  if (popHotkey) {
    const startHotkeyRec = () => {
      if (hkRecording) return;
      hkRecording = true;
      hkSaved = popHotkey.value || '';
      popHotkey.classList.add('recording');
      popHotkey.value = '';
      popHotkey.placeholder = '按下组合键…';
      setHkState('', '');
    };
    popHotkey.addEventListener('focus', startHotkeyRec);
    /* 窗口未激活时第一次点击只给窗口焦点、focus 事件可能晚到：pointerdown 也进入录制 */
    popHotkey.addEventListener('pointerdown', startHotkeyRec);
    popHotkey.addEventListener('blur', () => {
      /* 失焦（没按到有效组合键）：恢复原值并退出录制 */
      if (hkRecording) {
        hkRecording = false;
        popHotkey.classList.remove('recording');
        popHotkey.value = hkSaved;
        popHotkey.placeholder = hkSaved || 'Control+Alt+R';
      }
    });
    popHotkey.addEventListener('keydown', (e) => {
      if (!hkRecording) return;
      if (e.key === 'Escape') {
        /* Esc 只取消录制：不改原值，也不让全局 Esc 收起卡片/关弹层 */
        e.preventDefault(); e.stopPropagation();
        hkRecording = false;
        popHotkey.classList.remove('recording');
        popHotkey.value = hkSaved;
        popHotkey.placeholder = hkSaved || 'Control+Alt+R';
        setHkState('', '');
        popHotkey.blur();   // 让下一次点击能重新触发 focus 开始录制
        return;
      }
      const acc = window.Shared.keyEventToAccelerator(e);
      if (!acc) { e.preventDefault(); e.stopPropagation(); return; }   // 只按了修饰键：继续等主键
      e.preventDefault(); e.stopPropagation();
      hkRecording = false;
      popHotkey.classList.remove('recording');
      popHotkey.value = acc;
      popHotkey.placeholder = acc;
      popHotkey.blur();   // 提交后让出焦点：再点一次即可重新录制
      const my = ++hkSeq;
      setHkState('pending', '应用中…');
      window.perch.patchSettings({ hotkey: acc }).then((st) => {
        if (my !== hkSeq) return;
        if (st && st.hotkey) { popHotkey.value = st.hotkey; popHotkey.placeholder = st.hotkey; }
        const ok = !st || st.hotkeyOk !== false;
        setHkState(ok ? 'ok' : 'bad', ok ? '已生效' : '已被占用或无效');
      }).catch(() => { if (my === hkSeq) setHkState('bad', '已被占用或无效'); });
    });
  }

  function applySettingsUI(st) {
    if (!st) return;
    /* U3 隐私遮罩状态 */
    const nextPrivacy = !!st.privacy;
    const privacyChanged = nextPrivacy !== privacyOn;
    privacyOn = nextPrivacy;
    const alpha = clampAlpha(st.alpha === undefined ? 0.93 : st.alpha);
    cardAlpha = alpha;
    document.documentElement.style.setProperty('--card-alpha', alpha.toFixed(2));
    const nextDock = ['top', 'bottom', 'left', 'right'].includes(st.dock) ? st.dock : 'top';
    const dockChanged = nextDock !== dock;
    if (dockChanged) {
      dock = nextDock;
      document.body.classList.toggle('dock-left', dock === 'left');
      document.body.classList.toggle('dock-right', dock === 'right');
      document.body.classList.toggle('dock-bottom', dock === 'bottom');
      clearTimers();
      expanded = false;
      inside = false;
      closePop();
      setIgnore(true);
      /* 吸附是硬切形态：.island 的入场过渡带 205ms 延迟（为 0.34s 收起配的），
         这里短暂挂 unmorph 把过渡清零，避免落点先出现一条空轨道 */
      clearTimeout(unmorphT);
      document.body.classList.add('unmorph');
      unmorphT = setTimeout(() => { unmorphT = 0; document.body.classList.remove('unmorph'); }, 80);
      /* 吸附落定、新形态已生效：解除提握冻结，让 7 通道从拖动态开始衰减 */
      dragGuardUntil = 0;
      kickSpring();
    }
    locked = !!st.lock;
    document.body.classList.toggle('locked', locked);
    if (st.theme && ['dark', 'light', 'system'].includes(st.theme)) { themeMode = st.theme; applyTheme(); }
    const nextIsland = st.island === undefined ? true : !!st.island;
    const enable = nextIsland && !islandMode;
    const disable = !nextIsland && islandMode;
    islandMode = nextIsland;
    if (disable) { clearTimers(); expanded = true; inside = false; closePop(); }
    /* 常显卡面（灵动岛关）时切停靠：dockChanged 上面把 expanded 清成 false 了，这里要还原——
       否则既不算「灵动岛收起」也不算 expanded，卡片只剩空壳（.sheet opacity 0） */
    if (dockChanged && !islandMode) expanded = true;
    if (enable) { clearTimers(); expanded = false; inside = false; }
    syncClasses();
    setIgnore(!inside);
    if (popIsland.checked !== islandMode) popIsland.checked = islandMode;
    const pct = Math.round(alpha * 100);
    if (document.activeElement !== popAlpha) popAlpha.value = String(pct);
    popAlpha.style.setProperty('--v', Math.round((pct - 90) / 10 * 100) + '%');
    popAlphaOut.textContent = pct + '%';
    updateIsland();
    if (popGw && st.gateway && document.activeElement !== popGw) popGw.value = st.gateway;
    if (popHotkey && st.hotkey && !hkRecording && document.activeElement !== popHotkey) {
      popHotkey.value = st.hotkey;
      popHotkey.placeholder = st.hotkey;
    }
    /* U5：主进程注册失败 → 行内红色标明；恢复正常后清掉红字 */
    if (popHotkeyState && !hkRecording) {
      if (st.hotkeyOk === false) setHkState('bad', '已被占用或无效');
      else if (popHotkeyState.dataset.kind === 'bad') setHkState('', '');
    }
    /* U3：隐私态变化 → 重绘头部徽标 + 舞台/抽屉遮罩 */
    if (privacyChanged) {
      headSig = '';
      renderPanel();
      if (!prDrawer.hidden) paintDrawer();
    }
    renderIslandLive();
    publishRect();
    if (!geoInit || dockChanged) { geoInit = true; snapGeo(); } else kickSpring();
  }
  function prewarm() {
    /* 预热靠 CSS 把 .morph 撑到 440×157：先摘掉 JS 写的内联几何，结束再 snap 回去 */
    morphEl.style.width = '';
    morphEl.style.height = '';
    morphEl.style.top = '';
    morphEl.style.borderRadius = '';
    document.body.classList.add('prewarm');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      /* 撤 prewarm 前先挂 unmorph（CSS 里禁过渡）：否则 .morph 从预热的
         440×149 播一遍 260ms「卡片→胶囊」收缩，启动能看见一条中间宽度。 */
      document.body.classList.add('unmorph');
      document.body.classList.remove('prewarm');
      snapGeo();
      publishRect();
      clearTimeout(unmorphT);
      unmorphT = setTimeout(() => { unmorphT = 0; document.body.classList.remove('unmorph'); }, 80);
    };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    /* 兜底：窗口还没显示时 rAF 可能被挂起（曾把 prewarm 卡死在透明态） */
    setTimeout(finish, 250);
  }
  window.perch.onInit((p) => { if (p && p.settings) { applySettingsUI(p.settings); applyTheme(); if (islandMode) prewarm(); } });
  window.perch.onSettings((st) => applySettingsUI(st));
  /* 键盘入口（Ctrl+Alt+R / 托盘「打开面板（聚焦）」）：展开并把焦点放到第一个操作按钮 */
  window.perch.onOpenPanel(() => {
    /* 键盘入口：Emil Kowalski 铁律 —— 快捷键直出跳过入场错峰动画 */
    pinned = true;
    navMode = 'kbd';
    document.body.classList.add('kbd-open');
    clearTimeout(collapseTimer); collapseTimer = 0;
    setInside(true, 'open-panel');
    setExpanded(true);
    setIgnore(false);
    publishRect();
    const first = document.querySelector('.morph > .sheet button');
    if (first) first.focus();
  });
  /* 用户一旦真的动它（鼠标进来/点一下/按 Esc/窗口失焦）就解除钉住 */
  const unpin = () => { if (!pinned) return; pinned = false; kickSpring(); };
  addEventListener('pointerdown', () => { navMode = 'ptr'; document.body.classList.remove('kbd-open'); unpin(); }, true);
  addEventListener('mousemove', () => { navMode = 'ptr'; }, true);
  addEventListener('keydown', () => { navMode = 'kbd'; }, true);
  window.perch.getSettings().then(applySettingsUI).catch(() => {});
  window.perch.onSnap((p) => {
    const edge = typeof p === 'string' ? p : ((p && p.edge) || '');
    document.body.dataset.snap = edge;
    if (!edge) return;
    /* 主进程拖动中每 32ms 推一次 line（窗口坐标，跟着窗口走）；老格式没有 line 就按命中盒兜底 */
    const r = (p && p.line) || activeRect();
    const st = document.body.style;
    st.setProperty('--snap-x', r.x + 'px');
    st.setProperty('--snap-y', r.y + 'px');
    st.setProperty('--snap-w', r.w + 'px');
    st.setProperty('--snap-h', r.h + 'px');
  });
  addEventListener('resize', () => { if (GL_ON) { PerchGL.resize(); drawSurface(); } });
  /* 跨不同缩放比的显示器时 Chromium 不一定派发 resize：监听 dppx 变化自己重配 canvas */
  function watchDpr() {
    try {
      const mq = matchMedia('(resolution: ' + (devicePixelRatio || 1) + 'dppx)');
      mq.addEventListener('change', () => { if (GL_ON) { PerchGL.resize(); drawSurface(); } watchDpr(); }, { once: true });
    } catch { /* 老引擎不支持就算了 */ }
  }
  watchDpr();
  window.perch.onPointer((p) => { if (p && typeof p.inside === 'boolean') setInside(p.inside, 'poll'); });

  /* hover：mousemove 自己命中测试（forward 下仍会收到），同时驱动悬停光标折射微光弹簧 */
  addEventListener('mousemove', (e) => {
    const hit = inRect(interactiveRect(), e.clientX, e.clientY);
    setInside(hit, 'mm');
    if (hit && !dragging && !prefersReduced()) {
      if (Math.abs(e.clientX - ptr.tx) > 0.5 || Math.abs(e.clientY - ptr.ty) > 0.5) {
        ptr.tx = e.clientX;
        ptr.ty = e.clientY;
        kickSpring();
      }
    }
  });

  /* 拖拽：收态拖岛、展态拖卡（非按钮区）；松手近中心自动吸附（main 里做）
     提握态（dragLive）由主进程在指针移动越过 3px 阈值时通知 —— 渲染层拿不到阈值。 */
  window.perch.onDrag((v) => {
    /* 松手那一瞬：pointerup 已经把 dragging 清了，主进程的 drag-end 事件随后到；
       若这时 dragging 还在 true，说明这条消息早于 pointerup（或来自纯点击）→ 不在这里清，
       交给 endDrag 的看门狗 */
    if (!v && dragging) return;
    setDragLive(!!v);
  });
  function endDrag() {
    pressing = false;
    if (!dragging) { kickSpring(); return; }
    dragging = false;
    document.body.classList.remove('dragging');
    window.perch.dragEnd();
    /* 吸附衔接：窗口马上要贴到屏幕边、settings 回来会换形态 → 先冻结提握通道 60ms，
       等新形态落定再从拖动态往下衰减（否则衰减跑一半被 dock 切换打断，光影双跳） */
    const edge = document.body.dataset.snap || '';
    /* v0.8.0：吸附边（含底边/顶边）与无边的跨停靠切换（侧边/底部拖回中间）都要先冻结通道等新形态落定 */
    if (window.Shared.dragGuardNeeded(edge, dock)) dragGuardUntil = performance.now() + 60;
    /* 拖动后重排悬停：拖到屏边松手该展开；拖回岛位松手该收起（原来拖完松手不再自动展开） */
    if (inside && islandMode && !expanded) scheduleExpand();
    else if (!inside && expanded) scheduleCollapse();
    /* 看门狗：主进程的 'drag' false 万一没到（窗口被销毁 / 焦点抖动），200ms 后自己清提握态 */
    clearTimeout(dragWatchdog);
    dragWatchdog = setTimeout(() => {
      dragWatchdog = 0;
      if (dragging || !dragLive) return;
      setDragLive(false);
    }, 200);
  }
  document.addEventListener('pointerdown', (e) => {
    if (locked) return;
    if (e.button !== 0) return;
    /* ⑮ 可点控件/浮层不吃拖拽：按钮、弹层、喜鹊圆核、芯片、抽屉、统计浮层 */
    if (e.target.closest('button, .pop, .ps-hub, .ps-node, .pr-drawer, .pr-stats')) return;
    if (popOpen) closePop();
    pressing = true;
    pressAt = performance.now();
    /* 90ms 后把目标切到 0.96 时要有人再踢一脚弹簧（rAF 可能已经 settled 停掉了） */
    setTimeout(() => { if (pressing && !dragLive) kickSpring(); }, 95);
    for (const ch of DRAG_CH) DHold[ch] = 0;   // 新的按下从当前值起算，不背上一轮拖动的延迟
    kickSpring();
    dragging = true;
    setDragLive(false);                    // 新一次按下从静止态起算（提握等主进程的 3px 通知）
    dragGuardUntil = 0;
    clearTimeout(dragWatchdog); dragWatchdog = 0;
    clearTimers();
    document.body.classList.add('dragging');
    /* 指针捕获挂在 document.body 上：.morph/.sheet 里的节点会被 renderPanel 重渲染替换掉，
       捕获跟着节点一起消失 → 拖拽锁死（收不到 pointerup） */
    try { document.body.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
    window.perch.dragBegin();
  });
  /* 捕获被系统收回（窗口失焦、节点被替换）也要收尾，否则 dragging 永远挂着 */
  document.addEventListener('lostpointercapture', () => endDrag());
  /* 窗口整体失焦（切到别的应用）也强制收尾 */
  addEventListener('blur', () => { pinned = false; endDrag(); });
  addEventListener('pointermove', () => { if (dragging) window.perch.dragMove(); });
  addEventListener('pointerup', () => { pressing = false; kickSpring(); endDrag(); });
  addEventListener('pointercancel', () => { pressing = false; kickSpring(); endDrag(); });
  addEventListener('contextmenu', (e) => { e.preventDefault(); window.perch.popupMenu(); });


  /* out of sight (window hidden to the tray): pause animations like magpie does */
  window.perch.onSight((v) => {
    const c = document.documentElement.classList;
    /* v0.8.0：inSight 由主进程 show/hide 同步（Electron backgroundThrottling:false 下
       win.hide() 不会改 document.hidden，原来所有 document.hidden 判断在托盘隐藏时都不生效） */
    inSight = !!v;
    if (!v) { pinned = false; endDrag(); }   // 隐藏到托盘时收尾，别把 dragging/pressing 挂在那里
    ensureFlow();
    c.toggle('magpie-out-of-sight', !v);
    clearTimeout(asleep); c.remove('magpie-asleep');
    if (!v) asleep = setTimeout(() => { c.add('magpie-asleep'); document.body.offsetWidth; }, 3e4);
    document.dispatchEvent(new Event('visibilitychange'));
    if (v && pStale) pDraw();
  });

  renderPanel();

  /* 图标核心集 ~32KB：一次取回来（不再有 1MB 的大表），随后把已经在屏幕上的
     徽章重画一遍，并给它们补一次懒加载请求 */
  fetch('icon-core.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && typeof d === 'object') for (const k of Object.keys(d)) ICON_CORE[k] = d[k];
    })
    .catch(() => { /* 核心集取不到就全靠 getIcon / 首字母徽章 */ })
    .then(() => {
      iconCoreReady = true;
      for (const e of document.querySelectorAll('[data-icon]')) {
        const name = e.dataset.icon;
        if (!paintIcon(e, name)) askIcon(name);
      }
      pDraw();
    });

  // test hooks (used by --script probes only)
  window.__perch = {
    routes, pPlays, pPlay, pDraw, pStage, statsHtml, icon,
    get iconCore() { return Object.keys(ICON_CORE).length; },
    get iconLazy() { return Object.keys(ICON_LAZY); },
    get pAg() { return pAg; },
    get pDst() { return pDst; },
    get loaded() { return loaded; },
    get flow() { return { raf: flowRAF, alpha: lastSurface ? lastSurface.flowA : 0, need: flowNeeded() }; },
    get seq() { return seq; },
    get pillW() { return pillWidth(); },
    get cometCount() { return pSky.querySelectorAll('.ps-pkt').length; },
    island: {
      get mode() { return islandMode; },
      get expanded() { return expanded; },
      get inside() { return inside; },
      get ignoring() { return ignoring; },
      expand() { setExpanded(true); },
      collapse() { setExpanded(false); },
      hover(v) { setInside(v); },
      togglePop() { togglePop(); },
      rect() { return activeRect(); },
      get geo() { return { w: geo.w, h: geo.h, r: geo.r, ty: geo.ty, vw: geo.vw, vh: geo.vh }; },
      get micro() { return { v: micro.v, target: microTarget() }; },
      /* 提握态：live + 7 通道 + 当前形态 + 实际下发给 shader 的材质参数（探针验收用） */
      get drag() {
        return {
          live: dragLive, form: gripForm(), D: { ...D }, DV: { ...DV },
          guard: dragGuardUntil, surface: lastSurface,
        };
      },
      dragForce(v) { setDragLive(!!v); return { live: dragLive, form: gripForm(), D: { ...D } }; },
      /* 探针/视觉审计用：钉住展开态（防真实鼠标掠过触发的自动收起把截屏拍成胶囊） */
      pin(v) {
        pinned = !!v;
        if (pinned) { clearTimeout(collapseTimer); collapseTimer = 0; }
        else scheduleCollapse();
      },
    },
  };
})();
