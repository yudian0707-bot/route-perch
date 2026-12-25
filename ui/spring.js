'use strict';
/* 单位质量弹簧闭式解：x'' + 2ζω x' + ω²(x - target) = 0
   返回 [x(t), v(t)]。浏览器里挂到 window.SpringSolver，Node 里可 require（单测用同一份实现）。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SpringSolver = api;
})(typeof self !== 'undefined' ? self : this, function () {
  function springAdvance(x, v, target, preset, dt) {
    const w0 = 2 * Math.PI / preset.r;
    const z = preset.z;
    const dx = x - target;
    if (z < 1) {
      const wd = w0 * Math.sqrt(1 - z * z);
      const e = Math.exp(-z * w0 * dt);
      const c = Math.cos(wd * dt), sn = Math.sin(wd * dt);
      const A = dx, B = (v + z * w0 * dx) / wd;
      return [target + e * (A * c + B * sn),
        e * ((B * wd - z * w0 * A) * c - (A * wd + z * w0 * B) * sn)];
    }
    if (Math.abs(z - 1) < 1e-6) {
      const e = Math.exp(-w0 * dt);
      const A = dx, B = v + w0 * dx;
      const q = A + B * dt;
      return [target + e * q, e * (B - w0 * q)];
    }
    const sq = Math.sqrt(z * z - 1);
    const r1 = -w0 * (z - sq), r2 = -w0 * (z + sq);
    const c1 = (v - r2 * dx) / (r1 - r2), c2 = dx - c1;
    const e1 = Math.exp(r1 * dt), e2 = Math.exp(r2 * dt);
    return [target + c1 * e1 + c2 * e2, c1 * r1 * e1 + c2 * r2 * e2];
  }
  return { springAdvance };
});
