# Changelog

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
