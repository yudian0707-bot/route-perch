'use strict';

// Route Perch — the magpie tray panel's Routing block, lifted out into its own
// small always-on-top window. Reads magpie's local trace; never writes it.
// UI and animation are a port of magpie's own panel tab (plugins/routing).

const { app, BrowserWindow, ipcMain, screen, session, globalShortcut, Tray, Menu, nativeImage, dialog } = require('electron');
const { pathToFileURL } = require('url');
const core = require('./lib/core.cjs');
const icons = require('./lib/icons.cjs');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const APP_DIR = __dirname;
const UI = path.join(APP_DIR, 'ui', 'index.html');
const ASSETS = path.join(APP_DIR, 'assets');
const ICONS = path.join(ASSETS, 'icons');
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
const DRAG_THRESHOLD = 3;    // 指针移动超过这个距离才算真正拖动（防点击抖动）
const SIDES = ['top', 'bottom', 'left', 'right'];
const DEFAULT_GATEWAY = 'http://127.0.0.1:3425';
/* 下限 0.90：外框（shader）与内层（--card-alpha）统一用同一个下限，
   不再有「86–90% 只有内层变淡、外面不动」的死区；90% 白壁纸 12px 正文约 4.6:1 */
const ALPHA_MIN = 0.90;
const ALPHA_STEPS = [0.90, 0.93, 0.96, 1];

const isDev = process.argv.includes('--dev');
/* --shot= / --script= 只在源码运行（未打包）时生效：发行版里不留调试入口 */
const DEBUG_ARGS = !app.isPackaged;
const SHOT_ARG = DEBUG_ARGS ? process.argv.find((arg) => arg.startsWith('--shot=')) : null;
const SHOT_FILE = SHOT_ARG ? SHOT_ARG.slice('--shot='.length) : null;
const SHOT_DELAY = Number((process.argv.find((arg) => arg.startsWith('--shot-delay=')) || '').split('=')[1]) || 3600;
const SCRIPT_ARG = DEBUG_ARGS ? process.argv.find((arg) => arg.startsWith('--script=')) : null;
const SCRIPT_FILE = SCRIPT_ARG ? SCRIPT_ARG.slice('--script='.length) : null;

/* 开发态（未打包）用独立 userData：不和安装版共用单实例锁 / 设置文件 */
if (!app.isPackaged) app.setPath('userData', app.getPath('userData') + ' (dev)');

let win = null;
let tray = null;
let quitting = false;
let settings = null;
let dragStart = null;
let suppressMovedUntil = 0;   // 程序化移动窗口时压掉 'moved'（Electron 45 起可能为 setBounds 也派发）

/* ── settings ─────────────────────────────────────────────────────────── */

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');

function defaults() {
  return { topmost: true, left: null, top: null, gateway: DEFAULT_GATEWAY, autostart: false, island: true, alpha: 0.93, dock: 'top',
    lock: false, clickThrough: false, theme: 'dark', hotkey: 'Control+Alt+R', privacy: false };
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
    merged.alpha = clamp(Number(merged.alpha), ALPHA_MIN, 1) || 0.93;
    merged.dock = SIDES.includes(merged.dock) ? merged.dock : 'top';
    merged.lock = !!merged.lock;
    merged.clickThrough = !!merged.clickThrough;
    merged.theme = ['dark', 'light', 'system'].includes(merged.theme) ? merged.theme : 'dark';
    merged.hotkey = typeof merged.hotkey === 'string' && merged.hotkey.trim() ? merged.hotkey.trim() : 'Control+Alt+R';
    merged.privacy = !!merged.privacy;
    return merged;
  } catch (err) {
    /* 损坏的 settings.json 先改名留档，不要静默覆盖用户配置 */
    try {
      const file = SETTINGS_FILE();
      if (fs.existsSync(file)) fs.renameSync(file, file + '.bad-' + Date.now());
      log('settings unreadable, moved aside: ' + ((err && err.message) || err));
    } catch { /* 留档失败也不影响启动 */ }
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

/* 打包版没有 console：日志一律落 %APPDATA%\Route Perch\logs\main.log（超 512KB 轮转一次），
   否则更新/自启/保存失败线上完全不可查 */
function log(message) {
  if (isDev) console.log('[perch] ' + message);
  try {
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'main.log');
    try { if (fs.statSync(file).size > 512 * 1024) fs.renameSync(file, file + '.1'); } catch { /* first write */ }
    fs.appendFileSync(file, '[' + new Date().toISOString() + '] ' + message + '\n');
  } catch { /* 日志失败不能影响主流程 */ }
}

/* ── geometry ─────────────────────────────────────────────────────────── */

/* 多显示器：工作区跟随窗口所在的那块屏，而不是写死主屏 */
function workAreaFor(rect) {
  /* Electron 的 getDisplayMatching 只认 {x,y,width,height}；内部矩形常写成 w/h，这里统一一下 */
  const r = {
    x: rect.x, y: rect.y,
    width: rect.width != null ? rect.width : rect.w,
    height: rect.height != null ? rect.height : rect.h,
  };
  return screen.getDisplayMatching(r).workArea;
}
function workArea() {
  if (win && !win.isDestroyed()) return workAreaFor(win.getBounds());
  const b = {
    x: settings && settings.left != null ? settings.left : 0,
    y: settings && settings.top != null ? settings.top : 0,
    width: WIN_WIDTH, height: WIN_HEIGHT,
  };
  return workAreaFor(b);
}

function fitBounds(bounds, area) {
  area = area || workArea();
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
  if (dock === 'bottom') return fitBounds({ x: core.bottomDockX(settings.left, area, WIN_WIDTH), y: area.y + area.height - WIN_HEIGHT });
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
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  win.setAlwaysOnTop(settings.topmost, 'floating');
  /* 只允许留在本地 UI：拦掉任何顶层导航与新窗口 */
  win.webContents.on('will-navigate', (event, url) => {
    /* 只允许停留在自己的 UI 文件：其它本地文件也不放行（导航后 preload 会重新注入完整 perch API） */
    if (String(url) !== pathToFileURL(UI).href) event.preventDefault();
  });
  if (session && session.defaultSession) {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  }
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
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
    startQuotaLoop();
    if (SCRIPT_FILE) {
      setTimeout(async () => {
        try {
          const code = fs.readFileSync(SCRIPT_FILE, 'utf8');
          console.log('EVAL ' + JSON.stringify(await win.webContents.executeJavaScript(code, true)));
        } catch (err) {
          console.log('EVAL-ERR ' + err.message);
        }
        /* 探针跑完必须自己退：window-all-closed 被 before-quit 之外的逻辑拦着，
           不加这个开关 npm run probe:v070 会一直挂着（--shot-exit 是同一套做法） */
        if (process.argv.includes('--script-exit')) { quitting = true; app.quit(); }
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
    if (Date.now() < suppressMovedUntil) return;   // 程序化 setBounds 引发的 moved 不算用户移动
    const [x, y] = win.getPosition();
    settings.top = y;
    /* 系统/用户移动（Win+方向键、系统菜单）后按可见形状重算停靠边，
       否则 settings.dock 还停在旧值：下次启动被拉回停靠边、托盘单选也对不上 */
    if (!(dragStart && dragStart.moved)) normalizeDock();
    /* 归一之后再记自由位：从侧边被拖回中间的那一次也要把 left 更新成新的自由位 */
    if ((settings.dock || 'top') === 'top') settings.left = x;
    saveSoon();
  });

  win.on('show', () => {
    send('sight', true);
    startUsageLoop();
    startQuotaLoop();
    if (!pointerTimer) pointerTimer = setInterval(pollPointer, 120);
  });
  /* 隐藏到托盘：指针轮询也停掉（show 时恢复） */
  win.on('hide', () => { send('sight', false); if (pointerTimer) { clearInterval(pointerTimer); pointerTimer = 0; } });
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
  /* U5：hotkeyOk 让渲染层能标明「已生效 / 已被占用或无效」，注册失败不静默 */
  return { ...rest, version: VERSION, hotkeyOk: !!hotkeyOk };
}

/* portable 版真正该登记的入口是外层便携 exe：process.execPath 是解包到 %TEMP% 的临时副本，
   重启就没了（现网已经踩中：HKCU Run 被写成 %TEMP%\...\Route Perch.exe）。 */
function autostartPath() {
  return core.resolveAutostartPath(process.execPath, process.env.PORTABLE_EXECUTABLE_FILE);
}

function applyAutostart(on) {
  if (!app.isPackaged) return;   // 开发态不碰登录项（避免 dev 的 electron.exe 覆盖安装版的自启项）
  try {
    app.setLoginItemSettings({
      openAtLogin: !!on,
      path: autostartPath(),
      args: [],
      name: 'Route Perch',
    });
  } catch (err) {
    log('autostart failed: ' + err.message);
  }
}

function validGateway(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim().replace(/\/+$/, '');
  if (!v) return DEFAULT_GATEWAY;
  try {
    const u = new URL(v);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return v;
  } catch { return null; }
}

/* 按可见形状到屏幕边的距离重算 dock（系统移动后同步状态，不做吸附） */
function normalizeDock() {
  if (!win || win.isDestroyed()) return;
  const v = visibleRect();
  const area = workAreaFor(v);
  const dl = v.x - area.x;
  const dr = area.x + area.width - (v.x + v.w);
  const db = area.y + area.height - (v.y + v.h);
  const dt = v.y - area.y;
  let next = 'top';
  if (dl <= SNAP_IN && dl <= dr && dl <= db && dl < dt) next = 'left';
  else if (dr <= SNAP_IN && dr <= dl && dr <= db && dr < dt) next = 'right';
  else if (db <= SNAP_IN && db <= dl && db <= dr && db < dt) next = 'bottom';
  if (settings.dock !== next) {
    settings.dock = next;
    send('settings', publicSettings());
    rebuildTray();
  }
}

function applySettings(patch) {
  if (!patch || typeof patch !== 'object') return publicSettings();
  if (patch.resetBounds) { resetBounds(); }
  for (const key of ['topmost', 'autostart']) {
    if (patch[key] === undefined) continue;
    settings[key] = !!patch[key];
  }
  if (patch.gateway !== undefined) {
    const gw = validGateway(patch.gateway);
    if (gw) settings.gateway = gw;
  }
  let dockSentEarly = false;   // dock 分支里是否已经先发过一次 settings（早于其它键落盘）
  if (patch.dock !== undefined && SIDES.includes(patch.dock)) {
    const changed = settings.dock !== patch.dock || patch.anchor !== undefined;
    settings.dock = patch.dock;
    if (changed && win && !win.isDestroyed()) {
      const area = workArea();
      const anchor = patch.anchor;
      let x = settings.left, y = settings.top;
      if (patch.dock === 'left') x = area.x;
      else if (patch.dock === 'right') x = area.x + area.width - WIN_WIDTH;
      /* P2-2：托盘切「屏幕底部」预设也尊重已存 settings.left（无效时才居中） */
  else if (patch.dock === 'bottom') { x = core.bottomDockX(settings.left, area, WIN_WIDTH); y = area.y + area.height - WIN_HEIGHT; }
      else if (patch.dock === 'top') {
        x = anchor === 'left' ? area.x + 24
          : anchor === 'right' ? area.x + area.width - WIN_WIDTH - 24
            : area.x + Math.round((area.width - WIN_WIDTH) / 2);
        y = area.y + TOP_MARGIN - MARGIN;
      }
      const bounds = fitBounds({ x: x == null ? area.x + (area.width - WIN_WIDTH) / 2 : x, y: y == null ? area.y + TOP_MARGIN - MARGIN : y });
      settings.top = bounds.y;
      if (patch.dock === 'top' || patch.dock === 'bottom') settings.left = bounds.x;   // left 只记自由态/顶部/底部坐标，侧边停靠不覆盖
      /* 先广播新停靠（渲染层换形态），再移动窗口：反过来的那一帧会在新位置露出旧形状 */
      send('settings', publicSettings());
      dockSentEarly = true;
      suppressMovedUntil = Date.now() + 200;
      win.setBounds(bounds);
    }
  }
  if (patch.island !== undefined) settings.island = !!patch.island;
  for (const key of ['lock', 'clickThrough', 'privacy']) {
    if (patch[key] !== undefined) settings[key] = !!patch[key];
  }
  if (patch.theme !== undefined && ['dark', 'light', 'system'].includes(patch.theme)) settings.theme = patch.theme;
  /* hotkey 在下面的注册块里处理：注册成功才改 settings.hotkey（P2-3 回滚） */
  if (patch.alpha !== undefined) settings.alpha = clamp(Number(patch.alpha), ALPHA_MIN, 1) || settings.alpha;
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(!!settings.topmost, 'floating');
    if (patch.clickThrough !== undefined) win.setIgnoreMouseEvents(!!settings.clickThrough, { forward: true });
  }
  if (patch.hotkey !== undefined && typeof patch.hotkey === 'string' && patch.hotkey.trim()) {
    const acc = patch.hotkey.trim();
    if (tryRegisterHotkey(acc)) {
      settings.hotkey = acc;
      log('hotkey changed to ' + acc + ' registered=true');
    } else {
      /* P2-3：注册失败回滚 —— settings.hotkey 仍是旧值、旧热键仍生效；hotkeyOk=false 供界面标红 */
      log('hotkey change to ' + acc + ' failed（保留旧热键 ' + (registeredHotkey || settings.hotkey) + '，hotkeyOk=false）');
    }
  }
  if (patch.autostart !== undefined) applyAutostart(settings.autostart);
  saveSettings();
  /* dock 分支里可能已经先发过一次 settings（必须早于 setBounds），但那次不含随后落盘的
     theme/island/alpha…；只有「没提前发」或「还有其它键」时才在这里补发完整 settings。
     之前只看 patch 里有没有 dock → dock 未变 + theme 时整条广播被跳过（v0.7.0 P0）。 */
  if (core.needSettingsResend(patch, dockSentEarly)) send('settings', publicSettings());
  /* 只有会改托盘菜单内容的键才重建菜单（透明度去抖 160ms 一档，别每次都 Menu.buildFromTemplate） */
  if (['topmost', 'island', 'dock', 'alpha', 'autostart', 'lock', 'clickThrough', 'theme', 'hotkey', 'privacy'].some((k) => patch[k] !== undefined)) rebuildTray();
  if (patch.gateway !== undefined) restartLoops();
  return publicSettings();
}

function resetBounds() {
  if (!win || win.isDestroyed()) return;
  const area = screen.getPrimaryDisplay().workArea;
  settings.dock = 'top';
  const bounds = fitBounds({ x: area.x + (area.width - WIN_WIDTH) / 2, y: area.y + TOP_MARGIN - MARGIN }, area);
  settings.left = bounds.x;
  settings.top = bounds.y;
  send('settings', publicSettings());
  suppressMovedUntil = Date.now() + 200;
  win.setBounds(bounds);
  saveSettings();
  rebuildTray();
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

/* ── auto update（只对 NSIS 安装版；portable 版不自更新） ──────────────── */

let manualUpdateCheck = false;
function updaterAvailable() { return app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR; }
let updaterMod = null;
function getUpdater() {
  if (updaterMod) return updaterMod;
  try { updaterMod = require('electron-updater').autoUpdater; } catch { updaterMod = null; }
  return updaterMod;
}
function checkForUpdates(manual) {
  manualUpdateCheck = !!manual;
  const u = getUpdater();
  if (!u || !updaterAvailable()) {
    if (manual) dialog.showMessageBox({ type: 'info', message: 'Route Perch', detail: '便携版不自动更新，请到 GitHub Releases 下载新版本。' });
    return;
  }
  u.checkForUpdates().catch((err) => {
    log('update check failed: ' + err.message);
    if (manual) dialog.showMessageBox({ type: 'warning', message: '检查更新失败', detail: String((err && err.message) || err) });
  });
}
function initAutoUpdate() {
  const u = getUpdater();
  if (!u || !updaterAvailable()) return;
  u.autoDownload = true;
  u.on('update-not-available', () => {
    if (manualUpdateCheck) dialog.showMessageBox({ type: 'info', message: '已是最新版本', detail: '当前 v' + VERSION });
    manualUpdateCheck = false;
  });
  u.on('update-downloaded', (info) => {
    /* parent 到浮窗：always-on-top 的岛会把无父窗口的对话框压在后面 */
    const box = win && !win.isDestroyed()
      ? dialog.showMessageBox(win, { type: 'info', buttons: ['立即重启', '稍后'], defaultId: 0, cancelId: 1, message: '新版本已下载', detail: 'v' + info.version + ' 已就绪，重启后生效。' })
      : dialog.showMessageBox({ type: 'info', buttons: ['立即重启', '稍后'], defaultId: 0, cancelId: 1, message: '新版本已下载', detail: 'v' + info.version + ' 已就绪，重启后生效。' });
    box.then((r) => { if (r.response === 0) { quitting = true; u.quitAndInstall(); } });
  });
  u.on('error', (err) => { log('updater error: ' + (err && err.message)); });
  setTimeout(() => { if (!quitting) u.checkForUpdates().catch(() => {}); }, 10000);
}

function topAnchorIs(which) {
  if (!win || win.isDestroyed()) return which === 'center';
  const area = workArea();
  const b = win.getBounds();
  const left = area.x + 24, right = area.x + area.width - WIN_WIDTH - 24;
  if (which === 'left') return Math.abs(b.x - left) <= 6;
  if (which === 'right') return Math.abs(b.x - right) <= 6;
  return Math.abs(b.x - (area.x + Math.round((area.width - WIN_WIDTH) / 2))) <= 6;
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
        { label: '顶部偏左', type: 'radio', checked: (settings.dock || 'top') === 'top' && topAnchorIs('left'), click: () => applySettings({ dock: 'top', anchor: 'left' }) },
        { label: '顶部居中', type: 'radio', checked: (settings.dock || 'top') === 'top' && topAnchorIs('center'), click: () => applySettings({ dock: 'top', anchor: 'center' }) },
        { label: '顶部偏右', type: 'radio', checked: (settings.dock || 'top') === 'top' && topAnchorIs('right'), click: () => applySettings({ dock: 'top', anchor: 'right' }) },
        { type: 'separator' },
        { label: '屏幕左侧', type: 'radio', checked: settings.dock === 'left', click: () => applySettings({ dock: 'left' }) },
        { label: '屏幕右侧', type: 'radio', checked: settings.dock === 'right', click: () => applySettings({ dock: 'right' }) },
        { label: '屏幕底部', type: 'radio', checked: settings.dock === 'bottom', click: () => applySettings({ dock: 'bottom' }) },
      ],
    },
    { label: '锁定位置（防误拖）', type: 'checkbox', checked: !!settings.lock, click: () => applySettings({ lock: !settings.lock }) },
    { label: '点击穿透（托盘/快捷键恢复）', type: 'checkbox', checked: !!settings.clickThrough, click: () => applySettings({ clickThrough: !settings.clickThrough }) },
    { label: '隐私遮罩（隐藏账号与路径）', type: 'checkbox', checked: !!settings.privacy, click: () => applySettings({ privacy: !settings.privacy }) },
    {
      label: '主题',
      submenu: [
        { label: '深色', type: 'radio', checked: (settings.theme || 'dark') === 'dark', click: () => applySettings({ theme: 'dark' }) },
        { label: '浅色', type: 'radio', checked: settings.theme === 'light', click: () => applySettings({ theme: 'light' }) },
        { label: '跟随系统', type: 'radio', checked: settings.theme === 'system', click: () => applySettings({ theme: 'system' }) },
      ],
    },
    { label: '快捷键 ' + (settings.hotkey || 'Control+Alt+R') + (hotkeyOk ? '（已注册）' : (registeredHotkey ? '（新键未生效，仍用 ' + registeredHotkey + '）' : '（未注册/被占用）')), enabled: false },
    { label: '开机自启', type: 'checkbox', checked: !!settings.autostart, click: () => applySettings({ autostart: !settings.autostart }) },
    { label: '打开面板（聚焦）', click: openPanel },
    { label: '回到屏幕正上方', click: resetBounds },
    { label: '检查更新…', click: () => checkForUpdates(true) },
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

let registeredHotkey = '';   // 当前真正持有（已注册生效）的加速键
let hotkeyOk = false;

/* 尝试注册 acc：成功才注销旧键并把 registeredHotkey 切过去；失败返回 false 且绝不动旧注册。
   acc === registeredHotkey 时无需重注册（我们本来就占着它）→ true。 */
function tryRegisterHotkey(acc) {
  if (acc === registeredHotkey) { hotkeyOk = true; return true; }
  let ok = false;
  try {
    ok = globalShortcut.register(acc, openPanel);
  } catch (err) {
    log('hotkey register failed for ' + acc + ': ' + ((err && err.message) || err));
    ok = false;
  }
  if (!ok) { hotkeyOk = false; return false; }
  if (registeredHotkey && registeredHotkey !== acc) { try { globalShortcut.unregister(registeredHotkey); } catch { /* ignore */ } }
  registeredHotkey = acc;
  hotkeyOk = true;
  return true;
}

/* 启动时注册 settings.hotkey；若被占用/非法且手里没有别的热键，才回退默认键并落盘。
   回退成功后只把回退键记成 registered=true（不把失败的 acc 写成已注册）。 */
function registerHotkey() {
  const acc = settings.hotkey || 'Control+Alt+R';
  if (tryRegisterHotkey(acc)) { log('hotkey ' + acc + ' registered=true'); return; }
  log('hotkey ' + acc + ' registered=false（被其它应用占用或无效）');
  if (!registeredHotkey && acc !== 'Control+Alt+R' && tryRegisterHotkey('Control+Alt+R')) {
    settings.hotkey = 'Control+Alt+R';
    saveSettings();
    log('hotkey fallback Control+Alt+R registered=true');
  }
}

/* 键盘/无障碍入口：显示并真正聚焦窗口，再让渲染层把卡片展开 */
function openPanel() {
  if (!win || win.isDestroyed()) return;
  /* 点穿透开着时窗口看得见点不到：热键/托盘「打开面板」自动关掉穿透 */
  const restore = core.clickThroughRestore(settings);
  if (restore) applySettings(restore);
  win.show();
  win.focus();
  send('open-panel', true);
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

/* v0.8.0：每条轮询循环每代一个 AbortController —— 换网关 / 退出时 abort 旧请求，
   不再把旧 socket（trace 长轮询最长 40s）挂在那里等超时。 */
function sleep(ms, signal) {
  return new Promise((res) => {
    if (signal && signal.aborted) return res();
    let timer = 0;
    const done = () => {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', done);
      res();
    };
    timer = setTimeout(done, ms);
    if (signal) signal.addEventListener('abort', done, { once: true });
  });
}

let traceSeq = 0;
let traceLoaded = false;
let traceGen = 0;
let traceAbort = null, usageAbort = null, quotaAbort = null;

async function traceLoop(gen, signal) {
  while (!quitting && gen === traceGen && !signal.aborted) {
    try {
      const base = settings.gateway || DEFAULT_GATEWAY;
      const url = base + '/v1/magpie/trace' + (traceLoaded ? `?after=${traceSeq}&wait=1` : '');
      const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(traceLoaded ? 40000 : 8000)]), headers: { accept: 'application/json' } });
      if (gen !== traceGen || quitting || signal.aborted) return;   // 换网关后旧循环的响应不许写 seq / 推旧数据
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      if (!core.validateTrace(d)) throw new Error('malformed trace payload');
      if (d.seq < traceSeq) { traceSeq = 0; traceLoaded = false; continue; }
      traceSeq = d.seq;
      traceLoaded = true;
      const lean = leanTrace(d);
      if (!lean) throw new Error('malformed trace payload');
      send('trace', { ok: true, at: Date.now(), data: lean });
    } catch (err) {
      if (gen !== traceGen || quitting || signal.aborted) return;   // 换网关/退出后旧循环的失败也不要推给渲染层
      if (err && (err.name === 'AbortError' || err.code === 'ABORT_ERR')) continue;  // 主动中止不算网关故障
      traceLoaded = false;
      traceSeq = 0;
      send('trace', { ok: false, at: Date.now(), error: String((err && err.message) || err) });
      await sleep(1500, signal);
    }
  }
}

let usageGen = 0;
async function usageLoop(gen, signal) {
  while (!quitting && gen === usageGen && !signal.aborted) {
    /* 隐藏到托盘时别每 5s 打一次网关（省资源）；show 事件会重启循环立刻补拉一次 */
    if (!win || win.isDestroyed() || !win.isVisible()) {
      await sleep(2000, signal);
      continue;
    }
    try {
      const base = settings.gateway || DEFAULT_GATEWAY;
      const res = await fetch(base + '/v1/magpie/usage?period=today', { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]), headers: { accept: 'application/json' } });
      if (res.ok && gen === usageGen && !signal.aborted) {
        const u = await res.json();
        send('today', {
          calls: u.calls || 0, input: u.input || 0, output: u.output || 0,
          cost: Number(u.cost) || 0, cacheHit: Number(u.cache_hit_rate) || 0,
          cacheRead: u.cache_read || 0, errors: u.errors || 0, retried: u.retried || 0,
          ttftMs: u.ttft_ms || 0, timed: u.timed || 0,
          decodeMs: u.decode_ms || 0, decodeOut: u.decode_out || 0,
        });
      }
    } catch { /* gateway not up yet */ }
    await sleep(5000, signal);
  }
}

function startTraceLoop() {
  if (traceAbort) { try { traceAbort.abort(); } catch { /* ignore */ } }
  traceAbort = new AbortController();
  traceSeq = 0; traceLoaded = false;
  traceLoop(++traceGen, traceAbort.signal);
}
function startUsageLoop() {
  if (usageAbort) { try { usageAbort.abort(); } catch { /* ignore */ } }
  usageAbort = new AbortController();
  usageLoop(++usageGen, usageAbort.signal);
}

/* 账号配额：30s 低频只读 /v1/magpie/quotas?kept=1（只读网关内存缓存），
   给右侧落点芯片底部的 2px 微条 + 配额摘要（U1：透传 resetsAt 与 plan）用 */
let quotaGen = 0;
async function quotaLoop(gen, signal) {
  while (!quitting && gen === quotaGen && !signal.aborted) {
    if (win && !win.isDestroyed() && win.isVisible()) {
      try {
        const base = settings.gateway || DEFAULT_GATEWAY;
        const res = await fetch(base + '/v1/magpie/quotas?kept=1', { signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]), headers: { accept: 'application/json' } });
        if (res.ok && gen === quotaGen && !signal.aborted) {
          const q = await res.json();
          const rows = Array.isArray(q && q.data) ? q.data : [];
          send('quotas', rows.map((r) => ({
            provider: r.provider || '', name: r.name || '', user: r.user || '',
            /* 真实接口字段（curl /v1/magpie/quotas?kept=1 核对）：行 plan/user/error/until；窗口 resetsAt/runsOutAt */
            plan: r.plan || '',
            error: r.error ? String(r.error).slice(0, 120) : '',
            until: r.until || '',
            windows: (Array.isArray(r.windows) ? r.windows : []).map((w) => ({
              name: w.name || '', used: Number(w.used) || 0, remaining: Number(w.remaining),
              limit: Number(w.limit) || 0, unit: w.unit || '', display: w.display || '',
              resetsAt: w.resetsAt || '', runsOutAt: w.runsOutAt || '',
              aside: !!w.aside, unlimited: !!w.unlimited, balance: !!w.balance, text: w.text || '',
            })),
          })));
        }
      } catch { /* gateway not up yet */ }
    }
    await sleep(30000, signal);
  }
}
function startQuotaLoop() {
  if (quotaAbort) { try { quotaAbort.abort(); } catch { /* ignore */ } }
  quotaAbort = new AbortController();
  quotaLoop(++quotaGen, quotaAbort.signal);
}
function abortLoops() {
  for (const c of [traceAbort, usageAbort, quotaAbort]) { if (c) { try { c.abort(); } catch { /* ignore */ } } }
  traceAbort = usageAbort = quotaAbort = null;
}
let pointerTimer = 0;
function restartLoops() { startTraceLoop(); startUsageLoop(); startQuotaLoop(); }

/* ── ipc ──────────────────────────────────────────────────────────────── */

/* 图标懒加载：渲染层只留 ~20 个核心图标（ui/icon-core.json），其余 220+ 在这里按需取。
   名称白名单 + 只读 assets/icons/ 下的 .svg/.png，结果在 lib/icons.cjs 里缓存。 */
ipcMain.handle('perch:get-icon', (_event, name) => icons.readIcon(ICONS, name));

ipcMain.handle('settings:get', () => publicSettings());
ipcMain.handle('settings:patch', (_event, patch) => applySettings(patch));
ipcMain.handle('gateway:test', async (_event, url) => {
  const gw = validGateway(url);
  if (!gw) return { ok: false, error: 'invalid url' };
  try {
    const res = await fetch(gw + '/v1/magpie/usage?period=today', { signal: AbortSignal.timeout(3000), headers: { accept: 'application/json' } });
    if (!res.ok) return { ok: false, status: res.status, error: 'HTTP ' + res.status };
    const u = await res.json();
    return { ok: true, status: res.status, calls: u.calls || 0 };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err).slice(0, 120) };
  }
});
/* app:info / usage:today / window:hide 三个通道在 ui/ 里零引用：usage 由 5s 循环 push、
   隐藏走托盘，删掉暴露面（preload 同步删除） */

/* 鼠标穿透 + 指针兜底轮询：渲染层把当前可交互矩形（窗口坐标）报上来，主进程每
   120ms 比对一次真实光标，漏掉 enter/leave 也能纠正（岛/卡的 hover 都靠它兜底）。 */
let hitRect = null;
let lastInside = null;
ipcMain.on('window:hit-rect', (_event, r) => {
  if (r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.w) && Number.isFinite(r.h)) {
    /* 宽高按剩余空间钳制：w 不能再单独按 WIN_WIDTH 算，否则越界矩形会把窗外光标判成 inside */
    const x = clamp(r.x, 0, WIN_WIDTH);
    const y = clamp(r.y, 0, WIN_HEIGHT);
    hitRect = { x, y, w: clamp(r.w, 0, WIN_WIDTH - x), h: clamp(r.h, 0, WIN_HEIGHT - y) };
  } else hitRect = null;
  lastInside = null;
});
ipcMain.on('window:ignore-mouse', (_event, ignore) => {
  if (!win || win.isDestroyed()) return;
  /* 点击穿透模式：窗口永远不吃鼠标，只能从托盘/快捷键关掉 */
  win.setIgnoreMouseEvents(settings.clickThrough ? true : !!ignore, { forward: true });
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
/* magpie CLI：先看默认安装位置，再扫 PATH（有的机器是 scoop/自定义目录装的） */
function magpieCliCandidates() {
  const out = [];
  if (process.env.LOCALAPPDATA) out.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'magpie', 'magpie.com'));
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (dir) out.push(path.join(dir, 'magpie.com'));
  }
  return out;
}

function findMagpieCli() {
  for (const p of magpieCliCandidates()) {
    try { if (fs.statSync(p).isFile()) return p; } catch { /* keep looking */ }
  }
  return null;
}

ipcMain.handle('open-routing', async () => {
  // same as the panel's 打开路由: open magpie's main window on the Routing page
  const exe = findMagpieCli();
  try {
    if (!exe) {
      await dialog.showMessageBox(win, {
        type: 'warning', title: 'Route Perch', buttons: ['好'], noLink: true,
        message: '找不到 magpie 命令行',
        detail: '在默认安装目录和 PATH 里都没有找到 magpie.com' + String.fromCharCode(10) + '请确认已安装 magpie，或先启动一次 magpie。',
      });
      return { ok: false, error: 'magpie cli not found' };
    }
    /* spawn 的失败是异步 emit 'error'：没有监听器会当成未捕获异常，直接把主进程打死 */
    const child = spawn(exe, ['gui', 'routing'], { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', (e) => {
      const msg = (e && e.message) || String(e);
      log('open-routing spawn failed: ' + msg);
      /* 不能静默失败：invoke 已经返回 ok，用户只能看到「点了没反应」 */
      if (win && !win.isDestroyed()) {
        dialog.showMessageBox(win, { type: 'warning', message: 'Route Perch', detail: '打开路由失败：' + msg, buttons: ['好'], noLink: true }).catch(() => {});
      }
    });
    child.unref();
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
  /* dragSent：越阈值时只告诉渲染层一次「真的在拖了」（提握态），松手/点击再清 */
  /* lastCx/lastCy：拖动按「增量」走（光标这一帧比上一帧动多少），跨不同缩放比的显示器不会整格跳 */
  dragStart = { x: bounds.x, y: bounds.y, cx: cursor.x, cy: cursor.y, lastCx: cursor.x, lastCy: cursor.y, moved: false, dragSent: false };
});

/* 可见形状（hitRect）在屏幕上的矩形：贴边判定、拖动钳制都按它来，不按 464 宽的整窗 */
function visibleRect() {
  const b = win.getBounds();
  const r = hitRect || { x: 0, y: 0, w: WIN_WIDTH, h: WIN_HEIGHT };
  return { x: b.x + r.x, y: b.y + r.y, w: r.w, h: r.h };
}

/* 拖动中：可见形状离哪条边够近就把那条边报给渲染层画引导线（松手才真吸） */
function snapEdgeNow() {
  if (!win || win.isDestroyed()) return '';
  const v = visibleRect();
  const area = workAreaFor(v);
  const dl = v.x - area.x;
  const dr = area.x + area.width - (v.x + v.w);
  const dt = v.y - area.y;
  const db = area.y + area.height - (v.y + v.h);
  if (dl <= SNAP_IN && dl <= dr && dt > 8 && db > 8) return 'left';
  if (dr <= SNAP_IN && dt > 8 && db > 8) return 'right';
  if (db <= SNAP_IN && db <= dl && db <= dr) return 'bottom';
  if (dt <= 8) return 'top';
  return '';
}
let snapEdgeSent = '';

/* 引导线在窗口坐标里的位置：贴着吸附那一侧的窗口边、沿可见形状展开（窗口坐标，随窗口走） */
function snapLineFor(edge) {
  if (!edge || !win || win.isDestroyed()) return null;
  const b = win.getBounds();
  const v = visibleRect();
  const y = clamp(v.y - b.y, 0, WIN_HEIGHT - 2);
  const x = clamp(v.x - b.x, 0, WIN_WIDTH - 2);
  if (edge === 'left') return { x: 0, y, w: 2, h: clamp(v.h, 0, WIN_HEIGHT - y) };
  if (edge === 'right') return { x: WIN_WIDTH - 2, y, w: 2, h: clamp(v.h, 0, WIN_HEIGHT - y) };
  if (edge === 'bottom') return { x, y: WIN_HEIGHT - 2, w: clamp(v.w, 0, WIN_WIDTH - x), h: 2 };
  return { x, y: 0, w: clamp(v.w, 0, WIN_WIDTH - x), h: 2 };
}
let snapLineAt = 0;

ipcMain.on('window:drag-move', () => {
  if (!win || win.isDestroyed() || !dragStart) return;
  const cursor = screen.getCursorScreenPoint();
  const fromStart = Math.hypot(cursor.x - dragStart.cx, cursor.y - dragStart.cy);
  if (!dragStart.moved && fromStart < DRAG_THRESHOLD) return;   // 阈值内不动，按点击处理
  /* 越过阈值的那一帧才叫「拖动开始」：渲染层测不到阈值（pointerup 前它只知道按下了），
     所以由主进程通知 → 提握态（阴影压紧、胶囊/轨道涨一点）晚 3px 才出现，不会误触 */
  if (!dragStart.moved) {
    dragStart.moved = true;
    dragStart.lastCx = cursor.x; dragStart.lastCy = cursor.y;   // 锚点重置到阈值帧
    if (!dragStart.dragSent) { dragStart.dragSent = true; send('drag', true); }
  }
  const b = win.getBounds();
  const stepX = cursor.x - dragStart.lastCx;
  const stepY = cursor.y - dragStart.lastCy;
  dragStart.lastCx = cursor.x; dragStart.lastCy = cursor.y;
  if (stepX === 0 && stepY === 0) return;
  const r = hitRect || { x: 0, y: 0, w: WIN_WIDTH, h: WIN_HEIGHT };
  const area = screen.getDisplayNearestPoint(cursor).workArea;
  /* 钳制：可见形状不能拖出工作区（窗口可以伸出去，只要看得见的部分还在屏内） */
  const minX = area.x - r.x;
  const maxX = area.x + area.width - r.x - r.w;
  const minY = area.y - r.y;
  const maxY = area.y + area.height - r.y - r.h;
  const nx = clamp(Math.round(b.x + stepX), minX, maxX);
  const ny = clamp(Math.round(b.y + stepY), minY, maxY);
  if (nx !== b.x || ny !== b.y) win.setPosition(nx, ny, false);
  /* 引导线：edge 变了立刻发；同一条边拖动中也按 32ms 补一次，让线跟着窗口/形状走 */
  const edge = snapEdgeNow();
  const now = Date.now();
  if (edge !== snapEdgeSent || (edge && now - snapLineAt > 32)) {
    snapEdgeSent = edge;
    snapLineAt = now;
    send('snap', { edge, line: snapLineFor(edge) });
  }
});

ipcMain.on('window:drag-end', () => {
  const st = dragStart;
  dragStart = null;
  snapEdgeSent = '';
  snapLineAt = 0;
  send('snap', { edge: '', line: null });
  send('drag', false);           // 纯点击也要清提握态（渲染层 pointerup 也会清，这里是兜底）
  if (!win || win.isDestroyed()) return;
  if (st && !st.moved) return;   // 没真正拖动：什么都不改
  const prevDock = settings.dock || 'top';
  const v = visibleRect();
  const area = workAreaFor(v);
  const dl = v.x - area.x;
  const dr = area.x + area.width - (v.x + v.w);
  const dt = v.y - area.y;
  const db = area.y + area.height - (v.y + v.h);
  const cx = area.x + (area.width - WIN_WIDTH) / 2;
  const cursor = screen.getCursorScreenPoint();
  let dock = 'top';
  if (dl <= SNAP_IN && dl <= dr && dt > 8 && db > 8) dock = 'left';
  else if (dr <= SNAP_IN && dt > 8 && db > 8) dock = 'right';
  else if (db <= SNAP_IN && db <= dl && db <= dr) dock = 'bottom';
  const b = win.getBounds();
  let x = b.x;
  let y = b.y;
  if (dock === 'left') x = area.x;
  else if (dock === 'right') x = area.x + area.width - WIN_WIDTH;
  /* P1-1：同停靠（底部→底部）保持窗口当前 x（随后统一走 snapBottomX ±24px 吸中），
     不能无条件塞 round(cx)，否则底部拖 3px 松手就弹回正中；跨停靠才用指针 x 居中起点 */
  else if (dock === 'bottom') { if (prevDock !== 'bottom') x = cursor.x - Math.round(WIN_WIDTH / 2); y = area.y + area.height - WIN_HEIGHT; }
  if (dock !== prevDock) {
    /* 换形态时把新形态的锚点放到指针下面：竖轨道中心 / 岛中心（避免跳 100+px） */
    if (dock === 'left' || dock === 'right') {
      y = cursor.y - Math.round(WIN_HEIGHT / 2);
    } else if (dock === 'bottom') {
      x = cursor.x - Math.round(WIN_WIDTH / 2);
      y = area.y + area.height - WIN_HEIGHT;
    } else {
      x = cursor.x - Math.round(WIN_WIDTH / 2);
      y = cursor.y - 21;
    }
  } else if (dock === 'top' && Math.abs(b.x - cx) < 24) {
    x = Math.round(cx);   // 只有离屏幕正中 24px 内才居中
  }
  if (dock === 'top' && dt <= 8) y = area.y + TOP_MARGIN - MARGIN;   // 贴顶：只吸 y，x 保持在放下的位置
  if (dock === 'bottom') {
    /* v0.8.0 底停靠：只有离水平居中 ±24px 内才吸附居中，否则保留放下的 x（底偏左/底偏右，重启不回正中） */
    x = core.snapBottomX(x, cx, 24);
    y = area.y + area.height - WIN_HEIGHT;
  }
  const bounds = fitBounds({ x, y }, area);
  // 'moved' 在 Windows 上不会为 setPosition 触发，位置在这里显式落盘
  settings.dock = dock;
  if (dock === 'top' || dock === 'bottom') settings.left = bounds.x;   // left 只记自由态/顶部/底部
  settings.top = bounds.y;
  saveSettings();
  /* 先让渲染层换形态（dock 类 + snapGeo），再移动窗口：
     反过来新位置会先露出 0–1 帧的旧形状 */
  send('settings', publicSettings());
  rebuildTray();
  suppressMovedUntil = Date.now() + 200;
  if (bounds.x !== b.x || bounds.y !== b.y) win.setPosition(bounds.x, bounds.y, false);
});

/* ── lifecycle ────────────────────────────────────────────────────────── */

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) win.showInactive();
    rebuildTray();   // 托盘「显示/隐藏浮窗」文案要跟着实际可见状态走
  });

  app.whenReady().then(() => {
    settings = loadSettings();
    saveSettings(); // rewrite the file with only the keys this version knows
    applyAutostart(!!settings.autostart);
    app.setAppUserModelId(app.isPackaged ? 'com.yudian0707.routeperch' : 'dev.routeperch.widget');
    createWindow();
    rebuildTray();
    /* 纯键盘入口：没有热键的话 skipTaskbar 的浮窗只能靠鼠标点托盘 */
    registerHotkey();
    initAutoUpdate();
    pointerTimer = setInterval(pollPointer, 120);
    const onDisplayChange = () => {
      if (!win || win.isDestroyed()) return;
      // 换分辨率 / 拔插显示器：按窗口现在所在的那块屏重新贴边、钳回工作区
      const b = win.getBounds();
      const area = workAreaFor(b);
      const dock = settings.dock || 'top';
      const x = dock === 'left' ? area.x
        : dock === 'right' ? area.x + area.width - WIN_WIDTH
          : dock === 'bottom' ? core.bottomDockX(settings.left, area, WIN_WIDTH) : b.x;
      const yy = dock === 'bottom' ? area.y + area.height - WIN_HEIGHT : b.y;
      const next = fitBounds({ x, y: yy }, area);
      if (typeof next.x === 'number' && ((settings.dock || 'top') === 'top' || dock === 'bottom')) settings.left = next.x;
      settings.top = next.y;
      saveSoon();
      suppressMovedUntil = Date.now() + 200;
      win.setBounds(next);
    };
    screen.on('display-metrics-changed', onDisplayChange);
    screen.on('display-added', onDisplayChange);
    screen.on('display-removed', onDisplayChange);
  });

  app.on('before-quit', () => { quitting = true; abortLoops(); try { globalShortcut.unregisterAll(); } catch { /* ignore */ } });
  app.on('window-all-closed', (event) => { if (!quitting) event.preventDefault(); });
}
