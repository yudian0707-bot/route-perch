'use strict';
/* 渲染层与单测共用的纯几何函数：命中区合并 / 点是否在矩形内。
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

  /* 命中区几何（窗口坐标）：top/left/right/bottom 四态，单测与渲染共用同一份 */
  function islandRectOf(dock, W, H) {
    if (dock === 'left') return { x: 0, y: (H - 96) / 2, w: 34, h: 96 };
    if (dock === 'right') return { x: W - 34, y: (H - 96) / 2, w: 34, h: 96 };
    if (dock === 'bottom') return { x: (W - 180) / 2, y: H - 38, w: 180, h: 34 };
    return { x: (W - 180) / 2, y: 4, w: 180, h: 34 };
  }
  function cardRectOf(dock, W, H, islandMode) {
    if (dock === 'left') return { x: 0, y: (H - 149) / 2, w: 440, h: 149 };
    if (dock === 'right') return { x: W - 440, y: (H - 149) / 2, w: 440, h: 149 };
    if (!islandMode) return { x: (W - 440) / 2, y: dock === 'bottom' ? H - 161 : 12, w: 440, h: 149 };
    if (dock === 'bottom') return { x: (W - 440) / 2, y: H - 161, w: 440, h: 157 };
    return { x: (W - 440) / 2, y: 4, w: 440, h: 157 };
  }
  return { mergeRects, pointInRect, islandRectOf, cardRectOf };
});
