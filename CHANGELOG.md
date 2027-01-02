# Changelog

## [0.9.0] - 2027-01-03

Flagship UI & motion redesign — **Optical Instrument（光学精密路由仪）**: three-tier optical material hierarchy across Dark (Obsidian Optics) and Light (Porcelain Optics), fiber-optic comet-tail routing beams, dynamic breathing Live Activity pill with 3-bar signal visualizer, cursor-reactive WebGL specular optics, and frosted Control Center overlays.

### Added
- **WebGL Liquid-Optics Chassis (`ui/gl.js`)**:
  - Vertical dual-tone machined material gradient (`uColorTop` → `uColorBot`) with calibrated filmic micro-grain for Obsidian Dark (`#1c1f29 → #12141b`) and Porcelain Light (`#fafbff → #ebeef6`).
  - Ambient active-Agent optical aura (`uAuraA`) softly illuminating the chassis center during in-flight requests (spring-damped, 0% at rest).
  - Cursor-reactive anisotropic specular sheen (`uPtr`) following the pointer via a critically damped spring that settles cleanly to 0% idle CPU.
  - Dual-component perimeter comet rim flow (crisp focal core + silky wide atmospheric trail) + machined inner bevel groove (dark) / top glass catchlight (light).
  - Harmonious Apple continuous corner radius `15px` on expanded cards paired with `11px` concentric optical stage corners.
- **Fiber-Optic Routing Stage & Machined Lens Hub (`ui/styles.css`, `ui/app.js`)**:
  - Recessed optical routing chamber (`.pr-stage`) with subtle 12px micro-dot optical grid and carved inner lighting — eliminating flat box-in-box styling in both themes.
  - Machined concentric optical lens medallion (`.ps-hub`, `42×42`) with double bezel and a rotating Agent-tinted conic light arc (`.ps-hub.busy::after`) while routing.
  - Dual-layer SVG optical cables (`.ps-wire-glow` ambient aura underneath crisp `.ps-wire` filament) + **5-element comet-tail light packets** (white-core luminous head + 4 progressively faded trailing beads along the cubic Bézier curve) + auto-cleaning **arrival ripple rings** (`.ps-ripple`) and circuit-lit `.ps-node.live` chips with completion pulse flashes.
- **Dynamic Breathing Live Pill + 3-Bar Signal Visualizer (`ui/island.css`, `ui/shared.js`, `ui/app.js`)**:
  - Top/bottom collapsed island dynamically springs between `180×34` (serene idle) and `222×34` (Live Activity) with synchronized hit-rect updates (`islandRectOf(dock, W, H, pillW)`).
  - Built-in 3-bar GPU-accelerated live signal equalizer (`.il-eq`, `transform: scaleY`) tinted in the active Agent's hue; side vertical rail gains staggered luminous signal beads.
- **Directional Choreography & Tactile Craft**:
  - Staggered directional wave reveal on hover-expand (Left Agents `0ms` → Center Lens `28ms` → Right Providers `56ms`, GPU `transform`/`opacity` only); **keyboard-triggered open (`body.kbd-open`) skips all entrance animations** for instant response.
  - Control Center frosted-glass overlays (`.pop`, `.pr-stats`, `.pr-drawer`) with `backdrop-filter: blur(18px) saturate(165%)` and full `prefers-reduced-transparency` / `prefers-contrast` / `prefers-reduced-motion` fallbacks.
  - Upgraded `.pr-stats` Sparkline with dashed horizontal median reference line (`.med-line`) and glowing terminal latency dot (`.end-dot`); header gear rotates smoothly `45°` when `.pop` is open; `打开路由 ↗` styled as a refined frosted micro-pill; subtle call-count `.num-tick` highlight on increment; tactile pressable iOS-style switch thumb.
- **Tests & Visual Audit**: `npm test` expanded to 46 checks; `npm run probe:v070` hardened to 42 deterministic checks (`fail: []`); `npm run visual-audit` upgraded to 20 states across dark/light themes including mid-flight comet flow, 180px idle pill, and 222px Live equalizer pills.

### Fixed
- Silenced unhandled Promise rejection when `navigator.clipboard.writeText()` is triggered while the floating window is unfocused.
- Improved failed-row error-line breathing room inside `.pr-drawer` (`gap: 2px`, refined error typography spacing).

## [0.8.0] - 2026-12-29

Three P0/P1 fix passes, five upgrades, and Gate 1 verification.

### Fixed
- **Bottom dock geometry**: `applyGeo` drops `translateX(-50%)` for bottom dock; `gripForm()` treated bottom capsule as the vertical rail; bottom `morph { bottom: 4px }` fought JS `top: geo.ty` (fallback now only under `:not(.js-spring)`); `dockBounds`/drag-end/display-change keep the saved `left` and only snap to centre within ±24 px, so bottom-left / bottom-right docks survive a restart; bottom snap guide line added (`data-snap="bottom"`); drag-freeze guard covers bottom and cross-dock switches.
- **Click-through recovery**: hotkey / tray「打开面板」now clears `clickThrough` automatically.
- **Long-poll sockets**: trace / usage / quota loops each own an `AbortController` per generation; gateway switch and `before-quit` abort the old requests instead of leaving a 40 s socket behind.
- **Stage during spring/scale**: `pLayout()` restores coordinates to the unscaled stage space (via `offsetWidth` + rect scale) and keys its cache on stage size + ordered node keys + real text; `snapGeo()` re-checks layout once on settle.
- **Collapsed/idle DOM churn**: `pDraw()` no longer rebuilds the stage while collapsed or out of sight (`inSight` tracked from `onSight`); node signatures skip `fill()` so loaded `<img>` icons survive; island agent crossfade drops `top.id` from its signature; `flowNeeded`/`renderIslandLive`/`pPlay`/`springTick` all honour `hiddenNow()`.
- **Hover stats stuck open**: stats hover zone is now trigger ∪ `.pr-stats` (leave only when `relatedTarget` exits the union). `.pop` / drawer / stats are mutually exclusive on open. `pointerdown` no longer starts a drag from `.ps-hub`, `.ps-node`, `.pr-drawer`, `.pr-stats`. Hub & chips are keyboard reachable (`tabindex=0`, `role=button`, Enter/Space).
- **Capsule live/idle gap**: `.island-bird` and `.island-agent` were two independent 14px flex siblings, so the hidden mark still took width plus the 7px gap — leaving a 21px hole between the live dot and the active icon and truncating the agent name. Both now sit inside a 14×14 `.island-mark` (`position: relative; flex: none`), absolutely stacked (`position: absolute; inset: 0`) with the original crossfade/scale/`.hide` transitions intact; the vertical rails keep the 14×14 magpie anchor and padding unchanged.

### Added
- **Quota countdown (U1)**: `quotaLoop` passes `resetsAt` and `plan`; `tightestQuota()` returns `{ratio, err, pct, display, windowName, resetsAt, plan, error}`; chip tooltip shows provider · account (plan) / window + remaining · `fmtResetIn()` countdown / error reason.
- **In-flight takeover (U2)**: expanding joins every unfinished request into the flight animation from the hub; collapsed capsule adds a `+N` badge for ≥2 concurrent requests; the 2 s end-of-request window shows an amber/red glow on the status dot after a retry/failure.
- **Privacy mask (U3)**: persisted `privacy` setting + tray toggle; `maskAccount()` hides accounts/emails/paths on stage chip sub-labels, tooltips and the drawer; header gets a small dismissible「隐私」badge.
- **Sparkline + drawer upgrade (U4)**: stats panel appends an 18 px SVG sparkline of the last ≤16 completed latencies with gradient fill and median label (fits the card); drawer shows up to 12 rows and adds a「仅异常」filter pill when any failure/retry is present.
- **Hotkey recorder (U5)**: `#popHotkey` records key combos via `keyEventToAccelerator()`, patches `{hotkey}`, shows inline「已生效」/「已被占用或无效」; Esc cancels without changing the value or closing the card; main exposes `hotkeyOk` and keeps the previous registration alive if the new accelerator fails to register.
- **GL light-theme tuning**: comet saturation/peak and top highlight attenuated under light theme (`uLight`).
- **Tests**: `npm test` now 43 checks (bottom geometry, drag guard, click-through restore, maskAccount, fmtResetIn, keyEventToAccelerator, tightestQuota, `.island-mark` stacking guard, CSS/icon regression guards). `npm run probe:v070` covers 41 checks including the 14×14 `.island-mark` overlap/gap geometry; `tools/visual-audit.cjs` captures 18 states including `bottom-expanded`, `privacy`, `stats-sparkline` in both themes.

### Changed
- `ui/island.css` consolidated duplicated `.pop` / `.pr-stats` / `.pr-drawer` / `.dr-row` / `.island-agent` blocks from v0.5–v0.7 into single canonical sections; removed dead `svgCube()` and unused old geometry constants from `ui/app.js`.

## [0.7.1] - 2026-12-27

Closing pass: on-demand icons, drawer polish, a real `npm run doctor`, the 550D sync task rebuilt, refreshed previews.

### Changed
- **Icons are no longer a 1 MB renderer payload.** `ui/icon-data.json` is gone. The 20 marks that show up all the time (alma, claude/codex/gemini/cursor/opencode/deepseek/copilot/kimi/qwen/trae/magpie/deveco/grok/xai/amp/pi/omp/omo/claude-desktop) are baked into `ui/icon-core.json` — 32.2 KB, one small fetch — and the other 222 stay in `assets/icons/` (shipped in `build.files`) and are pulled on demand. `npm run icons` rebuilds the core set; `npm run icons -- --check` fails when it is stale.
- Core set is data-driven, not copy-pasted: the conversion rule (mono SVG inlined, colour SVG / PNG as a data URI) lives in `lib/icons.cjs`, used by both the build and the main process, so a core entry and a lazily-loaded entry are byte-identical.

### Added
- **`perch.getIcon(name)` IPC** (preload: `window.perch.getIcon`). Main reads `assets/icons/<name>.{svg,png}` only after `[a-z0-9._-]` validation (no separators, no traversal), memoises per process. `ui/app.js` checks the core set first and otherwise asks once, then repaints just those `.ic` nodes in place (stage chip, island, drawer row) — no full re-render, no request storms.
- **`npm run doctor`** (`tools/doctor.cjs`, read-only, exit 1 on any FAIL): magpie gateway reachability + CLI version, HKCU Run「Route Perch」target existence, scheduled task「RoutePerch Sync 550D」state/last result, three-way HEAD agreement (local / origin / gitea), running Route Perch process count + total memory, and main.log ERROR lines in the last 24 h (>5 fails). Prints one aligned table.
- README: dark + light previews, v0.7.x capability list, and the `npm test` / `npm run visual-audit` / `npm run doctor` maintenance loop.

### Fixed
- **「RoutePerch Sync 550D」had silently disappeared** (last success 2026-12-23 20:31): the task object was gone from Task Scheduler, so nothing pushed to the 550D Gitea mirror. Recreated as a 15-minute repeat (`sync.ps1`, UTF-8 BOM) and run once via `schtasks /Run` — `LastTaskResult=0`, new `sync.log` line `OK 6495468`.
- Drawer: failed rows' error line gets `padding-bottom: 3px; line-height: 1.25` so it no longer collides with the row below; `.dr-list` gets a 10px bottom fade (`mask-image`) so the last row is not cut against a hard edge.
- `tools/sync-magpie.cjs` reads `assets/icons/` + the core set instead of the deleted 1 MB table, and reports whether a mark is inline (core) or on-demand.
- `test/run.cjs` now covers the icon name whitelist, entry shapes, the 35 KB core budget, and `build.files` shipping `assets/icons` + `ui/icon-core.json`.

## [0.7.0] - 2026-12-27

Craft pass: dual-theme GL material, comet rim flow, reworked popover / quota / drawer / stats, live capsule crossfade, plus a settings-broadcast P0.

### Fixed
- **P0: theme (and other settings) never reached the renderer when `dock` was unchanged.** `applySettings()` skipped the final `settings` broadcast whenever the patch contained `dock`, but the early broadcast it relies on only carries `dock`/`anchor`; so `{ dock: <same>, theme: 'light' }` persisted the value and never painted it. The decision now lives in `lib/core.cjs` (`needSettingsResend(patch, dockSentEarly)`) and is unit-tested: resend when the early send did not happen, or when other keys still need publishing.
- **Settings popover covered the header controls.** All four docks now anchor `.pop` at `top: 41px` (5px under `.pr-head`, clear of 「打开路由」 and the gear); the right edge follows the dock (`right: 20` centred, `32` left dock, `8` right dock) instead of running past the card. `fitPop()` only pushes it up when the window is shorter than the popover. Probe asserts `pop.top >= gear.bottom + 1`, `pop.right <= card.right`, `pop.bottom <= innerHeight - 4`.
- **Recent-routes drawer pushed its own title out of the 173px window** once there were 5 rows: it was one flex column pinned to `bottom: 8`. It is now an embedded sheet under the header (`top: 32 / bottom: 8`) with `.dr-head` fixed (`flex: none`) and `.dr-list` scrolling; `.pr-head` stays visible instead of fading to 0; trace repaints go through `paintDrawer()`, which restores `.dr-list.scrollTop`; row grid is `14px / 1fr / 92px / 44px` so all four column left edges line up. Probe asserts head inside the sheet and identical `.dr-w` lefts.
- **Hover stats sat on the header and dimmed the stage too little.** Anchor moved to `top: 40px` (4px under `.pr-head`, window y=52) and the stage dims to `.25` (was `.55`). Elapsed/tps formatting verified by the probe (`150.0 t/s` from an injected sample).
- **Vertical rail lost the magpie anchor in Live state.** `dock-left` / `dock-right` now keep `.island-bird` at `opacity: 1` (agent icon never enters the vertical track; Live adds ≤3 pulsing dots below), instead of swapping in an agent glyph.
- **`npm run probe:v070` never exited.** The runner now passes `--script-exit` and `main.cjs` quits after the probe script ends (same mechanism as `--shot-exit`).
- Quota micro-bar groove is 1.5px inside a 23px chip (`padding-bottom: 2px`) so it no longer looks like a separate underline.

### Added
- **Dual-theme GL material**: new `uRimCol` uniform — dark keeps the white rim, light uses a cool-grey hairline and attenuated key/contact shadows; a `hash21` per-pixel grain (±1.4%) keeps the fill from looking flat. Light palette recalibrated: outer `#eff1f6`, stage pure `#ffffff` with a two-layer shadow, semantic green/red/amber and float shadow per theme.
- **Comet rim flow**: the in-flight rim effect is now a single comet orbiting the rim (`atan`-based angular window) instead of a sine wave crawling along it; `flowAlpha` eases in/out with a 280ms spring instead of snapping 0 ↔ 0.55, and `prefers-reduced-motion` jumps straight to the target.
- **Live capsule crossfade**: `.island-agent` fades in over the magpie bird (90–240ms, scale .84→1) with pulse dots + caller + elapsed; bottom capsule uses the same horizontal layout.
- **Route chip copy**: clicking an agent/account chip copies that seat's latest route summary, with a 1.2s「已复制」flash shared with drawer rows.
- **`npm run probe:v070`** (`tools/probe-v070.cjs`): acceptance probe covering the P0 theme path, popover fit, bottom-dock radius, drawer/stats structure, capsule crossfade, rail Live, and the flowAlpha spring.
- **`npm run visual-audit`** (`tools/visual-audit.cjs`): renders 12 states (8 required + light variants) at 2× DPR and assembles dark/light contact sheets into `tools/_audit_out/`.

### Changed
- Bottom dock capsule/card float 4px off the edge with all four corners rounded (mirrors the top dock), and left/right docks get their own corner radii.
- Micro-interactions: press feedback on clickable targets, hover transitions, and `prefers-reduced-motion` / reduced-transparency guards across the new animations.
- Drawer rows show humanised durations (`480ms` / `1.7s`), keep the `×N` retry badge, and rows are announced with provider/account names.
- `test/run.cjs` syntax-checks both new tools and covers `needSettingsResend`.

## [0.6.1] - 2026-12-26

Bottom-dock hit testing + popover fit + live-flow loop fixes.

### Fixed
- **Bottom dock hit rect (P0)**: `islandRect()` / `cardRect()` had no `bottom` branch, so the bottom capsule sat at y=135 while the hit rect pointed at y=4 - the capsule could not be hovered or clicked, and a restart could snap back to the top. Geometry now lives in `ui/shared.js` (`islandRectOf` / `cardRectOf`) and is unit-tested for all four docks. `dockBounds()`, `onDisplayChange()`, `snapEdgeNow()`, `snapLineFor()` and drag-end learned `bottom` too (drop line + snap-to-bottom included).
- **Settings popover overflow (P0)**: with the gateway + hotkey rows the popover reached past the 173px window. Compacted (`top:34`, `padding:6px 10px`, row height 24, empty gateway result hidden); on bottom dock it opens upward (`bottom:42px`). Probe asserts `top>=2 && bottom<=innerHeight-2`.
- **Live rim flow (P1)**: `uTime` was only updated while the spring was running, so the 1px rim flow froze as soon as the card settled and could stay tinted after the last request. A 30fps rAF (`ensureFlow`) now drives `drawSurface()` while requests are in flight; when the last one ends it stops and repaints with `flowA=0` (verified: `raf 484/alpha .55` -> `raf 0/alpha 0`).
- **Bottom Live Activity (P1)**: the bottom capsule showed rail-style dots; it now uses the horizontal agent + caller + elapsed layout like the top capsule.
- **Small cleanups (P2)**: `sync-magpie` resolves id->icon through `ui/agents.js` (no more false "claude missing"); `.ps-dst.q-err::after` moved inside the chip; light theme gains `color-scheme: light` and the missing `--card-edge` / `--ctl-fg` / `--pill-line` on `body.panel`; removed the duplicate `settings` broadcast for `lock` and the inert `avoidFullscreen` config key.

## [0.6.0] - 2026-12-26

Always-on polish: docking, theme, motion and icon loading.

### Added
- **Dock presets (tray)**: top-left / top-centre / top-right (window anchored to that side so the middle of the screen stays free for JARVIS), plus a real **bottom dock** (capsule 180x34 and card 440x157 mirrored to the bottom edge; shadow points up; sheet offset corrected).
- **Lock position**: tray checkbox; pointer drag is ignored while locked and the cursor falls back to default.
- **Click-through mode**: tray checkbox; the window never receives mouse input until switched off from the tray.
- **Theme**: dark / light / follow-system (CSS variables plus shader card colour and shadow strength); follows OS changes while set to system.
- **Custom global hotkey**: settings popover field + tray shows whether the accelerator is registered.
- **Motion**: X/Y spring phase difference (expand width-first, collapse height-first), speed-driven corner-radius modulation, and a faint agent-coloured 1px rim flow while requests are in flight (respected by prefers-reduced-motion).
- **Icon loading**: `ui/icon-data.json` (~1MB) is fetched after first paint instead of parsed synchronously; unknown agents fall back to a coloured initial badge. `npm run sync-magpie` reports the live agent list vs. the icon table and lists missing marks.

### Not done (documented)
- Fullscreen auto-avoid still needs a native foreground-window watcher; deferred to 0.6.1.
- Click-through can be restored from the tray (no Alt-only global shortcut).
- 500px card width was explicitly cut (window geometry is fixed at 464px).

## [0.5.1] - 2026-12-26

Hotfix for the packaged build + quota/interaction paper cuts found in review.

### Fixed
- **P0: packaged app crashed on launch** (`Cannot find module './lib/core.cjs'`) because `build.files` only listed `ui/**/*`. Added `lib/**/*`; `npm test` now scans every local `require()` and fails if `build.files` misses it; the release workflow verifies `lib/core.cjs` inside `app.asar`; the local `0.5.1` portable was launched and verified (no crash, autostart registry points at the portable exe and the target exists).
- Quota bar: magpie's `remaining` is already a 0–100 percentage, not an absolute amount. Skip `aside` / `text` / `balance` / `unlimited` windows, prefer an account match, and fall back to the provider's tightest window. The exhausted state now draws a full red bar (it used to scale to 0 and disappear). The bar sits inside the chip instead of floating below it.
- Drawer shows friendly provider/account names via `pSeat()`; rows use `min-height` so the error line is not clipped; rows close when the card collapses or the blank area is clicked; the hub shows a pointer cursor and a tooltip.
- Hover stats now trigger only on the today counter / live dot, and ignore internal moves within the header.
- Settings label alignment.
- Live dots use the same agent hue as the stage (`srcOf`), and the 250ms live timer stops while hidden, in card mode, or expanded.
- Pointer polling stops while hidden and resumes on show; the quota loop also restarts on show.

## [0.5.0] - 2026-12-26

Information value, live state and day-to-day polish (first cut).

### Added
- Usage fields plumbed through: cost, cache hit rate, cache_read, errors, retried, ttft/timed, decode speed.
- Hover stats panel on the header (250ms delay): cost / cache hit / retries-errors / avg TTFT / tok/s / cache_read.
- Recent-routes drawer: click the magpie hub to expand the last 5 routes; click a row to copy; Esc closes.
- Live Activity: capsule shows active agent + caller + elapsed; rail shows up to 3 pulsing agent dots; back to summary 2s after the last request.
- Quota micro-bar: /v1/magpie/quotas?kept=1 every 30s (paused while hidden); 2px bar under destination chips (amber <15%, red exhausted, grey on account error).
- Gateway field + Test button in the settings popover.
- Provider-name truncation keeps the account suffix, ellipsizes long provider names.

### Not in this cut (tracked for v0.5.x / v0.6)
- Tray dock presets (top-left/centre/right, bottom), lock position, click-through mode, fullscreen auto-avoid.
- 500px wide card mode, light/follow-system theme, custom shortcut display.
- Elastic phase-shifted morph, in-flight rim light stream, icon-data lazy loading and sync-magpie.

## [0.4.1] - 2026-12-26

Prompt fixes after v0.4.0 review + resource/test groundwork.

### Fixed
- Portable builds registered `process.execPath` (the `%TEMP%` unpack copy) as the login item, so autostart died after a reboot. It now prefers `PORTABLE_EXECUTABLE_FILE`. The broken HKCU\Run entry on the dev machine was removed.
- The settings popover sticking past the card on dock-left fought the hit rect: `publishRect()` and `mousemove` now share one `interactiveRect()`.
- Opacity dead zone removed: the slider, the shader fill and the inner `--card-alpha` all use the same 90% floor (previously 86-90% only faded the inner layers).
- Island off: the card is a symmetric 440x149 at y12 (no leftover 8px top band), and `prewarm()` only runs in island mode.
- WebGL surfaces: shadows now fall inward for side docks (left/right), the highlight band follows the inner edge for rails, and `topY/botY` track the scaled box so the highlight no longer drifts while gripping.
- README had a duplicated broken line at the mirror note; `打开路由` now also finds `magpie.com` on PATH.

### Performance
- `pPlay()` no longer animates invisible SVG flights while the island is collapsed.
- `pLayout()` skips the synchronous `getBoundingClientRect()` pass when the node set, labels and stage size are unchanged.
- The 5s usage loop pauses while the window is hidden and refetches immediately on show.

### Build/Tests
- New `npm test` (13 checks): `node --check` plus unit tests for the spring solver, rect merge/point-in-rect, portable autostart path and trace validation. Shared code moved to `ui/spring.js`, `ui/shared.js`, `lib/core.cjs`.
- New `.github/workflows/ci.yml` runs `npm test` on every push/PR.

## [0.4.0] - 2026-12-23

Remaining review findings (P2) closed out.

### Changed
- Dragging is now incremental (window position + per-frame cursor delta) instead of absolute from the press point, so crossing monitors with different scale factors no longer jumps a whole grid step.
- The snap guide is sent as `{edge, line}` with the line recomputed every ~32ms while dragging, so it follows the window/shape instead of freezing where the snap first appeared.
- `renderPanel` rebuilds the head only when the today counters or the live flag change.

### Removed
- `geo.n` / `geo.vn` (curvature exponent, constant 2 since §19) and the per-frame `corner-shape` write — dead code.
- The renderer's own `usage:today` call (the 5s usage loop already pushes `today`) and the unused `app:info` / `window:hide` IPC channels.

### Security
- Added a scoped override `electron-updater -> semver ^7.8.6`, removing the moderate ReDoS advisory (GHSA-rfgr-cjwv-66j6) from the shipped runtime tree.
- CI now publishes `SHA256SUMS` and Sigstore build provenance (`actions/attest-build-provenance@v2`, keyless OIDC); the asset check requires `SHA256SUMS` as well. Verify with `gh attestation verify <exe> --repo yudian0707-bot/route-perch`.

## [0.3.2] - 2026-12-23

Third review pass fixes.

### Fixed
- The keyboard entry (`Ctrl+Alt+R` / tray "Open panel (focus)") used to collapse again after ~450ms: the panel is now pinned while it is keyboard-opened (released on pointer, Esc, blur or hide), and any pending collapse timer is cancelled.
- Auto-collapse exemption no longer relies on the `:focus-visible` heuristic (it gets polluted by earlier mouse clicks and always matches for form controls): the renderer tracks the input modality itself (`keydown` = keyboard, `pointerdown/mousemove` = pointer).
- Contrast: the expanded card's fill is floored at 90% in the shader (86% measured 4.06:1 on a white wallpaper for 12px text). Island/rail still follow the slider (floor 86%). README no longer claims AA at every step.
- `moved` writes the free position after normalising the dock, so dragging off a side edge records the real `left` again.
- A stale trace loop no longer reports failures after a gateway switch; the hotkey registration result is logged; `applySettings({dock})` broadcasts settings only once.
- Accessibility: the island summary is no longer inside an `aria-hidden` subtree, so the live region actually speaks.
- WebGL fallback now draws the grip rim as an inset shadow (the old `border-color` was a no-op on an element without a border).

### Build
- CI cache path fixed (`env.LOCALAPPDATA` is empty on runners; now `~\AppData\Local\electron*`), `latest.yml` size is read from `files[]` via js-yaml (the old top-level lookup never matched), portable remote size is checked, the uploaded setup.exe is downloaded back and its sha512 re-verified, and re-running an already published tag no longer drafts it.

## [0.3.1] - 2026-12-23

Second review pass fixes.

### Changed
- electron-builder -> **26.18.1** (renames `electron_wer.dll` for Electron >= 45 so packaged fail-fast crashes are captured; pins the NSIS LZMA2 block size so differential updates no longer degrade to full downloads on 2-vCPU runners). electron-updater -> 6.8.12.

### Fixed
- Press semantics: the card never scales on press (material blend 0.35 only); capsule/rail press to 0.96 after a 90ms hold and keep the hover value until then (no shrink-then-lift); a 95ms kick makes that 0.96 actually reachable.
- Side-snap no longer shows an empty rail for 205ms; the window moves only after the renderer switched shape (drag-end and tray dock changes alike).
- Island off: the transparent border no longer swallows clicks; the ignore state follows the hit rect everywhere.
- The settings popover is part of the hit rect (it sticks ~10px past the card on dock-left).
- Contrast: opacity floor is 86%. At 0.70 on a white wallpaper 12px text measured 2.3:1; slider, tray steps, clamp and defaults now agree.
- Accessibility: keyboard-only entry via `Ctrl+Alt+R` or tray "Open panel (focus)"; auto-collapse exemption only for `:focus-visible` content (mouse-clicking a button no longer pins the card open); the gear is not treated as content; island summary is a live region.
- Hidden to tray no longer freezes the grip channels mid-drag.
- The first SDF frame waits for the real geometry (no centered pill frame when docked left).
- Smaller: the unmorph timer is cancellable, one trace hiccup no longer wipes the panel (three consecutive), a corrupt settings file is kept as `.bad-*`, `moved` ignores programmatic `setBounds` and only records `left` in free mode, display changes persist the position, spawn failures surface a dialog, and the update dialog is parented to the window.

### Build
- CI: draft -> verify -> publish (a bad upload can no longer become "latest"); the asset check cross-checks `latest.yml` version/size/sha512 against the real exe and the remote size; Electron/NSIS download cache; prod-only npm audit; release notes pulled from this changelog.

## [0.3.0] - 2026-12-23

整项目四路复查（代码 / 动效与可访问性 / 打包发布 / 依赖安全）后的修复版。

### Changed
- Electron 39.8.10 -> **45.8.2**. 39.x was EOL on 2026-05-05 with five High advisories that will never be patched. Verified on 45: frameless transparent window, WebGL SDF morph surface (uniform values byte-identical to the 39 build), drag state, tray, probe hooks, NSIS + portable build.

### Fixed
- "Open routing" could kill the main process: `spawn()` had no `error` listener (an async spawn failure is an uncaught exception).
- A malformed trace payload crashed the renderer's merge loop (validated on both sides now).
- With the island turned off, the 12px transparent border swallowed clicks meant for the window below.
- The transparency slider only moved the inner DOM; the SDF surface jumped in after the debounced round-trip. Minimum is now 70% (below that 12px text is unreadable).
- Pressing used to shrink the card before the drag state lifted it (two-stage motion). The card now presses with material only (35% grip), and the capsule/rail need a 90ms hold before the 0.96 press.
- Snapping to a side showed an empty rail for 205ms while its content waited out the collapse transition delay.
- Drag-end moved the window before the renderer switched shape (one frame of the old shape at the new place).
- Accessibility: Escape closes the settings popover (focus returns to the gear), `.sheet` is `inert` while collapsed, focus inside the card blocks auto-collapse, popover has `role="dialog"`, slider is labelled, `<output for>` added.
- Smaller: gear highlight lost after a re-render, `pressing`/`dragging` could stick after a lost pointer capture or window blur, hitRect clamp now subtracts x/y, AbortError no longer reported as "gateway down", a stale trace loop can no longer write `seq` after a gateway switch, a corrupt settings.json is kept as `.bad-<ts>`, the tray menu is rebuilt only when its content changes, canvas follows dpr changes, the spring loop idles while hidden, the surface is drawn on the first frame, the skeleton shimmer respects reduced-motion, and the card has a grab cursor outside island mode.
- Packaged builds now log to `%APPDATA%\Route Perch\logs\main.log` (512KB rotation) instead of silently dropping every `log()`.
- Navigation is pinned to the app's own UI file; permission requests are denied.

### Build
- CI: tag/version assertion, post-upload asset self-check (four assets + size), `concurrency`, `timeout-minutes`.
- `package.json`: explicit `asar`, `engines.node >= 22`, `dist` script uses `--publish never`.

## [0.2.0] - 2026-12-23

### Added
- Drag state: crossing the 3px drag threshold now plays a "grip" animation — the expanded card keeps its size but tightens its shadows and rim (key 4/9/.40 -> 5/8.5/.52, rim .18/.60 -> .26/.85px, highlight 44 -> 28px, fill +0.05, content to .92); the island capsule and side rail additionally scale up 3.5% / 4% with a deeper, drooping shadow. Releasing plays the mirrored sequence in 230-250ms, and an edge snap freezes the channels for up to 60ms so the dock flip never double-bounces.
- The shell now follows `micro` on the WebGL surface (hover 1.025 had only scaled the content before).

### Fixed
- Pointer capture is taken on `document.body` with a `lostpointercapture` fallback (a re-rendered child could silently drop it and leave the widget stuck in drag), and hover re-arms after a drag (the island no longer refuses to expand until the pointer leaves).

## [0.1.3] - 2026-12-22

### Fixed
- With the island turned off (card always shown), dragging to the left/right edge used to leave the card as an empty shell: the dock change cleared the `expanded` state and never restored it (`.sheet` stayed at opacity 0). Switching dock now keeps the card expanded when island mode is off.

## [0.1.2] - 2026-12-22

### Fixed
- Dragging to the top edge no longer forces the window to the horizontal centre: the top snap only snaps `y` (to the top margin) and keeps the `x` where you dropped it. Centring still happens when you release within 24px of the screen centre (same as before).

## [0.1.1] - 2026-12-22

### Fixed
- Multi-display: work area now follows the display the window is on (`getDisplayMatching`) instead of the primary display; `display-added/removed` are handled.
- WebGL context loss (GPU reset / driver update / RDP): the SDF surface falls back to the CSS look and recovers automatically when the context is restored.
- Edge snapping now uses the visible shape (`hitRect`) instead of the 464px window rect — the collapsed pill no longer snaps 118px early; the snap guide line is drawn on the visible edge; dragging is clamped so the visible shape stays on screen.
- Dock changes no longer clobber the free-position `left`; dragging from a side rail back to free places the pill under the pointer; "回到屏幕正上方" also resets `dock` to `top`.
- Dev builds no longer write the login item (autostart) and use a separate `userData` (`Route Perch (dev)`), so dev and installed builds don't fight over the single-instance lock.
- Debug flags (`--shot=`, `--script=`) are ignored in packaged builds; `sandbox: true`; top-level navigation and `window.open` are blocked; `settings:patch` validates the gateway URL.
- `deveco` agent icon key mismatch.

### Added
- `THIRD-PARTY-NOTICES.md` (magpie MIT notice) and `LICENSE` are shipped in the installer.
- Auto-update via `electron-updater` (NSIS installs only) + tray "检查更新".
- GitHub Actions release workflow (tag `v*` → build + publish with `latest.yml` and blockmap).

## [0.1.0] - 2026-12-22
### Added
- Dynamic Island pill (180×34) at the top of the screen; hover to expand into the 440×149 magpie Routing card, leave to collapse.
- Spring physics (closed-form), WebGL SDF morph surface (per-pixel AA, analytic shadows, 1px inner stroke, top highlight).
- Snap to the left/right screen edge (≤24px): vertical rail 34×96 ↔ card, mirrored, edge-side corners flattened.
- Tray menu: show/hide, always on top, island toggle, opacity, dock position, autostart, reset position.
- Read-only local magpie gateway (`/v1/magpie/trace` long-poll + `/v1/magpie/usage?period=today`).
