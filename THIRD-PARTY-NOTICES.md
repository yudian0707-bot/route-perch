# Third-party notices

Route Perch is MIT-licensed (see `LICENSE`). It ports UI and logic from **magpie**
(https://github.com/yetone/magpie), which is distributed under the MIT License.
The following parts are derived from magpie (v0.1.6963):

- `ui/styles.css`, `ui/island.css` — adapted from `internal/gui/assets/app.css` and
  `internal/gui/assets/plugins/routing/routing.css`
- `ui/app.js` — the routing stage (stage layout, chip → hub → target animation timeline)
  ported from `internal/gui/assets/plugins/routing/client.js`
- `assets/icons/` (242 provider/agent icons from `internal/gui/assets/icons/`) and the
  20-mark inline subset `ui/icon-core.json` baked from it by `tools/build-icons.cjs`
  (the marks remain the property of their respective vendors)
- `ui/bird.js` — the magpie bird mark (`#bird`, viewBox 0 0 44 44)
- `ui/agents.js` — agent id → display name / icon map extracted from `internal/agent/*.go`

## magpie — MIT License

```
MIT License

Copyright (c) 2026 yetone

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## npm 运行时依赖（随 app.asar 分发）

`package.json` 的 `dependencies` 只有 `electron-updater`（MIT，Copyright (c) electron-userland）。
它在运行时还会带上这些传递依赖；版本取自本仓库 `package-lock.json`（`npm ci` 的解析结果），
许可一列按各包 `package.json` / `LICENSE` 记录，**以各包 LICENSE 全文为准**：

| 包 | 版本 | 许可 |
| --- | --- | --- |
| electron-updater | 6.8.12 | MIT |
| builder-util-runtime | 9.7.1 | MIT |
| js-yaml | 4.3.3 | MIT |
| argparse（js-yaml 的依赖） | 2.0.1 | Python-2.0 |
| sax（builder-util-runtime 的依赖） | 1.8.1 | BlueOak-1.0.0 |
| debug（builder-util-runtime 的依赖） | 4.4.3 | MIT |
| ms（debug 的依赖） | 2.1.3 | MIT |
| semver | 7.7.4 | ISC |
| fs-extra | 10.1.0 | MIT |
| jsonfile（fs-extra 的依赖） | 6.2.1 | MIT |
| universalify（fs-extra 的依赖） | 2.0.1 | MIT |
| graceful-fs（fs-extra 的依赖） | 4.2.12 | BlueOak-1.0.0 |
| lodash.isequal | 4.5.0 | MIT |
| lodash.escaperegexp | 4.1.2 | MIT |
| lazy-val | 1.0.5 | MIT |
| tiny-typed-emitter | 2.1.0 | MIT |

- 各包的许可全文随包分发：electron-builder 默认把 production `node_modules` 打进 `app.asar`，
  对应 `node_modules/<包>/LICENSE`（或 `LICENSE.md` / `package.json` 的 `license` 字段）。
- **构建期依赖不进产物**：`electron`、`electron-builder` 及其依赖树只在开发 / 打包时使用。
  其中 `tar`（7.5.24）与 `minimatch`（10.2.6）使用 BlueOak-1.0.0，`semver` 6.3.2、
  `fs-extra` 8.1.0、`jsonfile` 4.0.0、`universalify` 0.1.2 是 electron-builder 一侧的旧主版本
  （运行时用的是上面表里的 7.7.4 / 10.1.0 / 6.2.1 / 2.0.1），都不随安装包分发。
