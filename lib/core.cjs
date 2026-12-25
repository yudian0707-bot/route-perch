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

module.exports = { resolveAutostartPath, validateTrace, mergeRects, pointInRect };
