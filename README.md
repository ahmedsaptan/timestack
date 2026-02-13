# TimeStack

TimeStack is a desktop multi-timer app built with **Tauri 2 + Vite**.
It is designed for tracking many timers across multiple boards with label-based organization.

## Download

- Latest release: [v0.1.0](https://github.com/ahmedsaptan/timestack/releases/tag/v0.1.0)
- All releases: [https://github.com/ahmedsaptan/timestack/releases](https://github.com/ahmedsaptan/timestack/releases)

## Features

- Multiple boards
- Unlimited timers per board
- Timer modes: `countup` (default) and `countdown`
- Manual start/pause for every timer
- Per-timer actions: edit, reset, delete
- Label management per board (name + color)
- Label-aware timer visuals (single or blended colors)
- Live timer evaluation panel (highest / lowest + histogram)
- Local persistence using SQLite (stored in app data directory)

## Tech Stack

- Frontend: Vanilla JS + CSS + Vite
- Desktop runtime: Tauri 2 (Rust backend)
- Data storage: SQLite

## Project Structure

- `index.html` - app shell and dialogs
- `src/main.js` - UI logic, timer state, board/label management
- `src/style.css` - styling and animations
- `src-tauri/src/lib.rs` - Tauri commands + SQLite persistence bridge
- `src-tauri/tauri.conf.json` - Tauri app and bundling configuration

## Development

### Prerequisites

- Node.js 18+
- Rust toolchain
- Tauri system prerequisites for macOS

### Install

```bash
npm install
```

### Run desktop app (dev)

```bash
npm run tauri:dev
```

### Build frontend only

```bash
npm run build
```

## Packaging for macOS

Build the production desktop app and DMG:

```bash
npm run tauri:build
```

Generated artifact:

- `src-tauri/target/release/bundle/dmg/TimeStack_0.1.0_aarch64.dmg`

## Data Storage

Application state is saved in `timestack.db` under Tauri `app_data_dir` and includes:

- Boards
- Timers
- Labels
- Active board and id counters

## Current Status

This repo is ready for local development and macOS DMG packaging.
For Mac App Store distribution, signing/notarization/sandbox entitlements are still required.
