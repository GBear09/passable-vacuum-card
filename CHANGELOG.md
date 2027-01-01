# Changelog

All notable changes to **Passable Vacuum Card** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.4.0] - 2026-12-31

### Added
- **Grid Outage Alert Chip**: Watches `binary_sensor.power_grid_status` (configurable via `grid_status_entity`) and displays an `Outage · Schedules & Drying Paused` (`Outage`) warning chip across `strip`, `compact`, and `badge` alert layouts during power grid outages.

## [2.3.2] - 2026-12-21

### Changed
- **Single-Line Footer Strip**: Updated `.vac-footer-strip` to stay on a single horizontal row with horizontally scrollable chips and a compact `Controls ›` link so the Command Center link no longer wraps onto a second line.

## [2.3.1] - 2026-12-07

### Fixed
- **UTF-8 Character Encoding**: Restored clean UTF-8 symbols (degree signs, bullets, dashes, arrows, and icons) after a double-encoding regression in the previous release.

## [2.3.0] - 2026-12-07

### Changed
- **detail_mode & Alert Chips Parity (`alert_layout`)**: Added `detail_mode` (`expand` | `popup`) and `alert_layout` (`auto` | `strip` | `compact` | `badge`) with `container-type: inline-size`, non-wrapping `.unit-title-row`, full-width `.unit-alert-strip` in `expand` mode, and fixed-height priority chip + `+N` (with narrow `.icon-corner-badge` fallback) in `popup` mode.

## [2.1.0] - 2026-12-01

### Changed
- **Material 3 Expressive (M3E) Design Overhaul**:
  - Added full `--m3-*` Material 3 Expressive surface, accent, shape, spring motion, state-layer, and focus-ring token system in `:host` with Home Assistant theme fallbacks.
  - Upgraded `ha-card`, summary strip, unit tile, telemetry tray, map toolbar, dock cards, KPI cards, and local sheets to M3 surface container hierarchy (`--m3-surface-low` / `--m3-surface` / `--m3-surface-high` / `--m3-surface-highest`) and `color-mix()` semantic accents.
  - Moved the `.close-button` (`40×40px` circle) to the leading left side of both the Command Center `.popup-header` and `.local-sheet-header` popups, unified dialog/sheet surfaces (`--m3-surface-high`, `28px` radius, `--md-sys-elevation-level3`, no border), replaced hardcoded scrim blur, and added missing `@keyframes ha-popup-*`, `.closing`, and `.shimmer` CSS animations.
  - Added `:hover`, `:active` corner-radius morphing (`9999px` → `8px`/`12px`) with spring physics across buttons, pills, chips, tabs, map controls, and schedule day buttons, upgraded `28px` circle buttons to `34px`, added `getGridOptions()`, `:focus-visible` focus rings, `@media (prefers-reduced-motion: reduce)`, and M3 token styling in the Visual Editor.

## [2.0.2] - 2026-11-26

### Fixed
- **Card Initialization Deadlock**: Fixed `Waiting for vacuum...` freeze when Home Assistant assigns `hass` after `setConfig()` by running synchronous `_ensureDiscovered()` inside `get data()` and ensuring `shouldUpdate()` never skips renders before initial data renders. Also wrapped fallback headers in `.header-left`.
- **Instant Multi-Floor Map Switching**: Preloads both `Downstairs` and `Upstairs` map images with per-floor dimension caching (`_mapDimCache`) and applies optimistic floor selection (`_pendingFloor`) with background robot sync, queuing room/zone clean commands until map sync confirms so floor switches feel instantaneous while staying safe.

## [2.0.1] - 2026-11-26

### Fixed
- **"Unknown" Room & Auto-Empty State Leaks**: Filtered `"unknown"` / `"unavailable"` states on `sensor.roborock_q_revo_current_room` (falling back to selected floor name on main header and omitting from popup header when docked) and filtered `"unknown"` out of `dock_empty_mode` dropdown options.

### Changed
- **Passable Dropdown Controls**: Replaced cluttered pill rows for Cleaning Mode (map & dock tabs), Suction Power, Mop Water Flow, Mop Route Pattern, and Dock Auto-Empty Mode with clean `.passable-select-row` dropdown selectors matching `passable-appliance-card` and `passable-safety-card`.

## [2.0.0] - 2026-11-26

### Added
- **Summary & Map Display Modes**: Added `display_mode: "summary"` (compact Passable tile with summary strip, `hero`/`rings` layouts, expandable quick telemetry tray, footer routine chips, and a swipeable 4-tab Command Center popup) while keeping `display_mode: "full"` (interactive map card) as default.
- **Roborock Q Revo & Multifunctional Dock Support**: Added Cleaning Mode selector (`Vac & Mop`, `Vacuum`, `Mop`, `Custom`), custom Q Revo Robot + Dock SVGs, and all 4 dock controls (`Wash Mops`, `Empty Dustbin`, `Dry Mops` switch, `Resolve Dock Error`), plus `vacuum.locate`.
- **Dynamic Multi-Floor Custom Map Switching**: Automatically pairs `select.*_selected_map` (`Downstairs` / `Upstairs`) with matching floor map `image.*_custom` entities and adds quick floor-switcher pills on the map toolbar.
- **Live Telemetry, DND & Post-Dinner Controls**: Added current room, cleaning progress %, cleaning area/time, lifetime stats, hardware attachment/water-shortage checks, Do Not Disturb schedule + begin/end times, and Post-Dinner cleanup toggle.

### Fixed
- **Negative Consumable Hours**: Clamped consumable progress bars to `0–100%` and replaced negative CSS widths / raw negative hours with clear `Overdue` badges.
- **Empty-String YAML Overrides**: Blank `options` / `sensors` keys now fall back cleanly to auto-discovery.
- **Drying Badge Switch Binding**: Separated `switch.*_dock_mop_drying` from `binary_sensor.*_mop_drying` so toggling drying directly controls the dock.

## [1.0.8] - 2026-10-02

### Changed
- **Local LitElement Extraction**: Replaced external unpkg CDN imports with local Home Assistant prototype extraction (`hui-entities-card`).
- **Container Standardization**: Converted root element to `<ha-card class="container">`.
- **Registry Metadata**: Standardized `window.customCards` configuration with `documentationURL`.
