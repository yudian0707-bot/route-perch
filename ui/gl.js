'use strict';
/* ── WebGL SDF 形变面（v0.9.0 · Optical Instrument 液态光学外壳）───────────
   形变面不再用 CSS border-radius 画，而是一个高精 fragment shader：
   · 主体 = 四角可独立设半径的圆角矩形 SDF（tl/tr/br/bl，贴边停靠时外侧为 0）
   · 液滴 = 扁椭圆 smooth-min（metaball）融合（可开关）
   · v0.9.0 光学升级：
     - 纵向双色材质渐变（uColorTop → uColorBot）+ 精细阳极氧化/凝瓷微颗粒
     - 活跃 Agent 中央环境微光晕（uAuraA，静止 0% 耗电）
     - 悬停光标感应顶缘/内缘折射反光（uPtr = x, y, strength，弹簧阻尼静止停帧）
     - 双组分彗星描边流光（锐利白芯光核 + 丝滑宽光尾，深/浅主题独立调校）
     - 双层解析阴影（key + contact）+ 精密顶亮底暗 1px 倒角内描边
   WebGL 不可用时自动退回 CSS 外观。 */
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
    'uniform vec3 uColorTop;', // v0.9.0：机身顶部材质色
    'uniform vec3 uColorBot;', // v0.9.0：机身底部材质色
    'uniform float uTopY; uniform float uBotY; uniform float uShadow;',
    /* 提握（拖动）时被 app.js 逐通道插值的四组材质参数 */
    'uniform vec3 uKey;',      // 主体阴影   offY, blur, alpha
    'uniform vec3 uContact;',  // 贴地阴影   offY, blur, alpha
    'uniform vec3 uRim;',      // 1px 内描边 aTop, aBot, halfW
    'uniform vec3 uRimCol;',   // 描边颜色（Dark 冷白 / Light 深冷灰发丝线）
    'uniform vec3 uHl;',       // 高光带 alpha, height, (保留)
    /* 停靠方向：阴影朝屏幕内侧投；侧边停靠时高光沿内侧边缘 */
    'uniform vec2 uDir; uniform float uSide; uniform float uSideX;',
    /* 在途流光 + 中央 Agent 环境微光晕 */
    'uniform vec3 uFlow; uniform float uFlowA; uniform float uTime;',
    'uniform float uAuraA;',   // v0.9.0：活跃 Agent 中央环境微光（0..1）
    'uniform vec3 uPtr;',      // v0.9.0：悬停光标折射反光（cssX, cssY, strength 0..1）
    'uniform float uLight;',   // 1 = 浅色凝瓷主题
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
    '    vec3 shCol = mix(vec3(0.0), vec3(0.05, 0.08, 0.16), uLight);',
    '    col = vec4(shCol * (s1 * uKey.z * uShadow), s1 * uKey.z * uShadow);',
    '    float cd = sdf(p - uDir * uContact.x);',
    '    float s2 = 1.0 - smoothstep(-uContact.y, uContact.y, cd);',
    '    col = over(vec4(shCol * (s2 * uContact.z * uShadow), s2 * uContact.z * uShadow), col);',
    '  }',
    '  float fill = 1.0 - smoothstep(-0.5 * px, 0.5 * px, d);',
    '  if (fill > 0.0) {',
    '    float vy = clamp((p.y - uTopY) / max(1.0, uBotY - uTopY), 0.0, 1.0);',
    '    float n = hash21(floor(gl_FragCoord.xy));',
    '    float grain = mix(0.011, 0.006, uLight);',
    '    vec3 baseCol = mix(uColorTop, uColorBot, vy);',
    '    vec3 fillCol = clamp(baseCol + vec3((n - 0.5) * grain), 0.0, 1.0);',
    '    vec4 c = vec4(fillCol * (fill * uAlpha), fill * uAlpha);',
    /* v0.9.0：活跃 Agent 中央环境光学微晕（温和内光，静止 uAuraA=0 零开销） */
    '    if (uAuraA > 0.002) {',
    '      vec2 aq = (p - vec2(uBox.x, uBox.y + uBox.w * 0.05)) / vec2(max(46.0, uBox.z * 0.92), max(26.0, uBox.w * 1.15));',
    '      float aura = exp(-dot(aq, aq) * 2.2) * uAuraA * mix(0.115, 0.072, uLight) * fill;',
    '      vec3 auraTint = mix(uFlow, mix(uFlow, vec3(1.0), 0.18), 1.0 - uLight);',
    '      c = over(vec4(auraTint * aura, aura), c);',
    '    }',
    /* 顶缘/内缘柔和光学反光带 */
    '    float hl = uSide > 0.5',
    '      ? (1.0 - smoothstep(0.0, max(1.0, uHl.y), abs(p.x - uSideX))) * uHl.x * fill',
    '      : (1.0 - smoothstep(0.0, max(1.0, uHl.y), p.y - uTopY)) * uHl.x * fill;',
    '    c = over(vec4(vec3(hl), hl), c);',
    /* v0.9.0：悬停光标折射微光（随指针在机身内缓动，离开自动收归 0） */
    '    float ptrMask = 0.0;',
    '    if (uPtr.z > 0.005) {',
    '      float pd = length((p - uPtr.xy) / vec2(max(44.0, uBox.z * 0.48), max(24.0, uBox.w * 0.58)));',
    '      ptrMask = exp(-pd * pd * 1.85) * uPtr.z * fill;',
    '      float surfSheen = ptrMask * mix(0.042, 0.12, uLight);',
    '      c = over(vec4(vec3(surfSheen), surfSheen), c);',
    '    }',
    /* 精密 1px 倒角内描边 + 暗色内微槽增强立体感 */
    '    float rimMask = clamp(1.0 - abs(d + 0.5) / max(0.001, uRim.z), 0.0, 1.0) * fill;',
    '    if (uLight < 0.5) {',
    '      float groove = clamp(1.0 - abs(d + 1.6) / 0.7, 0.0, 1.0) * fill * 0.24;',
    '      c = over(vec4(0.0, 0.0, 0.0, groove), c);',
    '    }',
    '    float sa = mix(uRim.x, uRim.y, vy) * rimMask;',
    /* 光标贴近边沿时微提描边镜面反射 */
    '    if (ptrMask > 0.002) {',
    '      float rimPtr = ptrMask * rimMask * mix(0.20, 0.22, uLight);',
    '      vec3 ptrRimCol = mix(vec3(0.88, 0.93, 1.0), vec3(1.0), uLight);',
    '      c = over(vec4(ptrRimCol * rimPtr, rimPtr), c);',
    '    }',
    /* v0.9.0：双组分彗星流光（高亮焦点光核 + 丝滑宽尾迹） */
    '    vec2 q = p - uBox.xy;',
    '    float ang = atan(q.y, q.x);',
    '    float behind = mod(uTime * 2.15 - ang, 6.2831853);',
    '    float core = exp(-behind * 5.2);',
    '    float tail = exp(-behind * 1.65) * 0.42;',
    '    float comet = clamp(core + tail, 0.0, 1.0);',
    '    float fa = uFlowA * comet * rimMask * mix(1.05, 0.88, uLight);',
    '    sa = clamp(sa + fa * mix(0.95, 0.82, uLight), 0.0, 1.0);',
    '    vec3 flowBase = mix(uFlow, vec3(dot(uFlow, vec3(0.299, 0.587, 0.114))), mix(0.18, 0.36, uLight));',
    /* 焦点光核偏冷白，尾迹保持 Agent 主题色 */
    '    vec3 flowCol = mix(flowBase, vec3(0.96, 0.98, 1.0), core * mix(0.45, 0.18, uLight));',
    '    vec3 rimCol = mix(uRimCol, flowCol, clamp(uFlowA * comet * mix(1.55, 1.08, uLight), 0.0, 1.0));',
    '    c = over(vec4(rimCol * sa, sa), c);',
    /* 浅色凝瓷顶缘再加一条 1px 纯白内反光，与冷灰外框构成真正玻璃倒角 */
    '    if (uLight > 0.5) {',
    '      float topRim = clamp(1.0 - abs(d + 1.4) / 0.7, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.35, vy)) * fill * 0.65;',
    '      c = over(vec4(vec3(topRim), topRim), c);',
    '    }',
    '    col = over(c, col);',
    '  }',
    '  gl_FragColor = col;',
    '}',
  ].join('\n');

  let gl = null, prog = null, canvas = null, buf = null;
  let onState = null;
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
        e.preventDefault();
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
    for (const n of ['uRes', 'uDpr', 'uBox', 'uRad4', 'uDrop', 'uK', 'uAlpha', 'uColorTop', 'uColorBot',
      'uTopY', 'uBotY', 'uShadow', 'uKey', 'uContact', 'uRim', 'uRimCol', 'uHl',
      'uDir', 'uSide', 'uSideX', 'uFlow', 'uFlowA', 'uTime', 'uAuraA', 'uPtr', 'uLight']) {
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

  const DEF_KEY = [4, 9.5, 0.44];
  const DEF_CONTACT = [1, 2.5, 0.28];
  const DEF_RIM = [0.22, 0.08, 0.62];
  const DEF_HL = [0.09, 42, 0];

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
    const cTop = s.colorTop || s.color || [0.11, 0.12, 0.16];
    const cBot = s.colorBot || s.color || [0.075, 0.082, 0.105];
    gl.uniform3f(loc.uColorTop, cTop[0], cTop[1], cTop[2]);
    gl.uniform3f(loc.uColorBot, cBot[0], cBot[1], cBot[2]);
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
    gl.uniform1f(loc.uAuraA, s.auraA != null ? s.auraA : (s.flowA || 0));
    const ptr = s.ptr || [0, 0, 0];
    gl.uniform3f(loc.uPtr, ptr[0], ptr[1], ptr[2]);
    gl.uniform1f(loc.uLight, s.light ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  return { init, draw, resize, ok: () => !!gl };
})();
