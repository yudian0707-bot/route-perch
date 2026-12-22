'use strict';

// Route Perch — the magpie tray panel's Routing block, lifted out into its own
// small always-on-top window. Reads magpie's local trace; never writes it.
// UI and animation are a port of magpie's own panel tab (plugins/routing).

const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const APP_DIR = __dirname;
const UI = path.join(APP_DIR, 'ui', 'index.html');
const ASSETS = path.join(APP_DIR, 'assets');
const VERSION = require('./package.json').version;

// magpie's tray panel is 440 wide (panelWidth) and its Routing block is
// 3 + (2 + 22 + 8 + 104 + 6) + 4 = 149 tall (view padding + panel-routing).
// 12px of transparent margin all round holds the panel's 1px border and its
// soft shadow (the DWM frame magpie's window gets on Windows).
const CARD_W = 440;
const CARD_H = 149;
const MARGIN = 12;
const WIN_WIDTH = CARD_W + MARGIN * 2;
const WIN_HEIGHT = CARD_H + MARGIN * 2;
const TOP_MARGIN = 14;
const SNAP_IN = 24;          // 松手时离工作区边缘多近算吸附
const SIDES = ['top', 'left', 'right'];
const DEFAULT_GATEWAY = 'http://127.0.0.1:3425';
const ALPHA_STEPS = [0.5, 0.65, 0.78, 0.93, 1];

const isDev = process.argv.includes('--dev');
const SHOT_ARG = process.argv.find((arg) => arg.startsWith('--shot='));
const SHOT_FILE = SHOT_ARG ? SHOT_ARG.slice('--shot='.length) : null;
const SHOT_DELAY = Number((process.argv.find((arg) => arg.startsWith('--shot-delay=')) || '').split('=')[1]) || 3600;
const SCRIPT_ARG = process.argv.find((arg) => arg.startsWith('--script='));
const SCRIPT_FILE = SCRIPT_ARG ? SCRIPT_ARG.slice('--script='.length) : null;

let win = null;
let tray = null;
let quitting = false;
let settings = null;
let dragStart = null;

/* ── settings ─────────────────────────────────────────────────────────── */

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');

function defaults() {
  return { topmost: true, left: null, top: null, gateway: DEFAULT_GATEWAY, autostart: false, island: true, alpha: 0.93, dock: 'top' };
}

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

function loadSettings() {
  const base = defaults();
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8'));
    const merged = { ...base };
    for (const key of Object.keys(base)) if (raw[key] !== undefined) merged[key] = raw[key];
    if (typeof merged.gateway !== 'string' || !merged.gateway.trim()) merged.gateway = DEFAULT_GATEWAY;
    merged.gateway = merged.gateway.trim().replace(/\/+$/, '');
    merged.topmost = !!merged.topmost;
    merged.autostart = !!merged.autostart;
    merged.left = Number.isFinite(merged.left) ? merged.left : null;
    merged.top = Number.isFinite(merged.top) ? merged.top : null;
    merged.island = merged.island !== undefined ? !!merged.island : true;
    merged.alpha = clamp(Number(merged.alpha), 0.5, 1) || 0.93;
    merged.dock = SIDES.includes(merged.dock) ? merged.dock : 'top';
    return merged;
  } catch {
    return base;
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE()), { recursive: true });
    fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2));
  } catch (err) {
    log('settings save failed: ' + err.message);
  }
}

let saveTimer = null;
function saveSoon() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = null; saveSettings(); }, 240);
}

function log(message) {
  if (isDev) console.log('[perch] ' + message);
}

/* ── geometry ─────────────────────────────────────────────────────────── */

function workArea() { return screen.getPrimaryDisplay().workArea; }

function fitBounds(bounds) {
  const area = workArea();
  const width = WIN_WIDTH;
  const height = WIN_HEIGHT;
  return {
    x: clamp(Math.round(bounds.x), area.x, area.x + area.width - width),
    y: clamp(Math.round(bounds.y), area.y, area.y + area.height - height),
    width,
    height,
  };
}

/* 窗口落点：left/right 停靠时贴着工作区对应边，x 由停靠边决定；顶部/自由态用记下的位置 */
function dockBounds() {
  const area = workArea();
  const dock = settings.dock || 'top';
  const y = settings.top == null ? area.y + TOP_MARGIN - MARGIN : settings.top;
  if (dock === 'left') return fitBounds({ x: area.x, y });
  if (dock === 'right') return fitBounds({ x: area.x + area.width - WIN_WIDTH, y });
  const x = settings.left == null ? area.x + (area.width - WIN_WIDTH) / 2 : settings.left;
  return fitBounds({ x, y });
}

function frameBounds() { return dockBounds(); }

/* ── window ───────────────────────────────────────────────────────────── */

function createWindow() {
  win = new BrowserWindow({
    ...frameBounds(),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: settings.topmost,
    title: 'Route Perch',
    icon: path.join(ASSETS, 'icon.png'),
    webPreferences: {
      preload: path.join(APP_DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(settings.topmost, 'floating');
  win.loadFile(UI);
  win.once('ready-to-show', () => {
    win.showInactive();
  });

  win.webContents.on('console-message', (event, level, message) => {
    const text = message || (event && event.message) || '';
    const lvl = level !== undefined ? level : (event && event.level);
    if (String(lvl) === '3' || String(lvl) === 'error' || isDev) console.log('[renderer] ' + text);
  });

  win.webContents.on('did-finish-load', () => {
    // 不等 ready-to-show：渲染层要先把卡片预热两帧（.004 不透明度），窗口先显示出来
    // rAF 才会跑、预热才能立刻退出（否则启动要等 1–2s 才见得到岛）。
    if (!win.isVisible()) win.showInactive();
    send('init', { version: VERSION, settings: publicSettings() });
    startTraceLoop();
    startUsageLoop();
    if (SCRIPT_FILE) {
      setTimeout(async () => {
        try {
          const code = fs.readFileSync(SCRIPT_FILE, 'utf8');
          console.log('EVAL ' + JSON.stringify(await win.webContents.executeJavaScript(code, true)));
        } catch (err) {
          console.log('EVAL-ERR ' + err.message);
        }
      }, 1800);
    }
    if (SHOT_FILE) {
      setTimeout(async () => {
        try {
          const image = await win.webContents.capturePage();
          fs.writeFileSync(SHOT_FILE, image.toPNG());
          log('shot saved ' + SHOT_FILE);
        } catch (err) {
          log('shot failed: ' + err.message);
        }
        if (process.argv.includes('--shot-exit')) { quitting = true; app.quit(); }
      }, SHOT_DELAY);
    }
  });

  win.on('moved', () => {
    if (!win || win.isDestroyed()) return;
    const [x, y] = win.getPosition();
    settings.left = x;
    settings.top = y;
    saveSoon();
  });

  win.on('show', () => { send('sight', true); });
  win.on('hide', () => { send('sight', false); });
  win.on('close', (event) => {
    if (quitting) return;
    event.preventDefault();
    win.hide();
    rebuildTray();
  });
}

function send(channel, payload) {
  try {
    if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  } catch {
    // Window torn down between check and send while quitting.
  }
}

function publicSettings() {
  const { left, top, ...rest } = settings;
  return { ...rest, version: VERSION };
}

function applyAutostart(on) {
  try {
    app.setLoginItemSettings({
      openAtLogin: !!on,
      path: process.execPath,
      args: [APP_DIR],
      name: 'Route Perch',
    });
  } catch (err) {
    log('autostart failed: ' + err.message);
  }
}

function applySettings(patch) {
  if (!patch || typeof patch !== 'object') return publicSettings();
  if (patch.resetBounds) { resetBounds(); }
  for (const key of ['topmost', 'gateway', 'autostart']) {
    if (patch[key] === undefined) continue;
    settings[key] = patch[key];
  }
  if (patch.dock !== undefined && SIDES.includes(patch.dock)) {
    const changed = settings.dock !== patch.dock;
    settings.dock = patch.dock;
    if (changed && win && !win.isDestroyed()) {
      const area = workArea();
      let x = settings.left;
      if (patch.dock === 'left') x = area.x;
      else if (patch.dock === 'right') x = area.x + area.width - WIN_WIDTH;
      const bounds = fitBounds({ x: x == null ? area.x + (area.width - WIN_WIDTH) / 2 : x, y: settings.top == null ? area.y + TOP_MARGIN - MARGIN : settings.top });
      settings.left = bounds.x;
      settings.top = bounds.y;
      win.setBounds(bounds);
    }
  }
  if (patch.island !== undefined) settings.island = !!patch.island;
  if (patch.alpha !== undefined) settings.alpha = clamp(Number(patch.alpha), 0.5, 1) || settings.alpha;
  if (typeof settings.gateway === 'string') {
    settings.gateway = settings.gateway.trim().replace(/\/+$/, '') || DEFAULT_GATEWAY;
  }
  if (win && !win.isDestroyed()) win.setAlwaysOnTop(!!settings.topmost, 'floating');
  if (patch.autostart !== undefined) applyAutostart(settings.autostart);
  saveSettings();
  send('settings', publicSettings());
  rebuildTray();
  if (patch.gateway !== undefined) restartLoops();
  return publicSettings();
}

function resetBounds() {
  if (!win || win.isDestroyed()) return;
  const area = workArea();
  const bounds = fitBounds({ x: area.x + (area.width - WIN_WIDTH) / 2, y: area.y + TOP_MARGIN - MARGIN });
  settings.left = bounds.x;
  settings.top = bounds.y;
  win.setBounds(bounds);
  saveSettings();
  send('settings', publicSettings());
}

/* ── tray + context menu ──────────────────────────────────────────────── */

function trayImage() {
  try {
    const image = nativeImage.createFromPath(path.join(ASSETS, 'tray.png'));
    return image.isEmpty() ? null : image.resize({ width: 16, height: 16 });
  } catch {
    return null;
  }
}

function menuTemplate() {
  return [
    { label: win && win.isVisible() ? '隐藏浮窗' : '显示浮窗', click: () => toggleVisible() },
    { type: 'separator' },
    { label: '总在最前', type: 'checkbox', checked: !!settings.topmost, click: () => applySettings({ topmost: !settings.topmost }) },
    { label: '启用灵动岛', type: 'checkbox', checked: settings.island !== false, click: () => applySettings({ island: !(settings.island !== false) }) },
    {
      label: '透明度',
      submenu: ALPHA_STEPS.map((v) => ({
        label: Math.round(v * 100) + '%',
        type: 'radio',
        checked: Math.abs((settings.alpha === undefined ? 0.93 : settings.alpha) - v) < 0.005,
        click: () => applySettings({ alpha: v }),
      })),
    },
    {
      label: '停靠位置',
      submenu: [
        { label: '顶部（浮动）', type: 'radio', checked: (settings.dock || 'top') === 'top', click: () => applySettings({ dock: 'top' }) },
        { label: '屏幕左侧', type: 'radio', checked: settings.dock === 'left', click: () => applySettings({ dock: 'left' }) },
        { label: '屏幕右侧', type: 'radio', checked: settings.dock === 'right', click: () => applySettings({ dock: 'right' }) },
      ],
    },
    { label: '开机自启', type: 'checkbox', checked: !!settings.autostart, click: () => applySettings({ autostart: !settings.autostart }) },
    { label: '回到屏幕正上方', click: resetBounds },
    { type: 'separator' },
    { label: '退出 Route Perch', click: () => { quitting = true; app.quit(); } },
  ];
}

function toggleVisible() {
  if (!win || win.isDestroyed()) return;
  if (win.isVisible()) win.hide();
  else win.showInactive();
  rebuildTray();
}

function rebuildTray() {
  if (!win || win.isDestroyed()) return;
  if (!tray) {
    const image = trayImage();
    if (!image) return;
    tray = new Tray(image);
    tray.setToolTip('Route Perch · magpie 路由');
    tray.on('click', () => toggleVisible());
  }
  tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
}

/* ── magpie polling ───────────────────────────────────────────────────── */

// The tray panel's Routing tab long-polls `gateway/trace?after=seq&wait=1`:
// the gateway answers with the routes changed since `seq` (and every kept id).
function leanTrace(trace) {
  if (!trace || !Array.isArray(trace.routes)) return null;
  return {
    seq: trace.seq,
    now: trace.now,
    ids: trace.ids,
    lifted: trace.lifted,
    totals: trace.totals,
    routes: trace.routes.map((r) => ({
      id: r.id,
      seq: r.seq,
      time: r.time,
      agent: r.agent,
      agentHost: r.agentHost,
      callerKey: r.callerKey,
      callerKeyName: r.callerKeyName,
      client: r.client,
      clientName: r.clientName,
      clientFwd: r.clientFwd,
      folder: r.folder,
      session: r.session,
      model: r.model,
      effort: r.effort,
      provider: r.provider,
      status: r.status,
      done: r.done,
      canceled: r.canceled,
      swapped: r.swapped,
      served: r.served,
      liveMs: r.liveMs,
      ttft: r.ttft,
      ms: r.ms,
      tokens: r.tokens,
      out: r.out,
      error: r.error,
      contentAt: r.contentAt,
      tries: Array.isArray(r.tries) ? r.tries.map((t) => ({
        id: t.id, model: t.model, effort: t.effort, fixed: t.fixed, start: t.start,
        done: t.done, status: t.status, ms: t.ms, ttft: t.ttft, fail: t.fail,
      })) : [],
      order: Array.isArray(r.order) ? r.order.map((o) => ({
        id: o.id, provider: o.provider, name: o.name, who: o.who, kind: o.kind,
        icon: o.icon, model: o.model, fixed: o.fixed, plan: o.plan, accountId: o.accountId,
      })) : [],
    })),
  };
}

function sleep(ms) { return new Promise((res) => setTimeout(res, ms)); }

let traceSeq = 0;
let traceLoaded = false;
let traceGen = 0;

async function traceLoop(gen) {
  while (!quitting && gen === traceGen) {
    try {
      const base = settings.gateway || DEFAULT_GATEWAY;
      const url = base + '/v1/magpie/trace' + (traceLoaded ? `?after=${traceSeq}&wait=1` : '');
      const res = await fetch(url, { signal: AbortSignal.timeout(traceLoaded ? 40000 : 8000), headers: { accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      if (d.seq < traceSeq) { traceSeq = 0; traceLoaded = false; continue; }
      traceSeq = d.seq;
      traceLoaded = true;
      send('trace', { ok: true, at: Date.now(), data: leanTrace(d) });
    } catch (err) {
      traceLoaded = false;
      traceSeq = 0;
      send('trace', { ok: false, at: Date.now(), error: String((err && err.message) || err) });
      await sleep(1500);
    }
  }
}

let usageGen = 0;
async function usageLoop(gen) {
  while (!quitting && gen === usageGen) {
    try {
      const base = settings.gateway || DEFAULT_GATEWAY;
      const res = await fetch(base + '/v1/magpie/usage?period=today', { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
      if (res.ok) {
        const u = await res.json();
        send('today', { calls: u.calls || 0, input: u.input || 0, output: u.output || 0 });
      }
    } catch { /* gateway not up yet */ }
    await sleep(5000);
  }
}

function startTraceLoop() { traceSeq = 0; traceLoaded = false; traceLoop(++traceGen); }
function startUsageLoop() { usageLoop(++usageGen); }
function restartLoops() { startTraceLoop(); startUsageLoop(); }

/* ── ipc ──────────────────────────────────────────────────────────────── */

ipcMain.handle('settings:get', () => publicSettings());
ipcMain.handle('settings:patch', (_event, patch) => applySettings(patch));
ipcMain.handle('app:info', () => ({ version: VERSION, electron: process.versions.electron }));
ipcMain.handle('usage:today', async () => {
  try {
    const base = settings.gateway || DEFAULT_GATEWAY;
    const res = await fetch(base + '/v1/magpie/usage?period=today', { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const u = await res.json();
    return { calls: u.calls || 0, input: u.input || 0, output: u.output || 0 };
  } catch {
    return null;
  }
});
ipcMain.on('window:hide', () => toggleVisible());

/* 鼠标穿透 + 指针兜底轮询：渲染层把当前可交互矩形（窗口坐标）报上来，主进程每
   120ms 比对一次真实光标，漏掉 enter/leave 也能纠正（岛/卡的 hover 都靠它兜底）。 */
let hitRect = null;
let lastInside = null;
ipcMain.on('window:hit-rect', (_event, r) => {
  hitRect = r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.w) && Number.isFinite(r.h) ? r : null;
  lastInside = null;
});
ipcMain.on('window:ignore-mouse', (_event, ignore) => {
  if (!win || win.isDestroyed()) return;
  win.setIgnoreMouseEvents(!!ignore, { forward: true });
});

function pollPointer() {
  if (quitting || !win || win.isDestroyed() || !win.isVisible() || !hitRect) return;
  const b = win.getBounds();
  const c = screen.getCursorScreenPoint();
  const inside = c.x >= b.x + hitRect.x && c.x < b.x + hitRect.x + hitRect.w
    && c.y >= b.y + hitRect.y && c.y < b.y + hitRect.y + hitRect.h;
  if (inside === lastInside) return;
  lastInside = inside;
  send('pointer', { inside });
}
ipcMain.on('menu:popup', () => {
  if (!win || win.isDestroyed()) return;
  Menu.buildFromTemplate(menuTemplate()).popup({ window: win });
});
ipcMain.handle('open-routing', async () => {
  // same as the panel's 打开路由: open magpie's main window on the Routing page
  const exe = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'magpie', 'magpie.com');
  try {
    if (!fs.existsSync(exe)) {
      await dialog.showMessageBox(win, {
        type: 'warning', title: 'Route Perch', buttons: ['好'], noLink: true,
        message: '找不到 magpie 命令行',
        detail: `没有找到 ${exe}
请确认已安装 magpie，或先启动一次 magpie。`,
      });
      return { ok: false, error: 'magpie cli not found' };
    }
    spawn(exe, ['gui', 'routing'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    return { ok: true };
  } catch (err) {
    log('open-routing failed: ' + err.message);
    return { ok: false, error: String(err.message || err) };
  }
});

/* ── drag (main-process cursor in DIP space) ──────────────────────────── */

ipcMain.on('window:drag-begin', () => {
  if (!win || win.isDestroyed()) return;
  const cursor = screen.getCursorScreenPoint();
  const bounds = win.getBounds();
  dragStart = { x: bounds.x, y: bounds.y, cx: cursor.x, cy: cursor.y };
});

/* 拖动中：离哪条边够近就把那条边报给渲染层画引导线（松手才真吸） */
function snapEdgeNow() {
  if (!win || win.isDestroyed()) return '';
  const area = workArea();
  const b = win.getBounds();
  const dl = b.x - area.x;
  const dr = area.x + area.width - (b.x + WIN_WIDTH);
  const dt = b.y - area.y;
  if (dl <= SNAP_IN && dl <= dr) return 'left';
  if (dr <= SNAP_IN) return 'right';
  if (dt <= 8) return 'top';
  return '';
}
let snapEdgeSent = '';

ipcMain.on('window:drag-move', () => {
  if (!win || win.isDestroyed() || !dragStart) return;
  const cursor = screen.getCursorScreenPoint();
  win.setPosition(Math.round(dragStart.x + cursor.x - dragStart.cx), Math.round(dragStart.y + cursor.y - dragStart.cy), false);
  const edge = snapEdgeNow();
  if (edge !== snapEdgeSent) { snapEdgeSent = edge; send('snap', edge); }
});

ipcMain.on('window:drag-end', () => {
  dragStart = null;
  snapEdgeSent = '';
  send('snap', '');
  if (!win || win.isDestroyed()) return;
  // 贴边吸附：松手时离左/右边缘 ≤24 就切到那一侧停靠；否则回顶部（自由态），
  // 并且离屏幕正中够近时把岛重新居中。
  const area = workArea();
  const b = win.getBounds();
  const dl = b.x - area.x;
  const dr = area.x + area.width - (b.x + WIN_WIDTH);
  const cx = area.x + (area.width - WIN_WIDTH) / 2;
  let dock = 'top';
  if (dl <= SNAP_IN && dl <= dr) dock = 'left';
  else if (dr <= SNAP_IN) dock = 'right';
  let x = b.x;
  if (dock === 'left') x = area.x;
  else if (dock === 'right') x = area.x + area.width - WIN_WIDTH;
  else if (Math.abs(b.x - cx) < 24) x = Math.round(cx);
  const y = clamp(b.y, area.y, area.y + area.height - WIN_HEIGHT);
  if (Math.round(x) !== b.x || Math.round(y) !== b.y) win.setPosition(Math.round(x), Math.round(y), false);
  // 'moved' 在 Windows 上不会为 setPosition 触发，位置在这里显式落盘
  settings.dock = dock;
  settings.left = Math.round(x);
  settings.top = Math.round(y);
  saveSettings();
  send('settings', publicSettings());
  rebuildTray();
});

/* ── lifecycle ────────────────────────────────────────────────────────── */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) win.showInactive();
  });

  app.whenReady().then(() => {
    settings = loadSettings();
    saveSettings(); // rewrite the file with only the keys this version knows
    applyAutostart(!!settings.autostart);
    app.setAppUserModelId('dev.routeperch.widget');
    createWindow();
    rebuildTray();
    setInterval(pollPointer, 120);
    screen.on('display-metrics-changed', () => {
      if (!win || win.isDestroyed()) return;
      // 换分辨率时，侧边停靠要重新贴住新的屏幕边
      const area = workArea();
      const b = win.getBounds();
      const x = settings.dock === 'left' ? area.x
        : settings.dock === 'right' ? area.x + area.width - WIN_WIDTH : b.x;
      win.setBounds(fitBounds({ x, y: b.y }));
    });
  });

  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', (event) => { if (!quitting) event.preventDefault(); });
}
