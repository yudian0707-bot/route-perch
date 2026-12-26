'use strict';
/* 主进程用到的纯函数（可被 node 单测直接 require，不依赖 electron） */
const fs = require('fs');
const { mergeRects, pointInRect } = require('../ui/shared.js');

/* portable 版要登记外层便携 exe；process.execPath 是 %TEMP% 里的解包副本 */
function resolveAutostartPath(execPath, portableFile, exists) {
  const isFile = exists || ((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  if (portableFile && isFile(portableFile)) return portableFile;
  return execPath;
}

/* 长轮询 trace 的负载校验：200 但不是 trace 形状也算失败 */
function validateTrace(d) {
  if (!d || typeof d !== 'object') return null;
  if (typeof d.seq !== 'number' || !Array.isArray(d.routes)) return null;
  return d;
}

/* settings 广播判定（v0.7.0 P0）：applySettings 的 dock 分支为了「先换形态再移窗」
   会在其它键落盘前先发一次 settings，但那次只覆盖 dock/anchor。若 patch 里还带了
   别的键（theme/island/alpha…），落盘后的补发不能因为「patch 里有 dock」就被跳过；
   反过来 dock 未变（没提前发）时也要按「有没有其它键」补发，否则 theme 到不了渲染层。
   dockSentEarly = dock 分支里确实已经发过一次。 */
function needSettingsResend(patch, dockSentEarly) {
  if (!patch || typeof patch !== 'object') return false;
  const otherKeys = Object.keys(patch).some((k) => k !== 'dock' && k !== 'anchor' && patch[k] !== undefined);
  if (dockSentEarly) return otherKeys;
  return otherKeys || patch.dock === undefined;
}

module.exports = { resolveAutostartPath, validateTrace, needSettingsResend, mergeRects, pointInRect };
