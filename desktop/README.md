# Roj on the desktop

A [Tauri](https://tauri.app/) app for Windows and Linux: desktop widgets, the calendar and the settings, with the engine, events and translations of the extension. [PLAN.md](PLAN.md) has the design and the phases.

| Folder | What it holds |
| --- | --- |
| `ui/` | The widget and "Widgets" pages. The calendar and settings pages come from `browser/`, the engine, events and translations from `extension/` |
| `src-tauri/` | The Rust side: windows, tray, saved widgets, snapping, system colours, online calendars, looking for a newer version, start at login |

`scripts/build-desktop.mjs` puts the pages together in `build/desktop/`. Never edit that folder.

## Build

You need Node.js 22 or newer, [Rust](https://rustup.rs/), and:

- Ubuntu or Debian: `sudo apt install build-essential libwebkit2gtk-4.1-dev librsvg2-dev`
- Windows 10 or 11: the Visual Studio C++ build tools. WebView2 is part of the system.

```
make desktop
desktop/src-tauri/target/release/roj-desktop
```

Without `make`, as on Windows: `node scripts/build-desktop.mjs`, then `cargo build --release --locked` in `desktop/src-tauri`. 
`make desktop-packages` (`node scripts/desktop-packages.mjs`) builds the packages for your system into `dist/`: the installer on Windows, the `.deb` and AppImage on Linux, which also need `libayatana-appindicator3-dev`, `file` and `xdg-utils`. Linux packages run on the system that built them and newer ones, so releases are built on Ubuntu 22.04. The Windows installer is not signed, so Windows warns before it runs.

## Test

| Command | What it checks |
| --- | --- |
| `make test` | What the widgets show, and that every page has its files |
| `make desktop-test` | The Rust side |
| `scripts/desktop-sandbox.sh tests/desktop/smoke.sh` | The real app in a headless GNOME Shell: positions, sizes, always on top, below other windows, that every widget is drawn, the memory budget, the look for a newer version; with `xdotool` on X11 (as in CI) also snapping, locking and moving with the keyboard. Pictures go to `build/desktop-shots/` |
| `tests/desktop/smoke.ps1` | The same on Windows. It opens windows on your desktop, and refuses to run on an account that already uses Roj |
| `tests/desktop/packages.sh`, `tests/desktop/packages.ps1` | Install, update, start and uninstall the packages. Only for CI and containers: they change the system |

`.github/workflows/desktop.yml` runs all of them on Ubuntu, Windows and Windows on ARM and keeps the pictures and the packages. The Release workflow calls it and publishes the packages that passed.

`ROJ_NOW=2027-03-21T09:00` pins the date the widgets show. `ROJ_RELEASE=http://127.0.0.1:8000/latest.json` reads the latest release from another address, in the format of the GitHub API.

## Good to know

- On Linux the app uses X11, through XWayland in a Wayland session: Wayland lets no app place its own window or keep it on top. `GDK_BACKEND=wayland` turns that off, and both features with it.
- A widget dropped within 10 pixels of a screen edge or another widget snaps to it, with a gap of 16. Drag further to place it freely.
- Keyboard, in a widget: Ctrl and an arrow key move it by 8 pixels, with Shift by 1; Enter opens the calendar; Shift+F10 or the menu key opens its menu. In the month, the arrow keys, Page Up, Page Down and Home choose a day. "Go to this widget" on the widgets page puts the keyboard in a widget.
- Looking for new versions is off until the user turns it on in the widgets page; then it happens once a day.
- On Linux all windows share one web process. A new window has to be made on the main thread, with an existing window's web view as its relation.
- On Linux WebKit draws without the graphics card (`WEBKIT_DISABLE_DMABUF_RENDERER`, set in `main.rs`), which saves a lot of memory. Set it to `0` in the environment to compare.
- Online calendars are read by the app itself (`src-tauri/src/feed.rs`), so feeds that refuse web pages load here. Only `http` and `https`, up to 10 MB.
- Widgets are saved in `widgets.json`, in `~/.config/io.github.kanilabs.roj` or `%APPDATA%\io.github.kanilabs.roj`.
