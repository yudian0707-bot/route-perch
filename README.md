# Route Perch · magpie 托盘面板「路由」区块浮窗

把 magpie 托盘面板（tray panel）里 **Routing 页签的这一块** 单独抠出来做成独立浮窗：
顶部一行「● 今天 N 次调用 · X 亿 token　打开路由」＋ 下面的紧凑舞台
**Agent 芯片 → 喜鹊圆核 → 落点账号**。

界面背景、显示效果、动画效果全部取自 magpie v0.1.6963 自己的 CSS / JS（不是重画的近似版）。

深色 · 展开态（鼠标移到岛上）：

![深色预览](preview.png)

浅色 · 展开态（托盘 → 主题：深色 / 浅色 / 跟随系统）：

![浅色预览](preview-light.png)

收起态（默认，屏幕顶部正中的灵动岛；有请求在途时换成调用方图标 + 计时）：

![灵动岛](preview-island.png)

## v0.8.0 能做什么

- **双主题**：深色 / 浅色 / 跟随系统。两套 GL 材质（外缘线、投影、微噪点）分别标定，浅色外卡 `#eff1f6`、舞台纯白 + 双层阴影。
- **灵动岛与原地换标**：收起是一条 180×34 的胶囊；有请求在途时喜鹊让位给调用方图标 + 已用时计时，请求结束再淡回「今天 N 次 · X 万」。喜鹊与调用方图标共用一个 14×14 `.island-mark` 原地叠放交叉淡入，不再因隐藏图标占位留出空洞；并发 ≥2 条显示 `+N` 徽标，收尾 2 秒状态点按重试/失败亮琥珀或红柔光。
- **四边停靠（含完整底部停靠）**：顶部（偏左 / 居中 / 偏右）、底部、左右竖轨；底部停靠支持展开卡片与偏左/偏右位置记忆（重启后保留），松手 ±24px 内居中吸附，拖动时有底边引导线；左右竖轨始终保留喜鹊锚点。
- **展开接管在途**：展开卡片时把当前所有未完成请求并入从圆核出发的飞行动画，不再漏掉已在途的调用。
- **最近路由抽屉（12 条 + 仅异常）**：点头部的喜鹊圆核打开，固定表头 + 可滚最多 12 行；有失败/重试时出现「仅异常」筛选胶囊，行内显示尝试次数 `×N`、耗时（`480ms` / `1.7s`）与失败原因，点行复制该次路由摘要。
- **头部悬停统计 + Sparkline**：今日花费 / 缓存命中 / 缓存读取 / 重试·错误 / 平均首字 / 吐字速度，3×2 中文网格；新增最近 ≤16 次完成延迟的 18px SVG Sparkline（渐变填充 + 中位耗时），弹出时舞台压暗。
- **配额倒计时与用完提醒**：落点芯片底部 2px 配额微条，<15% 琥珀、耗尽红、账号报错灰；tooltip 给出最紧窗口的剩余量、重置倒计时或「用完」提醒（`resetsAt` / `runsOutAt`）与账号报错原因。
- **隐私遮罩**：设置弹层或托盘一键开启，舞台芯片、tooltip 与抽屉里的账号、邮箱和本地路径统一脱敏，头部显示可关闭的「隐私」徽章。
- **快捷键录制器**：点击设置弹层的快捷键输入框后直接按下组合键即可录制（Esc 取消且不改值），即时显示「已生效」/「已被占用或无效」；新热键注册失败时保留旧注册。
- **在途流光**：沿卡片外缘绕行的一颗彗星，`flowAlpha` 用弹簧淡入淡出，`prefers-reduced-motion` 直接到值。
- **图标按需加载**：20 个高频图标内联（32 KB），其余 222 个随包发、用到才取（不再有 1 MB 图标表）。
- **可验收**：`npm test`（43 项）/ `npm run probe:v070`（41 项）/ `npm run visual-audit`（18 状态）/ `npm run doctor` 四件套，见下文「维护」。

## 下载安装

到 [Releases](https://github.com/yudian0707-bot/route-perch/releases) 下载（Windows 10 x64 及以上）：

| 文件 | 说明 |
| --- | --- |
| `RoutePerch-<版本>-setup.exe` | 安装版（NSIS，可选安装目录，建桌面 / 开始菜单快捷方式，带卸载） |
| `RoutePerch-<版本>-portable.exe` | 免安装便携版（单个 exe，双击即用） |

数据来自本机 magpie 网关（默认 `http://127.0.0.1:3425`）的 `/v1/magpie/trace` 与 `/v1/magpie/usage?period=today`——只读，不写。没开 magpie 时浮窗照常显示，只是没有新数据。

> 卡面 440×149（窗口 464×173，四周 12px 透明边留给 1px 描边与阴影）· 岛 180×34，屏幕顶部居中 · 悬停展开 / 移开收起 · 12px 圆角 · 默认 93% 面板底色（可调）· 只读本机 magpie 网关
> 拖动时进入「提握」态：卡片只压光影（不缩放）、胶囊 / 侧轨涨 3.5–4%，松手用同系列弹簧回弹；按下只做轻微光影与胶囊 0.96 压感，指针移动超 3px 才进提握态

## 仓库

- 公开仓库（发版 / 自动更新）：<https://github.com/yudian0707-bot/route-perch>
- 局域网镜像（550D Gitea，private）：`http://192.168.3.231:3000/yudia/route-perch` —— 本机开发留档以它为准，发版仍走 GitHub
- 镜像自动同步：本机计划任务 **RoutePerch Sync 550D** 每 15 分钟执行 `git push gitea main --tags`（日志 `%USERPROFILE%\.config\alma\route-perch-sync\sync.log`，512KB 轮转）
- 550D 的 Gitea Actions 流程在 `.gitea/workflows/checks.yml`（`node --check` + workflow YAML 解析，不装依赖）；**当前 550D 还没有注册 runner**（`/api/v1/repos/yudia/route-perch/actions/runners` 为空），装上 act_runner 后自动生效

## 来源与许可

MIT。界面 / 动画移植自 [magpie](https://github.com/yetone/magpie)（MIT，Copyright (c) 2026 yetone），移植范围与许可全文见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)；变更记录见 [`CHANGELOG.md`](CHANGELOG.md)。

## 已知限制

- exe 未做代码签名：Windows SmartScreen 首次运行会提示「未知发布者」，点「更多信息 → 仍要运行」即可。
- 便携版（portable）不支持自动更新；安装版（NSIS）启动后会静默检查 GitHub Releases 上的新版本。
- 依赖本机 magpie 网关（默认 `http://127.0.0.1:3425`）；没开 magpie 时浮窗照常显示，只是没有新数据。
- 没有代码签名证书，但每个 Release 都带 `SHA256SUMS` 与 **Sigstore 构建溯源**：`gh attestation verify RoutePerch-<版本>-setup.exe --repo yudian0707-bot/route-perch` 可证明包出自本仓库的 CI。
- 安装包 / 更新包（`RoutePerch-*.exe`、`latest.yml`）都没有签名，`package.json` 里也没有 `publisherName`：electron-updater 6.x 在缺 `publisherName` 时会**跳过签名校验**，更新包完整性只剩 `latest.yml` 里的 sha512 与 HTTPS 兜底 —— 建议只从本仓库 Releases 页面下载。
- 便携版与安装版共用同一份数据目录 `%APPDATA%\Route Perch`（`settings.json`）和同一个单实例锁：两个一起启动时后起的那个会被单实例逻辑挡掉，别同时运行。
- 透明度下限 **86%**（托盘档位 86 / 90 / 93 / 97 / 100%）；**展开卡**的填充另有 **90%** 地板（12px 正文可读性），岛/轨道可到 86%。不承诺 WCAG AA 全档达标：90% 白壁纸正文约 4.6:1，弱化色约 4.1:1。
- v0.2.0 → v0.3.0 换了 Electron 大版本（39 → 45），差量更新接近整包下载（约 120MB）。
- 最低支持 **Windows 10 x64**；打包态日志在 `%APPDATA%\Route Perch\logs\main.log`（512 KB 轮转）。
- 键盘：`Ctrl+Alt+R` 或托盘「打开面板（聚焦）」显示并展开；`Esc` 关设置弹层 / 收起卡片。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 窗口 | Electron 45（无边框 / 透明 / 置顶 / 跳过任务栏 / 托盘常驻 / 不可缩放）；圆角 / 描边 / 阴影由 WebGL SDF fragment shader 逐像素绘制（WebGL 不可用时退回 CSS 外观） |
| 渲染 | 零构建原生 HTML / CSS / JS + SVG；CSS 与 JS 直接移植自 magpie 源码 |
| 数据 | 只读 magpie 网关：`GET /v1/magpie/trace?after=<seq>&wait=1`（长轮询）、`GET /v1/magpie/usage?period=today` |
| 图标 | magpie v0.1.6963 `internal/gui/assets/icons/`（242 个）。高频 20 个由 `tools/build-icons.cjs` 烘焙成 `ui/icon-core.json`（32 KB，随渲染层一起加载），其余 222 个留在 `assets/icons/` 随包发、按需经 `perch.getIcon(name)` 取（`lib/icons.cjs` 统一两侧的编码规则） |
| 字体 | 照 magpie：Windows 给 `<html>` 加 `win` 类 → `Segoe UI Variable Text / Segoe UI / Microsoft YaHei UI / Microsoft YaHei` |
| Agent 表 | 从 `internal/agent/*.go` 提取的 id→名称/图标映射（`ui/agents.js`） |

## 运行

**双击启动**：安装版用桌面 / 开始菜单的 **Route Perch** 快捷方式（或便携版 exe）。源码运行可双击根目录的 `Route Perch.vbs`（静默拉起 `node_modules` 里的 Electron）。

命令行：

```bash
cd D:\本地项目\route-perch
npm install     # 首次
npm start
```

- 启动后是一只**灵动岛**：180×34 全胶囊、屏幕顶部正中（岛顶距屏顶 6px），显示「● 今天 N 次 · X 万」。
- **鼠标移到岛上 → 80ms 后展开**成 440×149 的 Routing 界面（闭式解析弹簧：展开 0.42s/ζ0.78（约 2% 过冲）、收起 0.34s/ζ0.88；宽高/top/圆角共用同一个弹簧，上沿钉死不往下掉）；**移开 450ms 宽限后收回**（回到岛/卡即取消；拖动、弹层打开、按住鼠标时不收）。
- 拖动：收起时拖岛、展开时拖卡（按钮/设置弹层除外）。松手时离屏幕正中 24px 内自动吸附居中；位置记在 `%APPDATA%\Route Perch\settings.json`（两态共用）。
- 头部齿轮：打开 200px 设置弹层 —— 「灵动岛」开关 + 透明度滑杆（86%–100%）。
- 右键面板或托盘：显示/隐藏、总在最前、**启用灵动岛**、**透明度（86/90/93/97/100%）**、停靠位置、开机自启、打开面板（聚焦）、回到屏幕正上方、检查更新、退出。
- 关掉「灵动岛」后不再收起，直接常显 440×149 卡面（也不再有 hover 逻辑）。
- 「打开路由」：等价于 magpie 面板里的同名按钮 —— 执行 `magpie gui routing`，把 magpie 主窗口切到 Routing 页；找不到 magpie 命令行时弹框提示路径。
- 开发参数：`--dev`（日志）、`--shot=<png>` + `--shot-delay=<ms>` + `--shot-exit`（截图验证）、`--script=<js>`（在页面里执行脚本）。
- 开发脚本（v0.8.0）：`npm test`、`npm run probe:v070`、`npm run visual-audit`、`npm run doctor`，见下面「维护」。

## 维护

| 命令 | 做什么 | 判据 |
| --- | --- | --- |
| `npm test` | `node --check` 全部源码 + 纯函数单测（弹簧、命中区、自启路径、settings 广播、图标白名单/编码/预算）+ 打包覆盖检查 + `.island-mark` 叠放守卫 | 43 项全过；`build.files` 必须覆盖 `assets/icons/` 与 `ui/icon-core.json` |
| `npm run probe:v070` | 在跑的渲染层里跑验收探针：P0 主题广播、弹层定位、底部圆角、抽屉结构、悬停统计、胶囊交叉淡入与 `.island-mark` 14×14 几何、flowAlpha 弹簧、**核心图标内联 + 懒加载图标** | 41 项；打印逐项 JSON，`fail` 为空 |
| `npm run visual-audit` | 拍 18 个状态（深色 11 + 浅色 7，2× DPR 928×346），拼深/浅两张评审图 | 输出到 `tools/_audit_out/`（`shots/` 下单张 + `visual-audit.png` / `visual-audit-light.png`）；跑前备份、跑完还原 dev 设置 |
| `npm run doctor` | 六项体检：magpie 网关连通与版本、HKCU Run 指向的 exe 是否存在、计划任务「RoutePerch Sync 550D」上次结果、本地/origin/gitea 三端 HEAD、在跑进程数与内存、main.log 最近 24h 错误数 | 任何一项 FAIL 退出码 1（没在跑算 WARN、24h 错误 >5 才算 FAIL） |
| `npm run icons` | 从 `assets/icons/` 重建 `ui/icon-core.json` | `-- --check` 只校验是否过期 |
| `npm run sync-magpie` | 本机 magpie 的 Agent 表 vs 图标表对账，列出缺图标（会退回首字母徽章）的 Agent | 只报告，不改仓库文件 |

三个脚本都是只读的（doctor 连网关的 `/v1/magpie/usage`、visual-audit 只在 dev 用户目录里写临时设置），可以挂到计划任务或 CI。

## 关键实现

**1. 逐项照搬 magpie v0.1.6963 的面板代码**

对照源码：`internal/gui/assets/plugins/routing/client.js`（`pStage` / `pDraw` / `pLayout` / `pPut` / `pFly` / `pTick` / `pPlay` / `pSeat` / `pPlace` / `hueOf` / `hues` / `renderPanel`）、
`routing.css`（`.panel-routing` / `.pr-head` / `.pr-today` / `.pr-stage` / `.ps-*` / `.rt-livedot` / 关键帧 `ps-ring` `ps-wait` `rtlive`）、
`app.css`（`body.panel` 深色变量、`.view` 内边距、`.text` 按钮、`.ic` 图标、`--x-mark`、`--ring-room` 等）。本窗口只放这一块、没有可滚内容，滚动条已隐藏（`overflow: hidden` + `::-webkit-scrollbar { width:0 }`），右侧那条竖杠不再出现；`--bar` 测出来是 0，`.view` 右内边距自动回到 12px，舞台宽度仍是 412px。

**2. 舞台（`.pr-stage`）**

- 网格：`minmax(0, max-content) 40px minmax(calc(50% - 58px), 1fr)`，列距 38px，高 104px，内边距 `0 10px`，圆角 11px，底 `var(--card)`，`inset 0 0 0 1px` 描边。
- 左侧 Agent 芯片（最多 3）：官方图标 13px + 名称；右侧落点（最多 3）：状态点 + 供应商名（+ 账号名小字）。
- 连线：`M x1 y1 C mx y1 mx y2 x2 y2`，空闲 `var(--line)`，在途才染上 Agent 色（`color-mix(… 55%, transparent)`）并亮起。
- 圆核：40px 圆形 + 官方喜鹊路径（`ui/bird.js`，`#bird` `<use>`），有请求在飞时 `ps-ring` 呼吸光环。

**3. 动画（与 magpie 完全一致的时间轴）**

- 新请求出现 → 生成 `r=3.5` 的 `ps-dot`（Agent 色），沿 Agent 线飞到圆核（420ms）→ 沿落点线飞到账号（460ms）→ 在账号处 `wait` 闪烁等结果。
- 成功：变绿 `ok`，原路飞回圆核（420ms）再回 Agent（420ms）。
- 失败：变红 `bad`，停 260ms，倒飞回圆核（360ms）；还有下一次尝试就换落点继续，没有就红点飞回 Agent。
- 缓动为 `easeInOutQuad`；`prefers-reduced-motion` 或面板隐藏时立即完成；最多同时 4 个在飞。
- 顶部绿点 `rt-livedot` 在有请求未完成时带 `rtlive` 脉冲；等待中的落点圆点也带同一脉冲。

**4. 头部（`.pr-head`）**

- `今天 <b>N</b> 次调用 · <b>X 亿</b> token`：`tokens = input + output`，`fmtN` 按中文单位（≥1e8 → 亿，≥1e4 → 万）。
- 「打开路由」按钮：`.text` 样式，悬停变亮，点击执行 `magpie gui routing`。
- 数据：`usage?period=today` 5s 轮询 + 每次有请求完成时再取。

**5. 数据层（`main.cjs`）**

- trace 用**长轮询**：首帧 `GET /v1/magpie/trace`，之后 `GET /v1/magpie/trace?after=<seq>&wait=1`；网关有新变化才回（只带变化的 routes + 全量 ids），渲染层按 magpie 的 `poll()` 逻辑合并：`seq` 回退则清空、`r.seq > was` 的新 id 进 `fresh`、`ids` 里没有的未完成路由删除、最多保留 60 条、对 `fresh` 最后 4 个调 `pPlay`。
- 网关断开时头部下方显示 `pr-none` 提示「网关没有运行，因此没有任何路由。」；恢复后自动继续。

**6. 窗口层**

- 卡面 440×149（= magpie 面板宽 440；高 = `.view` 上下内边距 3+4 + `.panel-routing` 2+22+8+104+6），窗口 464×173，四周 12px 透明边留给阴影与 1px 内描边 —— 两者都在 shader 里解析：双层阴影 key `(0,4) / blur 9 / α .40` + contact `(0,1) / blur 2.5 / α .25`，内描边是 `|d + 0.5| < 0.6` 的 1px 带（alpha 从顶 .18 渐变到底 .08）；对应 magpie 面板窗口在 Windows 上的 DWM 边框与投影。
- `transparent + frame:false`；形状（卡片 12px / 胶囊 17px 的圆角矩形）由 `ui/gl.js` 的 WebGL SDF 逐像素绘制，不用 `win.setShape` 的逐行矩形裁形（会有锯齿）；WebGL 不可用时自动退回 CSS 外观（`.morph` 自带 `border-radius` + `box-shadow`）。
- 卡面底色由 shader 的 `uAlpha`（`cardAlpha`）绘制：`body.sdf` 下 `.sheet` 元素本身透明（无 background / 无模糊），只做裁切；WebGL 不可用时退回 `.sheet` 的 `color-mix(in srgb, #1b1c20 93%, transparent)`。
- `.view` 带 magpie 的入场动画 `view-in .24s cubic-bezier(.2,.8,.2,1)`（reduce 动效时改为 `fade-in`）。
- 隐藏到托盘时给 `<html>` 加 `magpie-out-of-sight`：暂停所有动画（`.view` 除外），30s 后加 `magpie-asleep`（`content-visibility: hidden`）——同 magpie 的 out-of-sight 处理。
- 拖动用指针捕获（`setPointerCapture`），指针甩出窗口也不会丢 `pointerup`。
- 单实例；关闭 = 隐藏到托盘；显示器变化时收回工作区。

### 液态形变（WebGL SDF）

形变面由 `ui/gl.js` 的 WebGL fragment shader 绘制（圆角矩形 + 液滴的 smooth-min 融合）：
展开时胶囊被撑开成卡片、收起时缩回胶囊（当前的 metaball 液滴默认关闭：`DROP_ON=false`，只画主体圆角矩形）。
逐像素 AA、双层解析阴影、内描边、顶部高光都在 shader 里算。WebGL 不可用时自动退回 CSS 外观。

### 停靠与贴边吸附

- 把浮窗拖到屏幕左/右边缘（≤24px）松手，会自动贴边并切成**侧边竖轨道**（34×96，贴边侧直角、内侧圆角）。
- 鼠标悬停轨道展开成 440×149 卡片，从屏幕内侧滑出；移开 450ms 收回。
- 右侧与左侧完全镜像；贴边一侧不画外阴影，只朝屏幕内侧投。
- 也可以在托盘菜单「停靠位置」里直接切：顶部（浮动）/ 屏幕左侧 / 屏幕右侧。
- 拖动时靠近边缘会出现一条 2px 引导线，松手才真正吸附。

## 灵动岛（收起 / 悬停展开 / 透明度）

规格来自 Designer（`~/.config/alma/scratch/route-perch-island-spec.md`），落地只新增 `ui/island.css` + `.island` 容器 + 头部齿轮，routing 原 DOM / 类名 / CSS 没动。

**动画：窗口恒定，动的是窗口里的形变面 `.morph`。** 否决了「主进程逐帧 `setBounds`」那条路（每帧 WM_SIZE + 重排，透明窗真机只有 30~40fps 且边缘闪）。

- 形变面（背景 / 描边 / 阴影 / 圆角）由 **WebGL SDF** 绘制：`ui/gl.js` 的 fragment shader 每帧按 `geo {w,h,r}` 重画圆角矩形（逐像素 AA + 解析双层阴影 + 内描边 + 顶部高光），宽、高、top、圆角连续过渡。`.morph` 退化成裁切器：`body.sdf` 下它是透明背景（无 `background` / 无 `box-shadow` / 无 `::after` 高光），只靠 `overflow: hidden` 加 JS 每帧写的 `border-radius` 把固定的 440×149 `.sheet` 裁成「正在撑开的开口」—— 内容是被露出来的，不是被缩放糊出来的。
- 展开：上沿钉死 `top:4`，只长宽高（34→157）——从岛向下长；`geo {w,h,r,ty}` 走 JS 闭式弹簧（展开 0.42s/ζ0.78、收起 0.34s/ζ0.88，`dt` 钳 0.05s、静止阈值 0.05px/0.5px·s⁻¹）；内容 `.sheet` 延迟 60ms 后 opacity 0→1 + scale .88→1（0.28s/ζ1.00 弹簧）；岛内容 70ms 淡出。
- 收起：几何由同一条闭式弹簧反着跑（0.34s/ζ0.88，`dt` 同样钳 0.05s）；内容 `.sheet` 在 t=0 先退（opacity 1→0 + scale 1→.88，0.18s/ζ1.00 弹簧）；岛内容 205ms 后回位。
- 每帧写 `.morph` 的 width/height/top/borderRadius（464×173 的小盒，实测展开帧间隔 p50 3.9ms / p95 4.0ms）；`.sheet` 固定 440×149 只被裁切。`prefers-reduced-motion` 下弹簧换成 0.12s 临界阻尼、不画液滴、micro 缩放禁用。
- 启动预热（`body.prewarm` 把卡面按原尺寸 0.4% 不透明度烙两帧 + 250ms 超时兜底）：第一次展开有一帧 ~33ms 的栅格化，之后满帧。
- 实测（263Hz 屏，v3 参数）：展开 73 帧 / 377ms，p50 3.8ms / p95 4.1ms；收起 79 帧 / 292ms。参数调 v4（弹簧 / 缩短）只改 CSS 变量。

**命中区与鼠标穿透**：窗口常态 `setIgnoreMouseEvents(true, { forward: true })`，透明区域点击直接穿到桌面；鼠标进岛/卡矩形才关穿透。命中区用**目标盒子常量**（`CARD_W/CARD_H/ISLE_W/ISLE_H/RAIL_*`，按 dock 算），不用 `getBoundingClientRect()` —— 后者在展开动画中途还是缩小后的形状，会把实时命中区算错。主进程每 120ms 用 `getCursorScreenPoint()` 比对一次命中区兜底（漏掉 enter/leave 也能纠正，指针停在原地不动的岛上也照样会展开）。

**透明度**：`settings.alpha`（默认 0.93，滑杆下限 0.86）→ 同时驱动 shader 的 `uAlpha` 与 CSS 变量 `--card-alpha`；滑杆拖动即时重画形变面，160ms 防抖后才落盘。展开卡的填充在 shader 里另有 90% 地板（`max(alpha, .90)`），保证 12px 正文可读；岛/轨道这类小面按滑杆值走。**不用 `win.setOpacity()`**（那会把整窗连文字一起变淡）。设置入口：托盘菜单 5 档 + 头部齿轮弹层滑杆。

**设置项**：`island: true` 默认开；关掉后 `body` 不再挂 `.collapsed`，卡面常显、不装 hover 逻辑、整窗可点。`alpha: 0.93`。两项都写在 `%APPDATA%\Route Perch\settings.json`。

## 与 magpie 原面板的差异

| | magpie 托盘面板 Routing 页签 | Route Perch |
| --- | --- | --- |
| 形态 | 托盘弹出的面板窗口（Wails/WebView2）里的一页 | 独立 Electron 浮窗，常驻屏幕正上方 |
| 内容 | 头部 + 舞台 + 请求列表 + 分组选择器 | 只有头部 + 舞台（这一块） |
| 位置 | 跟随托盘弹出 | 屏幕正上方居中，可拖动，记住位置 |
| 托盘 | 主程序托盘 | 自己的托盘：显示/隐藏、置顶、开机自启、复位、退出 |
| 数据来源 | 应用内 `api("gateway/trace…")`（经 GUI 进程代理） | 直连本机网关 `127.0.0.1:3425/v1/magpie/*` |
| 窗口尺寸 | 宽 440，高随内容自适应 | 卡面固定 440×149（窗口 464×173，含 12px 透明边） |
| 形态 | 托盘弹出即整页 | 默认收成顶部灵动岛，悬停才展开；可关掉灵动岛常显 |
| 其它 | 主题跟随设置、缩放跟随字号 | 固定深色、100% 缩放；`--bar` 由页面自测（同 magpie layout.js） |

## 目录

```
route-perch/
├─ main.cjs            窗口、圆角裁形、托盘、长轮询 trace / usage、拖拽、IPC
├─ preload.cjs         contextBridge API（perch.onTrace / usageToday / openRouting / drag…）
├─ Route Perch.vbs     源码运行的静默启动器（安装版用 exe 快捷方式）
├─ package.json
├─ ui/
│  ├─ index.html       body.panel > .view > #panelRouting + #bird 定义
│  ├─ styles.css       magpie v0.1.6963 的 app.css + routing.css 摘录（深色面板）
│  ├─ island.css       灵动岛：收起/展开的 transform 两态、岛、齿轮、设置弹层
│  ├─ app.js           pStage/pDraw/pLayout/pFly/pTick/pPlay 移植 + renderPanel + 轮询合并
│  ├─ agents.js        agent id → 名称/图标（由 internal/agent/*.go 提取）
│  ├─ bird.js          官方喜鹊路径（44×44）
│  └─ icon-core.json   20 个高频图标（tools/build-icons.cjs 生成，32 KB）
├─ lib/
│  ├─ core.cjs         主进程纯函数（自启路径、trace 校验、settings 广播判定）
│  └─ icons.cjs        图标编码/白名单/缓存（构建与运行时共用同一套规则）
├─ assets/
│  ├─ icon.png / tray.png / route-perch.ico
│  └─ icons/           magpie v0.1.6963 官方图标源文件（242 个，随包发，按需读）
├─ tools/
│  ├─ build-icons.cjs  重建 ui/icon-core.json（--check 只校验）
│  ├─ probe-v070.cjs   渲染层验收探针（npm run probe:v070）
│  ├─ visual-audit.cjs 12 态截图 + 深/浅评审拼图（npm run visual-audit）
│  ├─ doctor.cjs       六项体检（npm run doctor）
│  └─ sync-magpie.cjs  Agent 表 vs 图标对账
├─ preview.png          深色展开态
├─ preview-light.png    浅色展开态
└─ preview-island.png   收起态（灵动岛 Live 胶囊）
```

## 说明与边界

- 只读网关，不写 magpie。
- 灵动岛收起时整窗「忽略鼠标」，所以岛周围的透明区域不会挡住桌面点击；只有鼠标进到岛/卡的矩形里才接管。
- 账号名按 trace 原样显示（magpie 本身已脱敏，如「用户6815602122」）。
- 若网关未开（magpie 没在跑），窗口仍显示并给出提示。
- 截图与数据均来自本机真实 trace。
