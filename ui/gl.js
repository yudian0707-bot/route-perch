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
    /* 提握（拖动）时被 app.js 逐通道插值的四组材质参数；
       静止默认值 = 原来硬编码的那四个数（4/9/.40、1/2.5/.25、.18/.08/.60、.085/44） */
    'uniform vec3 uKey;',      // 主体阴影   offY, blur, alpha
    'uniform vec3 uContact;',  // 贴地阴影   offY, blur, alpha
    'uniform vec3 uRim;',      // 1px 内描边 aTop, aBot, halfW
    'uniform vec3 uRimCol;',   // v0.7.0：描边颜色（Dark 白 / Light 深冷灰发丝线）
    'uniform vec3 uHl;',       // 高光带 alpha, height, (保留)
    /* 停靠方向：阴影要朝屏幕内侧投（左停靠→朝右，右停靠→朝左，顶部→朝下）；
       侧边停靠时高光不再是顶部那条带，而是沿内侧边缘的柔光 */
    'uniform vec2 uDir; uniform float uSide; uniform float uSideX;',
    /* v0.6.0：在途请求时沿 1px 内描边走一圈的 Agent 主题色流光 */
    'uniform vec3 uFlow; uniform float uFlowA; uniform float uTime;',
    /* v0.8.0：浅色主题下的流光/边缘平衡（1=浅色） */
    'uniform float uLight;',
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
    'float hash21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;',
    '  float d = sdf(p);',
    '  float px = 1.0 / uDpr;',
    '  vec4 col = vec4(0.0);',
    '  if (uShadow > 0.0) {',
    '    float kd = sdf(p - uDir * uKey.x);',
    '    float s1 = 1.0 - smoothstep(-uKey.y, uKey.y, kd);',
    '    col = vec4(0.0, 0.0, 0.0, s1 * uKey.z * uShadow);',
    '    float cd = sdf(p - uDir * uContact.x);',
    '    float s2 = 1.0 - smoothstep(-uContact.y, uContact.y, cd);',
    '    col = over(vec4(0.0, 0.0, 0.0, s2 * uContact.z * uShadow), col);',
    '  }',
    '  float fill = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);',
    '  if (fill > 0.0) {',
    '    float n = hash21(floor(gl_FragCoord.xy));',
    '    vec3 fillCol = clamp(uColor + vec3((n - 0.5) * 0.014), 0.0, 1.0);',
    '    vec4 c = vec4(fillCol * (fill * uAlpha), fill * uAlpha);',
    '    float hl = uSide > 0.5',
    '      ? (1.0 - smoothstep(0.0, max(1.0, uHl.y), abs(p.x - uSideX))) * uHl.x * fill',
    '      : (1.0 - smoothstep(0.0, max(1.0, uHl.y), p.y - uTopY)) * uHl.x * fill;',
    '    c = over(vec4(vec3(hl), hl), c);',
    '    float vy = clamp((p.y - uTopY) / max(1.0, uBotY - uTopY), 0.0, 1.0);',
    '    float rimMask = clamp(1.0 - abs(d + 0.5) / max(0.001, uRim.z), 0.0, 1.0) * fill;',
    '    float sa = mix(uRim.x, uRim.y, vy) * rimMask;',
    '    vec2 q = p - uBox.xy;',
    '    float ang = atan(q.y, q.x);',
    '    float behind = mod(uTime * 2.1 - ang, 6.2831853);',
    '    float comet = exp(-behind * 3.2);',
    /* 浅色主题：彗星降低饱和与峰值亮度（深色行 0.25 灰化合度），避免白卡上像荧光笔 */
    '    float fa = uFlowA * comet * rimMask * mix(1.0, 0.82, uLight);',
    '    sa = clamp(sa + fa * mix(0.9, 0.78, uLight), 0.0, 1.0);',
    '    vec3 flowTint = mix(uFlow, vec3(dot(uFlow, vec3(0.299, 0.587, 0.114))), mix(0.25, 0.5, uLight));',
    '    vec3 rimCol = mix(uRimCol, flowTint, clamp(uFlowA * comet * mix(1.4, 0.95, uLight), 0.0, 1.0));',
    '    c = over(vec4(rimCol * sa, sa), c);',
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
    for (const n of ['uRes', 'uDpr', 'uBox', 'uRad4', 'uDrop', 'uK', 'uAlpha', 'uColor', 'uTopY', 'uBotY', 'uShadow',
      'uKey', 'uContact', 'uRim', 'uRimCol', 'uHl', 'uDir', 'uSide', 'uSideX', 'uFlow', 'uFlowA', 'uTime', 'uLight']) {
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

  /* 静止态材质（= 原来写死在 shader 里的那四个数）：调用方不传 key/contact/rim/hl 时用它们 */
  const DEF_KEY = [4, 9, 0.40];
  const DEF_CONTACT = [1, 2.5, 0.25];
  const DEF_RIM = [0.18, 0.08, 0.60];
  const DEF_HL = [0.085, 44, 0];

  /* s: { cx, cy, hw, hh, rad4:[tl,tr,br,bl], drop:[x,y,r,on], k, alpha, color:[r,g,b], topY, botY, shadow,
          key:[offY,blur,alpha], contact:[offY,blur,alpha], rim:[aTop,aBot,halfW], hl:[alpha,height,0] } */
  function draw(s) {
    if (!gl || !prog) return;
    const key = s.key || DEF_KEY, contact = s.contact || DEF_CONTACT;
    const rim = s.rim || DEF_RIM, hl = s.hl || DEF_HL;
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
    gl.uniform3f(loc.uKey, key[0], key[1], key[2]);
    gl.uniform3f(loc.uContact, contact[0], contact[1], contact[2]);
    gl.uniform3f(loc.uRim, rim[0], rim[1], rim[2]);
    const rimCol = s.rimCol || [1, 1, 1];
    gl.uniform3f(loc.uRimCol, rimCol[0], rimCol[1], rimCol[2]);
    gl.uniform3f(loc.uHl, hl[0], hl[1], hl[2] || 0);
    const dir = s.dir || [0, 1];
    gl.uniform2f(loc.uDir, dir[0], dir[1]);
    gl.uniform1f(loc.uSide, s.side || 0);
    gl.uniform1f(loc.uSideX, s.sideX || 0);
    const flow = s.flow || [1, 1, 1];
    gl.uniform3f(loc.uFlow, flow[0], flow[1], flow[2]);
    gl.uniform1f(loc.uFlowA, s.flowA || 0);
    gl.uniform1f(loc.uTime, s.time || 0);
    gl.uniform1f(loc.uLight, s.light ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  return { init, draw, resize, ok: () => !!gl };
})();
