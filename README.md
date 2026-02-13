# TimeStack (Tauri Starter)

A starter desktop app built with Tauri + Vite for creating multiple timers.

## Features in this starter

- Multiple boards
- Unlimited timers per board
- Per-timer mode: `countdown` or `count up`
- Per-timer color, reorder, and labels (add/update/delete)
- Board-level reset-all timers
- SQLite persistence (boards/timers/labels survive restart)

## Project structure

- `index.html`: app shell
- `src/main.js`: timer state and UI behavior
- `src/style.css`: app styling
- `src-tauri/src/main.rs`: Tauri entry point
- `src-tauri/src/lib.rs`: Tauri app bootstrap
- `src-tauri/tauri.conf.json`: desktop config
- `src-tauri/capabilities/default.json`: app permissions

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Start desktop app in dev mode:

```bash
npm run tauri:dev
```

This starts Vite on `http://localhost:1420` and opens the Tauri desktop window.

## Build frontend only

```bash
npm run build
```

## Notes

- Bundle packaging is disabled right now (`"bundle": { "active": false }`) to keep the starter simple.
- When you are ready to ship installers, enable bundling and add app icons under `src-tauri/icons`.
- App state is stored in SQLite file `timestack.db` under Tauri's `app_data_dir`.
