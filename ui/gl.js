'use strict';
/* ── WebGL SDF 形变面（C 方案）────────────────────────────────────────────
   形变面不再用 CSS border-radius 画，而是一个 fragment shader：
   · 主体 = 四角可独立设半径的圆角矩形 SDF（tl/tr/br/bl，贴边停靠时外侧为 0）
   · 液滴 = 一个圆，和主体用 smooth-min（metaball）融合 → 形变时下沿/内侧鼓出
     一滴「水」，颈部是平滑过渡，停稳后液滴半径归零、融合回主体
   · 逐像素 AA（0.5 设备像素）、两层解析阴影（key + contact）、1px 内描边
     （顶亮底暗）、顶部 44px 高光带 —— 全是 SDF 上算的，不用 DOM box-shadow
   DOM 的 .morph 退化成「内容裁切器」：透明背景 + overflow hidden + border-radius，
   保证 .sheet 里的文字不会超出形变面。WebGL 不可用时自动退回原来的 CSS 外观。 */
window.PerchGL = (() => {
  const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
  const FRAG = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uDpr;',
    'uniform vec4 uBox;',      // cx, cy, halfW, halfH（CSS px）
    'uniform vec4 uRad4;',     // tl, tr, br, bl
    'uniform vec4 uDrop;',     // cx, cy, rx, ry（rx<=0.5 表示没有）
    'uniform float uK;',       // smooth-min k
    'uniform float uAlpha;',   // 卡片透明度
    'uniform vec3 uColor;',
    'uniform float uTopY; uniform float uBotY; uniform float uShadow;',
    'float sdRound4(vec2 p, vec2 b, vec4 r) {',
    '  float rad = (p.x > 0.0) ? ((p.y > 0.0) ? r.z : r.y) : ((p.y > 0.0) ? r.w : r.x);',
    '  vec2 q = abs(p) - b + rad;',
    '  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - rad;',
    '}',
    'float smin(float a, float b, float k) {',
    '  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);',
    '  return mix(b, a, h) - k * h * (1.0 - h);',
    '}',
    'float sdf(vec2 p) {',
    '  float d = sdRound4(p - uBox.xy, uBox.zw, uRad4);',
    '  if (uDrop.z > 0.5) {',
    '    vec2 q = (p - uDrop.xy) / vec2(uDrop.z, uDrop.w);',
    '    float dd = (length(q) - 1.0) * min(uDrop.z, uDrop.w);',
    '    d = smin(d, dd, uK);',
    '  }',
    '  return d;',
    '}',
    'vec4 over(vec4 top, vec4 bot) { return top + bot * (1.0 - top.a); }',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;',
    '  float d = sdf(p);',
    '  float px = 1.0 / uDpr;',
    '  vec4 col = vec4(0.0);',
    '  if (uShadow > 0.0) {',
    '    float s1 = 1.0 - smoothstep(-9.0, 9.0, sdf(p - vec2(0.0, 4.0)));',
    '    col = vec4(0.0, 0.0, 0.0, s1 * 0.40 * uShadow);',
    '    float s2 = 1.0 - smoothstep(-2.5, 2.5, sdf(p - vec2(0.0, 1.0)));',
    '    col = over(vec4(0.0, 0.0, 0.0, s2 * 0.25 * uShadow), col);',
    '  }',
    '  float fill = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);',
    '  if (fill > 0.0) {',
    '    vec4 c = vec4(uColor * (fill * uAlpha), fill * uAlpha);',
    '    float hl = (1.0 - smoothstep(0.0, 44.0, p.y - uTopY)) * 0.085 * fill;',
    '    c = over(vec4(vec3(hl), hl), c);',
    '    float vy = clamp((p.y - uTopY) / max(1.0, uBotY - uTopY), 0.0, 1.0);',
    '    float sa = mix(0.18, 0.08, vy) * clamp(1.0 - abs(d + 0.5) / 0.6, 0.0, 1.0) * fill;',
    '    c = over(vec4(vec3(sa), sa), c);',
    '    col = over(c, col);',
    '  }',
    '  gl_FragColor = col;',
    '}',
  ].join('\n');

  let gl = null, prog = null, canvas = null, buf = null;
  let onState = null;   // 上下文丢失/恢复时通知外面（app.js 用它切 body.sdf 回退 CSS 外观）
  let bound = false;
  const loc = {};

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('PerchGL shader:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  function init(c, cb) {
    canvas = c;
    if (cb) onState = cb;
    if (!bound) {
      bound = true;
      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();          // 允许浏览器恢复上下文
        gl = null; prog = null;
        if (onState) onState(false);
      });
      canvas.addEventListener('webglcontextrestored', () => {
        if (init(canvas) && onState) onState(true);
      });
    }
    try {
      gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    } catch (e) { gl = null; }
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('PerchGL link:', gl.getProgramInfoLog(prog));
      gl = null; return false;
    }
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uDpr', 'uBox', 'uRad4', 'uDrop', 'uK', 'uAlpha', 'uColor', 'uTopY', 'uBotY', 'uShadow']) {
      loc[n] = gl.getUniformLocation(prog, n);
    }
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    resize();
    return true;
  }

  function resize() {
    if (!gl || !canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.__dpr = dpr;
  }

  /* s: { cx, cy, hw, hh, rad4:[tl,tr,br,bl], drop:[x,y,r,on], k, alpha, color:[r,g,b], topY, botY, shadow } */
  function draw(s) {
    if (!gl || !prog) return;
    const dpr = canvas.__dpr || 1;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    gl.uniform2f(loc.uRes, canvas.width, canvas.height);
    gl.uniform1f(loc.uDpr, dpr);
    gl.uniform4f(loc.uBox, s.cx, s.cy, s.hw, s.hh);
    gl.uniform4f(loc.uRad4, s.rad4[0], s.rad4[1], s.rad4[2], s.rad4[3]);
    gl.uniform4f(loc.uDrop, s.drop[0], s.drop[1], s.drop[2], s.drop[3]);
    gl.uniform1f(loc.uK, s.k);
    gl.uniform1f(loc.uAlpha, s.alpha);
    gl.uniform3f(loc.uColor, s.color[0], s.color[1], s.color[2]);
    gl.uniform1f(loc.uTopY, s.topY);
    gl.uniform1f(loc.uBotY, s.botY);
    gl.uniform1f(loc.uShadow, s.shadow);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  return { init, draw, resize, ok: () => !!gl };
})();
