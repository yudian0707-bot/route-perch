'use strict';
/* 渲染层与单测共用的纯函数：命中区几何 / 脱敏 / 倒计时 / 快捷键 / 配额摘要。
   浏览器里挂到 window.Shared，Node 里可 require。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Shared = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function mergeRects(a, b) {
    if (!a) return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
    if (!b) return { x: a.x, y: a.y, w: a.w, h: a.h };
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const x2 = Math.max(a.x + a.w, b.x + b.w), y2 = Math.max(a.y + a.h, b.y + b.h);
    return { x, y, w: x2 - x, h: y2 - y };
  }
  function pointInRect(r, x, y) {
    return !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  /* 命中区几何（窗口坐标）：top/left/right/bottom 四态，单测与渲染共用同一份。
     v0.9.0：pillW 可选（空闲 180 / Live Activity 动态舒展至 222），省略保持 180 兼容。 */
  function islandRectOf(dock, W, H, pillW) {
    if (dock === 'left') return { x: 0, y: (H - 96) / 2, w: 34, h: 96 };
    if (dock === 'right') return { x: W - 34, y: (H - 96) / 2, w: 34, h: 96 };
    const w = Number.isFinite(pillW) && pillW > 0 ? pillW : 180;
    if (dock === 'bottom') return { x: (W - w) / 2, y: H - 38, w, h: 34 };
    return { x: (W - w) / 2, y: 4, w, h: 34 };
  }
  function cardRectOf(dock, W, H, islandMode) {
    if (dock === 'left') return { x: 0, y: (H - 149) / 2, w: 440, h: 149 };
    if (dock === 'right') return { x: W - 440, y: (H - 149) / 2, w: 440, h: 149 };
    if (!islandMode) return { x: (W - 440) / 2, y: dock === 'bottom' ? H - 161 : 12, w: 440, h: 149 };
    if (dock === 'bottom') return { x: (W - 440) / 2, y: H - 161, w: 440, h: 157 };
    return { x: (W - 440) / 2, y: 4, w: 440, h: 157 };
  }

  /* 松手后是否需要冻结提握通道（等新形态落定）：任何吸附边（含底边），
     或者「没有吸附边的跨停靠切换」（从侧边/底部拖回中间 → dock 回 top）。 */
  function dragGuardNeeded(edge, dock) {
    if (edge === 'left' || edge === 'right' || edge === 'bottom' || edge === 'top') return true;
    return !edge && dock !== 'top';
  }

  /* U3 隐私遮罩：账号/邮箱/本地路径脱敏。
     irisc7110@gmail.com → ir***@gmail.com；短名 main → m***；
     本地路径（含用户名目录）→ …/<尾部脱敏> */
  function maskAccount(s) {
    const str = String(s == null ? '' : s).trim();
    if (!str) return '';
    const at = str.indexOf('@');
    if (at > 0) {
      const local = str.slice(0, at), domain = str.slice(at);
      return (local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2)) + '***' + domain;
    }
    if (/[\\/]/.test(str) || /^[A-Za-z]:/.test(str)) {
      const parts = str.split(/[\\/]+/).filter(Boolean);
      const tail = parts[parts.length - 1] || '';
      return '…/' + maskAccount(tail);
    }
    if (str.length <= 1) return str + '***';
    if (str.length <= 4) return str.slice(0, 1) + '***';
    return str.slice(0, 2) + '***';
  }

  /* 字符串里内嵌的邮箱 / Windows 路径脱敏（用于错误文案等混合文本） */
  function maskText(s) {
    return String(s == null ? '' : s)
      .replace(/[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => maskAccount(m))
      .replace(/[A-Za-z]:\\(?:[^\s\\/:*?"<>|]+\\?)+/g, (m) => maskAccount(m));
  }

  /* U1 配额倒计时：接受 ISO 字符串 / 秒级或毫秒级时间戳（数字或数字串）。
     verb 默认「重置」，额度用完类窗口传「用完」→「22天后用完」 */
  function fmtResetIn(resetsAt, nowMs, verb) {
    const v = verb || '重置';
    let t = NaN;
    if (typeof resetsAt === 'number' && Number.isFinite(resetsAt) && resetsAt > 0) {
      t = resetsAt < 1e12 ? resetsAt * 1000 : resetsAt;
    } else {
      const s = String(resetsAt == null ? '' : resetsAt).trim();
      if (!s) return '';
      if (/^\d+(\.\d+)?$/.test(s)) {
        const n = Number(s);
        t = n < 1e12 ? n * 1000 : n;
      } else t = Date.parse(s);
    }
    if (!Number.isFinite(t)) return '';
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const ms = t - now;
    if (ms <= 60 * 1000) return v === '用完' ? '即将用完' : '即将重置';
    const mins = Math.floor(ms / 60000);
    const days = Math.floor(mins / 1440);
    const hours = Math.floor((mins % 1440) / 60);
    const rem = mins % 60;
    if (days > 0) return days + '天' + (hours > 0 ? hours + '小时' : '') + '后' + v;
    if (hours > 0) return hours + '小时' + (rem > 0 ? rem + '分' : '') + '后' + v;
    return rem + '分后' + v;
  }

  /* U5 键盘事件 → Electron Accelerator（纯函数）：修饰键 + 单主键。
     返回 null 表示只有修饰键 / 不可用键（调用方忽略本次按键） */
  function keyEventToAccelerator(ev) {
    if (!ev) return null;
    const key = String(ev.key || '');
    const code = String(ev.code || '');
    if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'OS', 'Super', 'Dead', 'Unidentified'].includes(key)) return null;
    const mods = [];
    if (ev.ctrlKey) mods.push('Control');
    if (ev.altKey) mods.push('Alt');
    if (ev.shiftKey) mods.push('Shift');
    if (ev.metaKey) mods.push('Meta');
    let main = '';
    if (/^Key[A-Z]$/.test(code)) main = code.slice(3);
    else if (/^Digit[0-9]$/.test(code)) main = code.slice(5);
    else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) main = key;
    else if (key === ' ') main = 'Space';
    else if (key === 'Escape') main = 'Esc';
    else if (['Enter', 'Tab', 'Backspace', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) main = key;
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) main = key.replace('Arrow', '');
    else if (key.length === 1 && /[a-z0-9]/i.test(key)) main = key.toUpperCase();
    if (!main) return null;
    return mods.concat(main).join('+');
  }

  /* U1 配额摘要：从 /v1/magpie/quotas 行里挑出匹配账号/provider 的最紧窗口。
     返回 null 表示没有可用数据；账号报错时 { ratio:0, err:true, error }。
     字段：ratio(0..1) pct display windowName resetsAt plan error */
  function tightestQuota(rows, key, sub) {
    if (!key || !Array.isArray(rows)) return null;
    const list = rows.filter((r) => r && r.provider === key);
    if (!list.length) return null;
    const usable = (w) => w && !w.aside && !w.unlimited && !w.balance && !w.text && Number.isFinite(w.remaining);
    let pool = list;
    if (sub) {
      const hit = pool.filter((r) => r.user === sub || r.name === sub || (r.user && sub.includes(r.user)) || (r.name && sub.includes(r.name)));
      if (hit.some((r) => (r.windows || []).some(usable))) pool = hit;
    }
    let best = null;
    for (const row of pool) {
      for (const w of row.windows || []) {
        if (!usable(w)) continue;
        const ratio = Math.max(0, Math.min(1, w.remaining / 100));
        if (best == null || ratio < best.ratio) {
          best = {
            ratio, err: false,
            pct: Math.round(Math.max(0, Math.min(100, Number(w.remaining)))),
            display: w.display || (Math.round(Number(w.remaining)) + '%'),
            windowName: w.name || '',
            /* 真实接口：窗口 resetsAt（周期重置）或 runsOutAt（额度预计耗尽时刻），行 until 兜底 */
            resetsAt: w.resetsAt || w.runsOutAt || row.until || '',
            resetMode: (!w.resetsAt && (w.runsOutAt || row.until)) ? 'runsOut' : 'reset',
            plan: row.plan || '',
            error: '',
          };
        }
      }
    }
    if (best) {
      if (!best.plan) best.plan = (pool.find((r) => r.plan) || {}).plan || '';
      return best;
    }
    const errRow = pool.find((r) => r.error);
    if (errRow) return { ratio: 0, err: true, pct: 0, display: '', windowName: '', resetsAt: '', resetMode: 'reset', plan: errRow.plan || '', error: String(errRow.error).slice(0, 120) };
    return null;
  }

  return { mergeRects, pointInRect, islandRectOf, cardRectOf, dragGuardNeeded, maskAccount, maskText, fmtResetIn, keyEventToAccelerator, tightestQuota };
});
