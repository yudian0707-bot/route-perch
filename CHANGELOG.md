# Changelog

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
