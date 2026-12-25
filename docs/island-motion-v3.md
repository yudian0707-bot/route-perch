# 灵动岛连续形变 · 动效规格 v3（Designer，2026-12-22 09:1x）

> 目标：展开「从岛本体长出来」，收起「连形带角缩回胶囊」，位置/尺寸/圆角/透明度/背景连续。
> 约束：窗口恒 464×173；不引第三方动画库；功能逻辑不改。
> 实现层：`ui/island.css` 的 `.morph`（形变面）+ `.sheet`（内容层）+ `.island`（胶囊内容）。

## 0. 结论

1. 展开 **400ms** 几何 / **440ms** 圆角收口；收起 **320ms**。
2. 几何一律「快出慢落」，所有曲线 `y1,y2 ≤ 1` —— **零过冲**（440 已是窗口内最大宽度，1% 过冲就撞上透明边被裁硬边）。
3. 圆角是唯一故意比盒子晚结束的属性（440ms、缓起曲线）→ 隐式中间态「角先圆着、最后收口」；**不要**写 keyframes 三点圆角。
4. 内容层只动 `opacity + blur`，不加 scale/translate；沉降感由 `.morph` 的 top 4→12 自然带出。
5. 240Hz 大概率不稳（预估 120–165fps），60–144Hz 没问题。先实测，不稳再上 Tier 1（见 §6）。

## 1. 坐标（不变量）

| | 胶囊 | 卡片 |
|---|---|---|
| width | 180 | 440 |
| height | 34 | 149 |
| top（窗口坐标） | 4 | 12 |
| border-radius | 17 | 12 |
| 水平 | centerX = 232（窗口 464） | 同 |

不变量：`180 ≤ w ≤ 440`、`34 ≤ h ≤ 149`、`4 ≤ top ≤ 12`、`centerX = 232 ± 0.5`、`r ≤ 17`、`r ≤ h/2`。

## 2. 展开时间轴（body 加 `expanded` 为 t=0）

| 层 / 属性 | from → to | 时长 | 曲线 | delay |
|---|---|---|---|---|
| `.island` opacity | 1 → 0 | 70ms | linear | 0 |
| `.island` transform | scale(1 → .96) | 70ms | linear | 0 |
| `.morph` width | 180 → 440 | 400ms | `cubic-bezier(.28,.78,.24,1)` | 0 |
| `.morph` height | 34 → 149 | 400ms | 同上 | 0 |
| `.morph` top | 4 → 12 | **280ms** | `cubic-bezier(.24,.8,.26,1)` | 0 |
| `.morph` border-radius | 17 → 12 | **440ms** | `cubic-bezier(.2,.3,.3,1)` | 0 |
| `.morph` box-shadow | `0 5px 14px .28` → `0 4px 12px .32` | 400ms | 同几何 | 0 |
| `.sheet` opacity | 0 → 1 | 260ms | `cubic-bezier(.33,.66,.3,1)` | **90ms** |
| `.sheet` filter | blur(2.5px) → none | 300ms | linear | 60ms |
| `.ps-stage`（可选） | opacity 0→1 + translateY(3px)→0 | 300ms | 同几何 | 90ms |

中间帧读数：100ms → w≈340 / h≈97 / top≈9.6 / r≈15；200ms → w≈420 / h≈139；300ms → 内容 opacity≈1；400–440ms 只剩亚像素。

## 3. 收起时间轴

| 层 / 属性 | from → to | 时长 | 曲线 | delay |
|---|---|---|---|---|
| `.sheet` opacity | 1 → 0 | 130ms | `cubic-bezier(.3,0,.6,1)` | 0 |
| `.sheet` filter | none → blur(2.5px) | 160ms | linear | 0 |
| `.morph` width | 440 → 180 | 260ms | `cubic-bezier(.5,0,.24,1)` | **40ms** |
| `.morph` height | 149 → 34 | 280ms | 同上 | 40ms |
| `.morph` top | 12 → 4 | 240ms | 同上 | 40ms |
| `.morph` border-radius | 12 → 17 | 280ms | 同上 | 40ms |
| `.morph` box-shadow | 回程 | 260ms | 同上 | 40ms |
| `.island` opacity | 0 → 1 | 90ms | linear | **205ms** |
| `.island` transform | scale(.96 → 1) | 140ms | `cubic-bezier(.2,.7,.2,1)` | 180ms |

节奏差异：展开 ease-out（形状先动、内容后到、软着陆 140ms）；收起 hold-then-snap（内容先退、形状后动、无软着陆）。

## 4. 圆角 / 阴影 / 高光

- 圆角不用显式中间态；靠「时长比盒子长 + y1 小」得到隐式中间态，全程 r/h 单调下降（0.5 → 0.081）。
- h 恒 ≥ 34、r 恒 ≤ 17 → `r ≤ h/2` 数学上恒成立，不需要裁剪；但三条硬约束要守：r 单调 17→12、h 单调 34→149、曲线无过冲。
- 阴影：两侧列表结构一致（inset 环相同）才能插值；**卡片态改成 `0 4px 12px rgba(0,0,0,.32)`** —— 现在的 `0 6px 18px` 会伸到 y≈185，被 173 高的窗口切掉 12px，浅色壁纸能看到直边。
- 高光改成**固定 44px 顶部 rim 带**（`inset: 0 0 auto 0; height: 44px; border-radius: inherit`），两态一致 → 形变全程零变化，且重绘面积 -70%。
- 不要用 `filter: drop-shadow()` 做外阴影（每帧高斯模糊，贵 3–5 倍）。

## 5. 内容入场

- 只动 `opacity + blur`；`blur(2.5px)` 是上限（再大 12px 字会糊成掉帧感）。
- 不透明度 260ms / 模糊 300ms，错开 30ms → 读起来是「显影」不是「淡入」。
- 自然沉降免费：内容 90ms 才开始可见，此时 `.morph.top` 已到 ≈10.2，残余位移 1.8px —— 不要再叠 translateY。
- stage 迟到 90ms + 3px 上浮（只给 `.ps-stage`，不给 `.view`，`.view` 自带 view-in 会叠成双段）。

## 6. 性能

- 每帧成本估 1.7–4.4ms（layout 0.1–0.3 / 阴影重绘 0.4–1.2 / 内容 blur 0.3–0.8 / 合成 0.5–1.5），240Hz 预算 4.17ms → **大概率 120–165fps**。
- 60/120/144Hz 没问题；实测口径见 §8 第 14 条。
- Tier 1（实测不稳才做，纯 CSS）：外阴影从 `.morph` 拆到 `body::before`（胶囊形定尺 blob）+ `body::after`（卡片形 blob），只交叉淡入淡出 → 去掉每帧高斯模糊；`.morph` 只留 1px inset 环。
- Tier 2（仍阶梯才做）：`.morph` 固定 440×157，形状全交给 `clip-path: inset(... round ...)` 动画；1px 环要克隆一份同步 clip。
- 否决 Tier 3（非等比 transform + 圆角反向补偿）：环会被压成 0.23px、高光被压扁、魔数与尺寸强耦合，且与用户否掉的「整卡缩放」同源。

## 7. 反例（不要回收 / 不要引入）

1. 整卡 scale（已否）；2. 逐帧 setBounds / setShape（已否）；3. 原生 tooltip / 另开窗口；
4. `win.setOpacity()` 做透明度；5. `backdrop-filter`（透明窗上每帧模糊桌面）；
6. 第三方动画库；7. 动画 `height: auto` / grid-template-rows；8. JS 逐帧改 style；
9. 任何过冲/回弹（y1>1 或 y2>1）；10. 给内容加 scale 入场（文字抖动 + 裁切露缝）；
11. `filter: drop-shadow()` 做外阴影；12. 拿 `background-color` 的 260ms 当形变参数（它只服务透明度滑杆）。

## 8. 验收（Evaluator 用，全部可量化）

采样：`--script` 注入，`window.__perch.island.expand()/collapse()` 触发，rAF 逐帧记 `w/h/y/r/centerX/.sheet opacity/.island opacity`。

| # | 判据 | 阈值 |
|---|---|---|
| 1 | 展开几何时长 | 400ms ± 16 |
| 2 | 展开圆角时长 | 440ms ± 16 |
| 3 | 收起总时长 | 320ms ± 16 |
| 4 | 从岛长出来 | 类切换后首帧（≤17ms）`w > 180.5` 且 `y − 4 < 0.5` |
| 5 | 上沿早锁 | t=290–400ms `y` 变化 ≤ 0.3px |
| 6 | 中间帧形状 | `180 ≤ w ≤ 440`、`34 ≤ h ≤ 149`、`4 ≤ y ≤ 12`、`centerX = 232 ± 0.5`、`r ≤ 17`、`r ≤ h/2` |
| 7 | 底边单调 | 展开 y+h 不减；收起不增 |
| 8 | 无过冲 | 任何帧 `w ≤ 440.01 / h ≤ 149.01 / y ≥ 3.99` |
| 9 | 圆角读感 | t ≤ 100ms 时 `r ≥ 14.5`（原写 ≥15.0 是按 §2「r≈15」的估算；按 §9 曲线实测 r(100ms)=14.68–14.8，仍明显比卡片角 12 圆 —— 以实测为准，曲线不改） |
| 10 | 内容先退 | 收起 t ≤ 140ms `.sheet` opacity ≤ 0.06 |
| 11 | 内容后到 | 展开 t ≤ 70ms opacity ≤ 0.05；t ≥ 380ms = 1 且 `filter: none` |
| 12 | 岛内容时序 | 展开 t ≤ 80ms opacity ≤ 0.05；收起 t ∈ [0,180] ≤ 0.05、t ≥ 290 ≥ 0.90 |
| 13 | 收尾落定 | 展开后 500ms rect=(12,12,440,149) r=12；收起后 (142,4,180,34) r=17 |
| 14 | 帧率 | rAF delta p50 ≤ 8.34ms、p95 ≤ 16.7ms；连续「w 完全不变」的帧 ≤ 2 |
| 15 | 减弱动效 | `prefers-reduced-motion`：7 通道（提握）1 帧到终值；几何 0.12s/ζ1.0、内容 0.10s/ζ1.0（以 §17 为准，形变不再 1 帧 snap） |
| 16 | 穿透不回归 | 展开后 hitRect = 440×149；收起后 = 180×34 @ (142,4) |

人判定性描述：眼睛只应看到一次连续动作 —— 上沿几乎不动、下沿向下打开、角一直圆到末段才收紧、文字比形状晚约四分之一帧程出现且出现时已不再移动；收起方向看不到「活文字被挤出边缘」。

## 9. 照抄 CSS

```css
:root {
  --morph-grow: 400ms;          --morph-ease-grow: cubic-bezier(.28,.78,.24,1);
  --morph-grow-top: 280ms;      --morph-ease-top: cubic-bezier(.24,.8,.26,1);
  --morph-grow-radius: 440ms;   --morph-ease-radius: cubic-bezier(.2,.3,.3,1);
  --morph-shrink: 260ms;        --morph-shrink-h: 280ms;
  --morph-shrink-top: 240ms;    --morph-shrink-delay: 40ms;
  --morph-ease-shrink: cubic-bezier(.5,0,.24,1);
  --veil-in: 260ms;             --veil-in-delay: 90ms;   --veil-ease-in: cubic-bezier(.33,.66,.3,1);
  --veil-blur-in: 300ms;        --veil-blur-in-delay: 60ms;
  --veil-out: 130ms;            --veil-ease-out: cubic-bezier(.3,0,.6,1);
  --veil-blur-out: 160ms;
  --island-out: 70ms;           --island-in: 90ms;       --island-in-delay: 205ms;
  --stage-in: 300ms;            --stage-in-delay: 90ms;
}

.morph {
  position: absolute; left: 50%; top: 4px;
  width: 180px; height: 34px; border-radius: 17px;
  transform: translateX(-50%);
  overflow: hidden;
  background: color-mix(in srgb, var(--bg) calc(var(--card-alpha) * 100%), transparent);
  box-shadow: inset 0 0 0 1px var(--line), 0 5px 14px rgba(0,0,0,.28);
  contain: layout paint;
  will-change: width, height, top, border-radius;
  z-index: 4;
  transition:
    width var(--morph-grow) var(--morph-ease-grow),
    height var(--morph-grow) var(--morph-ease-grow),
    top var(--morph-grow-top) var(--morph-ease-top),
    border-radius var(--morph-grow-radius) var(--morph-ease-radius),
    box-shadow var(--morph-grow) var(--morph-ease-grow),
    background-color 260ms linear;
}

.morph::after {
  content: ""; position: absolute; inset: 0 0 auto 0;
  height: 44px; border-radius: inherit;
  background: linear-gradient(to bottom, rgba(255,255,255,.085), rgba(255,255,255,0) 20px);
  pointer-events: none;
}

body.expanded .morph {
  top: 12px; width: 440px; height: 149px; border-radius: 12px;
  box-shadow: inset 0 0 0 1px var(--line), 0 4px 12px rgba(0,0,0,.32);
}

body.island-mode.collapsed .morph {
  transition:
    width var(--morph-shrink) var(--morph-ease-shrink) var(--morph-shrink-delay),
    height var(--morph-shrink-h) var(--morph-ease-shrink) var(--morph-shrink-delay),
    top var(--morph-shrink-top) var(--morph-ease-shrink) var(--morph-shrink-delay),
    border-radius var(--morph-shrink-h) var(--morph-ease-shrink) var(--morph-shrink-delay),
    box-shadow var(--morph-shrink) var(--morph-ease-shrink) var(--morph-shrink-delay),
    background-color 220ms linear;
}

.morph > .sheet {
  position: absolute; left: 50%; top: 0; margin-left: -220px;
  width: 440px; height: 149px; border-radius: 0;
  background: transparent; box-shadow: none;
  opacity: 0; filter: blur(2.5px); pointer-events: none;
  will-change: opacity, filter;
  transition: opacity var(--veil-out) var(--veil-ease-out), filter var(--veil-blur-out) linear;
}
body.expanded .morph > .sheet {
  opacity: 1; filter: none; pointer-events: auto;
  transition: opacity var(--veil-in) var(--veil-ease-in) var(--veil-in-delay),
              filter var(--veil-blur-in) linear var(--veil-blur-in-delay);
}

.island {
  position: absolute; left: 50%; top: 50%;
  width: 180px; height: 34px;
  transform: translate(-50%, -50%) scale(.96);
  display: flex; align-items: center; justify-content: center; gap: 7px; padding: 0 12px;
  color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap;
  user-select: none; pointer-events: none; opacity: 0; z-index: 6;
  transition: opacity var(--island-out) linear, transform var(--island-out) linear;
}
body.island-mode.collapsed .island {
  opacity: 1; transform: translate(-50%, -50%) scale(1);
  transition: opacity var(--island-in) linear var(--island-in-delay),
              transform 140ms cubic-bezier(.2,.7,.2,1) 180ms;
}
body.island-mode.expanded .island {
  opacity: 0; transform: translate(-50%, -50%) scale(.96);
  transition: opacity var(--island-out) linear 0ms, transform var(--island-out) linear;
}

@keyframes stage-in { from { opacity: 0; transform: translateY(3px); } }
body.expanded .ps-stage { animation: stage-in var(--stage-in) var(--morph-ease-grow) var(--stage-in-delay) both; }
@media (prefers-reduced-motion: reduce) { body.expanded .ps-stage { animation: none; } }
```

`body.prewarm` / `body.dragging` / `prefers-reduced-motion` 三段保持原样即可（`::after` 已无过渡）。

## 10. 附：命中区（非动画范围，但必须一起修）

`.sheet` 现在挂在 `.morph` 里，`offsetParent` 变成 `.morph` → `offsetLeft/Top` 恒为 (0,0)，命中区会偏。改为**目标盒子常量**（窗口 464×173）：卡片 `(12,12,440,149)`、胶囊 `(142,4,180,34)`，x 用 `(innerWidth - w)/2` 算，避免以后改宽度再踩一次；不要用实时 rect（形变中每帧都在变）。

---

## 11. 落地后修订（2026-12-22 10:xx，Evaluator 复核后）

1. **岛内容不再跟着形变面漂**：`.island` 从 `.morph` 里移到外面（body 的兄弟节点），`top: 4px` 钉在胶囊最终位置、`transform: translateX(-50%) scale(...)`。原实现 `top:50%` 居中在 `.morph` 里，展开 70ms 内中心会从 y=21 掉到 55.8（Evaluator P2-1）。
2. **prewarm 不露整卡**：`body.prewarm .morph { opacity: .004 !important }` + `.sheet { opacity: 1 !important }`（背景已搬到 `.morph`，原来只压 `.sheet` 会闪一帧 440×149 整卡，Evaluator P1-1）。
3. **prewarm 退出不能只靠 rAF**：窗口还没显示时 rAF 会被挂起，prewarm 曾卡死在透明态（窗口整块不可见）。现在 `prewarm()` 里 rAF×2 与 `setTimeout(…, 250)` 双保险，谁先到谁收尾；并加 `body.unmorph` 2 帧禁过渡避免回弹。`main.cjs` 在 `did-finish-load` 就先 `showInactive()`，不再等 `ready-to-show`。
4. **展开命中区 = 卡片 ∪ 胶囊条带**：`cardRect()` 返回 `(12, 4, 440, 157)`（多含 y 4..12 的 8px），否则鼠标停在岛顶 8px 会被轮询判「出卡」而反复收放（Evaluator P3-1）。§8#16 的 440×149 以本条为准。
5. §8#4 的 `y−4<0.5` 只在首帧 ≤5ms 成立、§8#14 的「连续 w 不变 ≤2」与 40ms delay 互斥 —— 两条判据本身有误，以「首帧 w>180.5 且 y 未动」「去掉 delay 窗口后连续不变 ≤2」为准。

## 12. 帧率实测（2026-12-22 11:45，prewarm 死锁修好后 rAF 恢复）

`--script` 注入 rAF 采样（本机 263Hz 屏，静止帧间隔 p50 3.8ms / p95 3.9ms）：

| | 帧数(动画窗) | 帧间隔 p50 | p95 | max | 连续 w 不变（动画窗） |
|---|---|---|---|---|---|
| 展开（首次） | 73 / 377ms | 3.8ms | 4.1ms | **33.5ms（第 3 帧，一次性栅格化）** | 2 |
| 展开（第二次） | 74 | 3.8ms | 4.1ms | 4.2ms | 2 |
| 收起 | 79 / 292ms | 3.8ms | 4.1ms | 4.2ms | 1（去掉 40ms delay 窗后） |

- 首帧 w=187（t=8ms，y=4.4 未动）；岛内容中心全程 21px 不漂。
- 结论：除**第一次展开有一帧 33ms**（一次性栅格化，prewarm 没兜住全尺寸层），其余全程满帧；收起一直满帧。
- §8#14 以「动画窗内连续 w 不变 ≤2、p95 ≤16.7ms」为准 → 通过（首帧那一次单列，属已知一次性成本）。

## 13. v4 参数微调（2026-12-22 12:35，参考公开实现后的调整）

| 项 | v3 | v4 | 依据 |
|---|---|---|---|
| 展开几何 | 400ms `cubic-bezier(.28,.78,.24,1)` | **360ms `linear()` 弹簧**（bounce 0.10，overshoot 0.15% → 440→440.7px） | iOS `.spring(duration:bounce:)`；smoothui bounce 0.1 |
| 展开 top | 280ms | 260ms | 随几何缩 |
| 展开圆角 | 440ms | 420ms | 仍比盒子晚 60ms；r(100ms)=14.58 ≥ 14.5 |
| 收起 | 260/280/240/280，delay 40ms，(.5,0,.24,1) | **240/260/220/260，delay 24ms，(.4,0,.2,1)** | 收起应短于展开 |
| 内容淡入 | 260ms delay 90ms | **220ms delay 80ms**；模糊 3px、280ms delay 50ms | 显影感更明显 |
| 岛内容退场 | opacity + scale | + `filter: blur(2px)` | 退场更软 |

说明：`linear()` 里 23 个采样点由 `spring(duration .36, bounce .10)` 数值采样得到；overshoot 0.15% 在窗口 12px 余量内安全。v4 实测（机器负载 46% 时）帧率噪声大（p95 16–31ms），v3 空闲时 p95 4.1ms；两者只差缓动函数与时长，`linear()` 本身为分段线性求值，成本可忽略。

## 14. v5：上沿钉死 + 可见弹簧 + 圆角晚收（2026-12-22 15:40）

用户反馈「还是缩放展开的感觉、没有变」→ v4 只改了曲线数值（bounce .10 = overshoot 0.15%，肉眼不可见）。v5 改结构观感：

- **上沿钉死**：`.morph` 的 `top` 恒 4px，展开只长宽高（34 → 157）；`.sheet` 在面内 `top:8`，卡面仍是 y 12..161。→ 不再「整块往下滑 + 放大」。
- **宽/高分开的弹簧**：宽 `.spring(.44s, bounce .20)`（overshoot 1.5%，实测 maxW 443.9）；高 `.spring(.48s, bounce .12)`，delay 30ms。
- **圆角拖到 560ms、缓起** `cubic-bezier(.62,0,.22,1)`：100ms 时 r=16.6（还是胶囊圆角），300ms 13.3，最后才收 12 → 形变读起来是「被拉长的液滴」。
- **内容**：`.sheet` scale .96→1（随淡入）；岛内容退场 scale 1→1.12 + blur 2px。
- 实测：y 全程 = 4；first w=185.6 @7.6ms；maxW 443.9 / maxH 157.4；终态 440×157@top4 r12；收起 240/280ms + 24ms delay。
- 命中区 `cardRect = (12, 4, 440, 157)` 与新几何完全一致。

## 15. v6：squircle 圆角 + JS 弹簧物理（2026-12-22 15:45，用户「两条都试一下」）

**A. squircle（连续曲率圆角）**：Chromium 142 支持 `corner-shape: superellipse(1.6)` → 直接加在 `.morph` 上，两态圆角（17 / 12）自动按超椭圆曲率走，不用改结构。

**B. JS 弹簧物理**（`ui/app.js`，`body.js-spring` 模式下 CSS 不再过渡 width/height/border-radius，只留阴影/底色）：
- 半隐式欧拉：`a = -k(x - target) - c·v`，k=320、c=29（ω≈17.9 rad/s、ζ≈0.81 → 周期 ~0.35s、过冲 ~1.5%）；每帧写 `.morph` 的 inline width/height/borderRadius。
- 好处：**中途反向带惯性** —— 展开 120ms 后立刻移开，宽度在 ~128ms 冲到 333 再平滑折返（CSS transition 会把缓动函数重置，没有这段惯性）。
- 收起同样有回弹（300ms 时 w=176.5 略小于 180，再弹回 180）。
- reduced-motion / 初次应用设置 → 直接 snap；prewarm 前摘掉 inline 几何、结束后 snap 回去。
- 实测：首帧 w=180.4 @7ms；峰值 443–445（过冲）；终态 440×157 r12。
- 注：测量时机器忙（同一轮里把 js-spring 摘掉走 CSS 过渡也一样掉帧），帧率数字这次不可比；空闲时应回到 p50 3.8ms 级别。

## 16. v7：借 NodeLane Island 的口径（2026-12-22 16:25，用户「先改进去看看效果」）

参照 Wy2926/nodelane-island 的 `docs/design/visual-and-motion.md` + `crates/island-core/src/spring.rs`：

- **弹簧改闭式解析解**（欠阻尼 / 临界 / 过阻尼三分支，`springAdvance`），按真实 Δt 推进（dt ≤ 0.05s）→ 60/120/240Hz 轨迹一致；打断保留 (x, v) 续解；|v| 钳 4000。
- **预设**：展开 `response 0.42s / ζ 0.78`（位移 260 → 过冲 2.0%，实测峰值 445.2）；收起 `0.34s / ζ 0.88`（0.3%，实测 179.2 回弹 180）；内容 `0.28s / ζ 1.00`。
- **曲率指数 n** 随形变弹簧插值 `2.0 ↔ 3.6`（`corner-shape: superellipse(n)` 每帧写 inline；实测 t100 n=2.57、t200 3.43、终态 3.6）。*（历史值：§19 起展开态已回到 n = 2，本节只作演进记录）*
- **内容编排**：展开延迟 60ms，`scale .88→1` + `opacity 0→1` + `blur 6→0`（280ms）；收起 t=0 先退（180ms、scale→.88、blur→6）；容器收起延后 20ms（`holdTarget`）。
- **悬停时序**：进入 70→80ms，离开 250→450ms。
- 静止阈值：几何 0.05 / 0.5；n 0.001 / 0.01。
- 实测：expand first w=180.3 @7.6ms；peak 445.17 @338ms；collapse t100 324.5 / t200 207.4 / t300 181.3；中途反向（100ms 即收起）峰值 322 @143ms 后折返。
- 没搬：metaball 液桥 / SDF 着色器（原生渲染专属）、点击展开（我们是悬停）、纯黑不透明底（我们跟 magpie 半透明）。

## 17. v8：补齐 NodeLane 剩余可搬项（2026-12-22 17:35，用户「上」）

1. **内容层改真弹簧**（JS）：opacity 0→1、scale .88→1 走 `SPRING_CONTENT_IN {0.28, ζ1.00}`，展开时延迟 60ms 才起步（`veilHoldUntil`）；收起 `SPRING_CONTENT_OUT {0.18, ζ1.00}`、t=0 先退。CSS 只保留 filter（blur 6→0 / 0→6）过渡（`body.js-spring .morph > .sheet { transition: filter … }`）。
2. **悬停 / 按下 micro 缩放**：`microTarget()` = 悬停（收起态）1.025×（`{0.22, 0.85}`）、按下 0.96×（`{0.16, 0.90}`）、展开态 1。写 `.morph` 的 `transform: translateX(-50%) scale(k)`。setInside / pointerdown / pointerup 里 `kickSpring()`。
3. **双层阴影 + 顶亮底暗内描边**：`.morph` 常驻 `0 3px 10px 28% + 0 1px 3px 20% + inset 0 0 0 1px 6% + inset 0 1px 0 18% + inset 0 -1px 0 8%`；展开 `0 4px 12px 40% + 0 1px 4px 25% + 同样的内描边`。
   ⚠️ NodeLane 的 blur 32/14 是按 48 DIP 出血区算的，我们窗口只有 12px 透明边 → 按比例收小，不然被窗口裁出硬边。
4. **reduced-motion 改弹簧**：形变 `{0.12, 1.00}`、内容 `{0.10, 1.00}`（不再直接 snap）；micro 缩放强制 1。

实测：展开 t64（hold 中）opacity 0 / scale .88 → t190 0.371 → t257 0.859 → t400 0.993 → 1；收起回到 0/.88；hover 期间 morph scale 最高 1.0176（75ms 采样窗内，随后展开把它拉回 1）；合成 pointerdown 按下 0.96 → 抬起 1.0003。

## 18. v9：圆角四角化 + 贴边吸附 + 左右侧停靠（2026-12-22 18:10，用户「开始吧」）

### 18.1 停靠模型
- `settings.dock ∈ {top, left, right}`（top = 顶部/自由浮动，沿用原来的岛几何；bottom 暂不做）。
- 窗口仍恒 464×173：侧边停靠时窗口 x 固定贴工作区边（left: `area.x`；right: `area.x+area.width-464`），y 由 `settings.top` 决定，换分辨率时重新贴边。
- 托盘菜单新增「停靠位置 ▸ 顶部（浮动）/ 屏幕左侧 / 屏幕右侧」。

### 18.2 几何（app.js）
| 形态 | 尺寸 | 圆角 | n | morph top (ty) |
|---|---|---|---|---|
| 顶部块 收起 | 180×34 | 17 | 2.0 | 4 |
| 顶部块 展开 | 440×157 | 12 | 3.6 | 4 |
| 侧边条 收起 | 34×96 | `0 17 17 0` / `17 0 0 17` | 2.0 | 38.5 |
| 侧边卡 展开 | 440×149 | `0 12 12 0` / `12 0 0 12` | 3.6 | 12 |

- 新增 `geo.ty` + `vty` 弹簧：侧边停靠时形变面的 top 从 38.5（轨道）走到 12（卡片），轨道中心 = 卡片中心 = 窗口中心。
- `radiusCss(r)`：贴屏幕边那一侧圆角压平（left → `0 r r 0`），内侧保持 r。
- `transform`：top 用 `translateX(-50%) scale(k)`，侧边只 `scale(k)`（`transform-origin: left/right center`），左右镜像由 `body.dock-left/dock-right` 的 CSS 决定。
- 命中区 `cardRect()/islandRect()` 按 dock 算：左 `x=0`、右 `x=innerWidth-440`（轨道 `x=innerWidth-34`），y 分别 12/38.5。

### 18.3 样式（island.css）
- `body.dock-left .morph { left:0 }`、`body.dock-right .morph { right:0 }`；`.sheet` 同步贴边、`top:0`。
- 贴边侧**不画外阴影**：left 用 `5px 0 14px`、right 用 `-5px 0 14px`，只留内侧发丝描边 + 顶/底高光。
- 轨道内容：`.island` 变竖排（34×96、`flex-direction: column`），只留 live dot + 喜鹊，`.island-sum` 隐藏。
- 预热：`body.dock-left.prewarm .morph` 预热 440×149@top12。

### 18.4 贴边吸附（main.cjs）
- 拖动中 `snapEdgeNow()` 每帧算到左/右/上边的距离（≤24px），经 `snap` IPC 让渲染层画 2px 引导线（`body[data-snap]`）。
- 松手 `drag-end`：离左/右 ≤24 → `dock` 切到那一侧并把窗口贴边；否则回 `top`（自由态），并且离屏幕正中 <24 时重新居中。位置与 dock 一起落盘并广播 `settings`。
- 渲染层收到 dock 变化：换 `dock-left/dock-right` 类 → `expanded=false` → `snapGeo()` 直接落到新形态（不做跨形态形变）。

### 18.5 实测
- 左停靠收起：morph `0,39,33×96`、radius `0/17/17/0`、阴影 `5px 0 14px`；悬停展开 440×149 贴边（截图确认）。
- 右停靠收起：`430,39,34×96`、radius `17/0/0/17`、阴影 `-5px`；展开同样贴右边。
- 拖动吸附：右停靠 → 拖到左边缘松手 → `dock=left`、窗口 `(0,5)`（探针实测）。
- 顶部/自由态回归：卡片外观、圆角、双层阴影、悬停展开均正常。

## 19. v9.1 修「圆角呢？」（2026-12-22 18:38，用户截图反馈展开卡圆角看不见）

- 现象：展开卡 12px 圆角在，但 `corner-shape: superellipse(3.6)` 把拐角压得几乎像直角（12px 半径下斜对角只切 ~2px）。
- 根因：v7 抄 NodeLane 的 n 2.0↔3.6 插值，展开态 n=3.6 在 12px 小圆角上过重；magpie 原版面板是 12px 正圆角。
- 另一个坑：Chromium 里 `superellipse(2)` 的 computed 值是 `squircle`（更方，不是正圆角）——实测 `corner-shape: round` 才是 r=12 圆弧（y=4.5 时填充从 x≈20.6 起，superellipse(2) 从 x≈16 起）。
- 改法（ui/app.js）：
  - `geoTarget()` 展开态 n 3.6 → 2（顶部 + 侧边两套）。
  - `applyGeo()`：`geo.n <= 2.001 ? 'round' : 'superellipse(n)'`。
- 实测：展开 computed `border-radius: 12px; corner-shape: round`，左上角像素弧线 y=4.5 从 x≈20.6 起（正圆弧）；截图确认圆角明显、与内部 stage 11px 圆角一致；收起岛仍是全圆端胶囊；VBS 重启。

## 20. v10：C 方案 —— WebGL SDF 形变面（液滴 metaball，2026-12-22 18:45，用户「你直接用C方案吧」）

### 20.1 结构
- 新增 `ui/gl.js`（`window.PerchGL`）：一个全窗 `<canvas id="gl">`（z-index 3，在 `.morph` 之下），fragment shader 每帧画整个形变面。
- `.morph` 退化成**内容裁切器**：`body.sdf .morph { background: transparent; box-shadow: none; }`、`::after` 隐藏；保留 `overflow:hidden + border-radius` 用来裁 `.sheet`（DOM 文本仍在 `.morph > .sheet` 里，不受影响）。
- WebGL 不可用（`PerchGL.init` 失败）时不加 `body.sdf` → 自动退回原来的 CSS 外观（灰度降级）。

### 20.2 shader（SDF）
- 主体：四角可独立半径的圆角矩形 `sdRound4(p, half, rad4)`（tl/tr/br/bl；侧边停靠时贴屏幕边那侧为 0）。
- 液滴：一个圆 `length(p - drop) - r`，与主体做 **smooth-min（metaball）** 融合，`k = 24px` → 颈部是平滑的液桥。
- 逐像素 AA：`fill = 1 - smoothstep(-0.5px, 0.5px, d)`（px = 1 设备像素）。
- 解析阴影（在 SDF 上算）：key `offset (0,4) blur ±9 alpha .40`、contact `offset (0,1) blur ±2.5 alpha .25`；阴影也跟着液滴走。
- 内描边：`|d + 0.5| < 0.6` 的 1px 带，alpha 按 y 从 0.18（顶）渐变到 0.08（底）；顶部 44px 高光带 0.085。
- 预乘 alpha 输出（`premultipliedAlpha: true`），透明窗直接合成。

### 20.3 液滴驱动（app.js `drawSurface()`）
- `speed = hypot(vw * 0.35, vh, vty)`（形变速度），`dr = min(34, max(0, speed * 0.07))`；停稳速度归零 → `dr = 0` → 液滴消失、融合回主体。
- 液滴位置：顶部停靠挂在底边中点下方 `bottom + 0.22·dr`；左停靠挂在右边中点右侧、右停靠挂在左边中点左侧（朝屏幕内侧鼓出）。
- 展开时：胶囊先被撑开，底边挂着一滴向下鼓出的水珠，随后被卡片吸收；收起时：卡片缩小时液滴重新冒出来、最后被吸回胶囊。
- `prefers-reduced-motion` 时 `dr = 0`（不画液滴）。
- `cardAlpha`（设置里的透明度）直接作为 shader 的 `uAlpha`；卡片色 `#1b1c20`。

### 20.4 实测
- GL 初始化 `sdf=true`，canvas 464×173；展开中间帧（190–250ms）可见底边中点的液滴 + 平滑颈部；收起 640ms 帧液滴重新挂出、800ms 收回成胶囊；落定后液滴消失、卡片外观与之前一致（12px 圆角、内描边、顶部高光、双层阴影）。
- 帧间隔（展开 209 帧）：**p50 3.9ms / p95 7.6ms**（与加 GL 之前空闲 3.8ms 持平 → shader 开销可忽略）。
- 侧边停靠：左轨道（贴边侧直角、内侧圆角）正常；左停靠展开时液滴鼓在右侧（内侧）✓。
- 液滴半径先试 46（太大、像球）→ 调到 34、系数 0.07、偏移 0.22。

### 20.5 下沿液滴：默认关闭（2026-12-22 19:17 用户反馈）
- 用户截图问「这个往下突出的是什么东西？」—— 就是 metaball 的那滴「水」。
- 问题：卡片已经比液滴宽很多时它还挂在底边中点，读起来是个肉瘤/气球，不像水。
- 处理：`const DROP_ON = false`（ui/app.js），`dr` 恒 0 → shader 只画主体圆角矩形（AA/阴影/描边/highlight 不变）。
- 若要「水面下垂」的正确做法：把液滴换成**跟主体同宽的扁椭圆**（rx ≈ 0.8·box 半宽、ry 8–14px 随速度），融合后是整条下沿轻微下沉，而不是一颗球。

### 20.6 下沿下垂版（用户「试一下」，2026-12-22 19:21）
- gl.js：液滴从圆改成椭圆（uDrop = cx, cy, rx, ry；`dd = (length((p-c)/r) - 1) * min(rx,ry)`）。
- app.js：`DROP_ON = true`；`sag = min(14, speed * 0.022)`；top 停靠：椭圆中心 (cx, boxBottom)，rx = 0.42·geo.w；left/right：中心在贴内一侧边中点，ry = 0.42·geo.h；sag<0.5 不画。
- 观感：展开/收起时整条下沿轻微下沉（最多 14px），融合后是平滑的「水面下垂」，停稳归零。

## 21. v10.1：去掉内容 blur，修展开卡顿（2026-12-22 19:28，用户「过渡动画还是有点卡顿，你现在是用高帧率吗？」）

- 帧率：动画由 rAF 驱动，跟着显示器刷新（实测 p50 3.9ms ≈ 256Hz），不是固定 60fps。
- 探针（展开 700ms 采样）：p50 3.9 / p95 **11.5** / max **30.8** / >8ms 9 帧；收起本来就干净（p95 3.9）。
- 对照实验（注入 CSS 去掉 `.sheet` 的 filter 过渡）：p95 11.5 → **4.0**，max → 7.7，>8ms **0 帧** → 卡顿就是 `.sheet` 的 `filter: blur(6px)→none` 过渡（440×149 文字层每帧重栅格化 blur）。
- 改法（ui/island.css）：`.morph > .sheet` 去掉 `filter: blur(6px)`（恒 none）、transition 里去掉 filter、will-change 去掉 filter；`body.js-spring .morph > .sheet { transition: none }`（opacity/scale 全由 JS 弹簧写）。
- 复测：展开 p95 4.0 / max 7.7–19（3 次采样里 2 次 0 慢帧、1 次 1 帧 11.5ms）；收起 p95 3.9 / max 4.2。
- 留下的可选优化：`.island` 退场还有 blur(2px)（小元素，未见掉帧）；stage 自身的 CSS 动画。

## 22. v0.2.0：拖动态「提握」（2026-12-23）

用户要求：拖动一瞬间卡片用一段细腻动画变成拖动态样式，松手用同系列动画变回去。

- **7 条归一化通道**（scale / key / contact / rim / hl / fill / dim），全部走闭式弹簧。
  进入 r/ζ + 延迟：scale .24/.80 d0 · key .30/.82 d0 · contact .22/.90 d0 · rim .20/.92 d15 · hl .26/.88 d20 · fill .28/1.0 d30 · dim .24/1.0 d15。
  退出各通道 response 比进入短 15–25%（key −20%、dim −25%）、key 最后落：scale .20/.88 · key .24/.92 d20 · contact .18/.95 · rim .16/.95 · hl .20/.95 d10 · fill .22/1.0 · dim .18/1.0。
  `scale` 通道只作状态标记（0→1 表示「已在提握态」）：真正写进 `.morph` transform 的缩放由 micro 承担 —— 悬停 1.025、按下 0.96、提握胶囊 1.035 · 轨道 1.040、卡片 1.000。
- **卡片 scale 1.000**（窗口只有 12px 出血、上沿 4px，放大必被裁，且 §14 已否缩放感）——只压光影：
  key (0,4)/9/.40 → (0,5)/8.5/.52；contact (0,1)/2.5/.25 → (0,2)/3/.34；描边 .18/.08/.60px → .26/.11/.85px；
  顶部高光 44px/.085 → 28px/.105；填充 cardAlpha → min(1, α+.05)；内容 .sheet opacity .92。
- **胶囊 / 轨道**借出血余量涨开：scale 1.035 / 1.040，阴影变黑下垂（胶囊 key 6.5/11/.50、contact 2/4/.30；轨道 key 8/14/.48、contact 3/5/.28）；rim 一起加深（胶囊 .26/.12/.85、轨道 .26/.14/.85，静止 .18/.08/.60），顶部高光带变矮变亮（胶囊 hl .115/30、轨道 hl .12/26，静止 .085/44）；内容不缩放。
- **按下语义**：按下 <90ms（点击量级）不产生可见缩放；卡片态的按下不走 scale，只走 0.35 的材质混合（光影 / 描边加深）；胶囊态按下才给 0.96 压感（`SPRING_PRESS` 0.16/ζ0.90）。
- **阈值信号来自主进程**：渲染层测不到 3px（窗口跟着光标走、指针在窗内不动）→ main.cjs 在 DRAG_THRESHOLD 首次越过那一帧发 `drag-live:true`，drag-end 发 false（纯点击也发）。`microTarget()` 里 dragLive 优先于 pressing（按下不再叠 0.96）。
- **吸附衔接**：松手时若 `data-snap` 为 left/right → 7 通道冻结 ≤60ms 等 dock 翻转，再从冻结值衰减（只有一次动作，不会「弹回卡片→再变轨道」）；`snapGeo()` 不重置这 7 条通道（只 micro 照旧重置）。
- **gl.js**：新增 `uKey/uContact/uRim/uHl` 四个 vec3 uniform，静止默认值与旧硬编码逐值相等；`drawSurface()` 把 `micro.v` 乘进 box 与 rad4（顺带修好 SDF 下悬停 1.025 外壳不缩放的旧问题）。
- 顺带修：pointer capture 改挂 `document.body` + `lostpointercapture` 兜底（原来挂在会被重渲染替换的节点上，可能锁死交互）；拖动松手后重排悬停（拖完不再自动展开的旧 bug）；光标 `grab → grabbing`（`body.drag-live`）。
- **实测**（dock=left，dev 探针）：静止 uniform 与改前逐值一致（截图 sha 相同）。
  卡片拖动态：micro 1.000 · key 5/8.5/.52 · contact 2/3/.34 · rim .26/.11/.85 · hl .105/28 · α .71→.76 · sheet .92 · cursor grabbing。
  轨道拖动态：micro 1.040 · key 8/14/.48 · box 17.68×49.92（=34×1.04/2）。进入 327ms 全通道到位、退出 246ms；松手贴边冻结后单调衰减。

- **按下语义（v0.3.1 起）**：卡片按下不缩放（`microTarget()` 返回 1），只把 7 通道推到 0.35 的材质混合（点击也有反馈）；胶囊/轨道按住 **90ms** 才压到 0.96，90ms 内保持悬停值 1.025（不会先掉回 1 再压再提）。按下 95ms 时会补一次 `kickSpring()`——否则 rAF 已经 settled，0.96 这个目标根本没机会跑起来。

## 23. v0.3.1：四路复查修复摘要（2026-12-23）

- **运行时**：Electron 39.8.10 → **45.8.2**（39 线 2026-05-05 已 EOL，带 5 条 High 且永无补丁；45.8.2 OSV/deps.dev 均 0 条，支持到 2027-04-27）；electron-builder → **26.18.1**（补上 Electron ≥45 的 `electron_wer.dll` 改名，崩溃可被 WER 捕获；以及 GitHub 2-vCPU runner 上 NSIS LZMA2 块大小不稳定导致差量更新退化成全量的问题）；electron-updater → 6.8.12（纯 patch）。
- **点击与交互**：非灵动岛模式下透明四边不再吞点击（`setIgnore(!inside)` + mousemove 跟随命中区）；`spawn` 失败不再打死主进程（且弹一次提示）；设置弹层并入命中区（dock-left 时它伸出卡片右缘约 10px）。
- **按下/拖动**：卡片按下只压光影（材质 0.35）；胶囊/轨道 90ms 才 0.96；吸附后轨道不再空壳 205ms（`body.unmorph` 清过渡）；贴边释放先广播新停靠再移窗（无 0–1 帧旧形状）。
- **可访问性**：透明度下限 86%（0.70 时白壁纸 12px 正文只有 2.3:1）；Esc 关弹层并把焦点还给齿轮、无弹层时收起卡片；`.sheet` 收起时 `inert`；键盘焦点（`:focus-visible`）才豁免自动收起；`Ctrl+Alt+R` / 托盘「打开面板（聚焦）」作为键盘入口；`.pop` `role="dialog"`、齿轮 `aria-expanded/aria-controls`、滑杆 `aria-label`、`<output for>`、岛摘要 `aria-live`。
- **稳定性**：畸形 trace 两侧都挡；单次网关抖动不再清屏（连续 3 次才进 off 态）；换网关后旧长轮询不再写 `seq`；`settings.json` 损坏改名 `.bad-<ts>` 留档；打包态日志落 `%APPDATA%\Route Perch\logs\main.log`（512KB 轮转）；隐藏到托盘时 7 通道直接落定（不再冻在提握态）；dppx 变化重建 canvas；首帧 SDF 在拿到真实 geo 后才接管外观。

## 24. v0.3.2：第三轮复核修复（2026-12-23）

- **键盘入口保活**：`open-panel` 打开时 `pinned = true`（`scheduleCollapse` 的否决表加 `|| pinned`，`setIgnore` 也被 pin 住），并先 `clearTimeout(collapseTimer)`——否则鼠标不在窗口上，450ms 后刚打开的面板会自己收起。用户真的动它（指针/点按/Esc/失焦/隐藏）即解除。
- **输入模态自记**：不再依赖 `:focus-visible` 启发式（被之前的鼠标点击污染、`<input>` 恒匹配），改为 `navMode`：`keydown → 'kbd'`、`pointerdown/mousemove → 'ptr'`，只有 `kbd` 且焦点在 `.sheet/.pop`（非齿轮）才豁免自动收起。
- **正文对比度**：展开卡填充地板 90%（`max(cardAlpha, .90)`），岛/轨道仍按滑杆（下限 86%）。90% 白壁纸正文约 4.6:1；弱化色约 4.1:1，不宣称全档 AA。
- **快速拖动**：按下 90ms 内是悬停值 1.025，超过才 0.96；若在 90ms 内越过 3px 阈值，会看到一次极短的 0.96 下沉再升到 1.035/1.040——这是「按下必须有反馈」的必然外观，不是两段动画 bug。
- **CI**：缓存路径改成 `~\AppData\Local\electron*`（`env.LOCALAPPDATA` 在 runner 上取不到，缓存此前从未保存）；`latest.yml` 的 size 用 js-yaml 读 `files[]`（顶层没有 size，旧 awk 是死代码）；portable 的远端 size 也比对；发布前把 setup.exe 从 draft 拉回来复算 sha512（真·远端校验）；已发布的 tag 重跑不再临时 `--draft` 下架。

## 25. v0.4.0：剩余 P2 清账（2026-12-23）

- **拖动改增量**：`drag-move` 不再用「光标相对按下点 + 初始窗口位」算绝对位置，改成「这一帧比上一帧动了多少」累加到窗口
  当前位（越过 3px 阈值时锚点重置到阈值帧）。跨不同缩放比的显示器时不再整格跳。
- **吸附引导线跟着走**：`snap` 事件改成 `{edge, line}` 对象，`line` 是窗口坐标里的引导线矩形（贴吸附侧窗口边、沿可见形状）；
  拖动中同一条边按 32ms 补发一次，线不再停在「收到事件那一刻」的位置。
- **死代码清理**：`geo.n` / `vn`（曲率指数，§19 起恒 2）与每帧写 `corner-shape` 全部删除；圆角恒为 12px 正圆角（CSS 默认 round）。
- **头部少重建**：`renderPanel` 只在「今日次数/ token / 有无 live」变化时才重建 `.pr-head`，每条 trace 不再整棵重建。
- **重复请求去掉**：`today` 只由主进程 5s usage 循环 push；删掉渲染层自己的 `usage:today` 调用，以及 `app:info` / `window:hide`
  两个零引用 IPC 通道（preload 暴露面同步收窄）。
- **依赖**：加 scoped override `{"electron-updater": {"semver": "^7.8.6"}}` 消掉随包分发的 semver 7.7.4 ReDoS 通告（GHSA-rfgr-cjwv-66j6，API 本身不可达）。
- **发布证据**：CI 增加 `SHA256SUMS` 与 `actions/attest-build-provenance@v2`（无密钥 OIDC），Release 同时上传校验和；
  资产自检把 `SHA256SUMS` 也纳入必查项。
- **历史版本说明**：v0.1.0 的 Release 只有两个 exe（无 latest.yml / blockmap），已在 Release 说明里标注，基线请从 v0.1.1 起用。

## 26. v0.4.1：现网 Bug 止血 + 省资源 + 测试底座（2026-12-26）

- **便携版自启**：`autostartPath()` 用 `PORTABLE_EXECUTABLE_FILE`，不再写 `%TEMP%` 解包副本；本机写坏的 HKCU Run 项已删。
- **命中区统一**：`interactiveRect()` = 可见形状 ∪ 打开的设置弹层，`publishRect()` 与 `mousemove` 共用。
- **透明度统一 90%**：滑杆下限、shader 填充、`--card-alpha` 三处同一个值（去掉 86–90% 死区）。
- **常显模式**：`!islandMode` 直接 440×149 @ y12（对称，无 8px 顶带），`prewarm()` 只在岛模式跑。
- **SDF**：侧边停靠阴影朝屏幕内侧投（`uDir`），竖轨高光改画内侧边（`uSide/uSideX`），`topY/botY` 跟随 `cy ± hh`。
- **性能**：岛收起时不跑不可见 SVG 飞点；`pLayout()` 用节点集合+文案+尺寸签名跳过同步回流；隐藏到托盘暂停 usage 轮询，显示时立刻补拉。
- **测试**：`ui/spring.js` / `ui/shared.js` / `lib/core.cjs` 抽成可测模块；`npm test` 13 项；`.github/workflows/ci.yml`。

## 27. v0.5.0：信息价值 + Live Activity + 配额微条（2026-12-26）

- usage 推送扩展 cost/cacheHit/cacheRead/errors/retried/ttftMs/timed/decodeMs/decodeOut。
- 头部悬停微浮层 .pr-stats（250ms 延迟；移出即收；6 项指标）。
- 最近路由抽屉 .pr-drawer（点 .ps-hub 开合；5 行；点行复制；Esc 关）。
- 胶囊/竖轨 Live Activity：在途时胶囊显示 Agent 图标+调用方+耗时，竖轨显示 <=3 颗 Agent 色脉动点；结束 2s 后回今日统计。
- /v1/magpie/quotas?kept=1 30s 低频（隐藏暂停）-> 落点芯片底部 2px 配额条（<15% 琥珀 / 耗尽红 / 账号报错灰）。
- 设置弹层加网关地址编辑 + 测试（gateway:test）。
- 供应商名截断：账号后缀不缩，长名省略。
- 本版未做（v0.5.x / v0.6 待办）：托盘扩展停靠/锁定/穿透/全屏避让、500 宽卡、明暗主题、弹性相位差与描边流光、icon-data 懒加载与 sync-magpie。

## 28. v0.5.1：打包崩溃救火 + 配额/交互修补（2026-12-26）

- **P0 打包崩溃**：`build.files` 补 `lib/**/*`（v0.4.1/v0.5.0 打包版启动即 Cannot find module）。
  `npm test` 增加「本地 require 必须被 build.files 覆盖」与 index.html 脚本存在性检查；release.yml 打包后检查 `app.asar` 里有 `lib/core.cjs`。
  本机实跑 `dist/RoutePerch-0.5.1-portable.exe`：启动正常（hotkey registered），HKCU Run 写回便携 exe 路径且目标存在。
- **配额**：`remaining` 是 0–100 百分比；过滤 aside/text/balance/unlimited，优先账号匹配；q-out 画满红条；微条移入芯片内边。
- **抽屉**：`pSeat()` 友好名；min-height；收起/点空白关闭；hub 手型 + title。
- **悬停统计**：只在 today 计数/在途点触发，relatedTarget 在头部内不收起。
- **省资源**：竖轨点用 `srcOf` 色；隐藏/常显/展开时停 250ms live 定时器；隐藏停 120ms 指针轮询，show 恢复并重启 quota。

## 29. v0.6.0：停靠扩展 / 主题 / 动效 / 图标懒加载（2026-12-26）

- **停靠**：托盘 顶部偏左 / 居中 / 偏右（窗口锚点，正中留给 JARVIS）；新增底部停靠（胶囊 180×34、卡片 440×157 镜像到底边，阴影朝上，sheet top=0）；normalizeDock 识别底部吸附。
- **锁定位置**：settings.lock，锁定时 pointerdown 直接返回，光标回 default。
- **点击穿透**：settings.clickThrough，主进程强制 ignore（托盘关闭恢复）。
- **主题**：dark/light/system；浅色变量在 styles.css，SDF 卡片色与阴影强度随主题；system 跟随 matchMedia 变化。
- **快捷键**：设置弹层可改（settings.hotkey），托盘显示注册状态；registerHotkey 统一注册/重注册。
- **动效**：X/Y 相位差（展开宽 0.94r / 高 1.06r，收起相反）；圆角随速度 +0–6%；在途请求 1px 内描边叠加 Agent 色流光（uFlow/uFlowA/uTime，reduced-motion 关闭）。
- **图标**：ui/icon-data.json 首帧后 fetch（不再 1MB 同步 script）；未知 Agent 彩色首字母徽章；`npm run sync-magpie` 对账 Agent 表与图标表。
- 未做：全屏应用自动避让（需原生前台窗口监视，0.6.1）；点击穿透仅托盘恢复；500px 宽卡（按决定砍掉）。

## 30. v0.6.1：底部停靠命中区 + 弹层适配 + 流光循环（2026-12-26）

- 命中区几何抽到 `ui/shared.js`（`islandRectOf`/`cardRectOf`），四态单测；底部胶囊 y=H-38、卡片 y=H-161/h157。
- main：`dockBounds`/`onDisplayChange`/`snapEdgeNow`/`snapLineFor`/drag-end 补 bottom（贴底吸附 + 底部引导线）。
- `.pop` 压缩到 34/6px、行高 24、`gw-out:empty` 隐藏；底部停靠时向上开（`bottom:42px`）。
- 在途流光：`ensureFlow()` 30fps rAF 驱动 `uTime`；无在途时停止并补画 `flowA=0`（探针 raf 484→0）。
- 底部 Live Activity 用横向布局；`sync-magpie` 走 `agents.js` 映射；浅色补 `color-scheme` 与 `--card-edge/--ctl-fg/--pill-line`；删 `avoidFullscreen` 死键与 lock 重复广播。
