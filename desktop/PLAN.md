# Roj for the desktop: plan

Roj on Windows, and desktop widgets on Windows and Linux: the same dates, events, five languages and settings as the GNOME extension, in small windows that take their colours from the system theme and can stay on top of every other window.

Platform facts below were checked against current documentation, and the GNOME ones in a headless GNOME Shell 50, in December 2026.

## 1. Technology

**Choice: [Tauri 2](https://v2.tauri.app/)**, a small Rust program that shows web pages in the browser engine the system already has: WebView2 on Windows, WebKitGTK on Linux.

- **One codebase.** The engine, events, translations, settings and the settings page are JavaScript, HTML and CSS already. They run unchanged; nothing is ported or copied by hand.
- **Text.** The browser engines shape Sorani, Persian and Arabic, mix right-to-left with digits correctly and load the bundled fonts.
- **Size.** No browser is shipped, so the installer is a few megabytes. WebView2 is part of Windows 11 and present on most Windows 10 computers; the installer fetches it when it is missing.

| Alternative | Why not |
| --- | --- |
| Electron | Same reuse, but ships a whole browser: over 100 MB installed and more memory for a calendar |
| Qt or PySide | The interface would be written again, and Python or Qt has to be bundled |
| GTK 4 with gjs | Fits GNOME but not Windows; two interfaces to keep equal |
| A native app per system | Two more codebases and a port of the engine |
| The web app alone | Works today, but a web page cannot stay on top, open at login or remember where its window was |

The cost: each widget is a web view, so memory is higher than a native widget. On Linux all windows share one web process and are drawn without the graphics card, which takes six widgets from about 450 to about 150 MB on the development computer and 240 MB on the CI runner; when that process dies, every window loads again. On Windows they take about 200 MB. The budget is 300 MB on both for the six widgets of the smoke test, which fails above it.

## 2. Layout

```
desktop/
  PLAN.md  README.md
  ui/            widget.html, the widgets page, their scripts and styles
  src-tauri/     the Rust shell: windows, tray, saved widgets, system colours
scripts/build-desktop.mjs    puts ui/, browser/app and extension/{lib,locale,data,fonts} together in build/desktop/
```

- The pages do everything about dates and events, through `extension/lib/engine.js` and `browser/app`. The Rust side knows no calendar.
- The Rust side does what a page cannot: create and place windows, keep them on top, the tray, open at login, read the system colours.
- `build/desktop/` is generated and never committed, so the app cannot drift from the extension.
- The version is read from `package.json`.

## 3. Widgets

| Widget | Small | Medium | Large |
| --- | --- | --- | --- |
| **Today** | Weekday, day and month | Adds the Gregorian, Persian and Islamic dates | Adds today's events |
| **Month** | Compact grid | Adds other calendars' days and event dots | Adds the events of the chosen day |
| **Upcoming events** | The next event and the days left | The next 3 | The next 8 |
| **Countdown** | Days to an event you choose | Adds its date in every calendar | Adds its history |
| **Clock** | Time and date | Adds the weekday strip | |
| **Converter** | | One date, four calendars | |

Any number of widgets, also several of the same type. Sizes grow with the text size setting.

## 4. Colours

- **Light or dark**: Roj's existing `theme` setting. "System" follows the desktop: the settings portal (`org.freedesktop.appearance`) on Linux, the app mode on Windows. A change shows at once.
- **Accent**: the system accent colour by default: the portal's `accent-color` on Linux (GNOME 47 or newer, KDE Plasma), the accent colour in Personalization on Windows. Roj yellow (`#F5CD0E`) when the system gives none, or when it is chosen on the widgets page.
- **Contrast**: the accent is made lighter or darker until text in it reads on the background (4.5:1), and text on top of it is black or white, whichever reads better.
- **What keeps its colour**: weekends, holidays and the colours of the four calendars, because they carry meaning. All surfaces come from the palette in `browser/roj.css`, shared with the popup.

## 5. Always on top, and below

Each widget is **always on top**, **below other windows** or like other windows, chosen in its menu and on the widgets page. The table is about always on top; below follows the same rules, except that Windows raises a window when it is clicked, so Roj sends it back down.

| Where | What happens |
| --- | --- |
| Windows | Works. Full-screen exclusive games can still cover it |
| Linux on X11 | Works |
| GNOME on Wayland | Wayland has [no way for an app to ask for it](https://discourse.gnome.org/t/any-way-to-set-window-always-on-top-programmatically/31579), or to choose its position. Roj therefore runs through XWayland, where GNOME honours both: tested in GNOME Shell 50, position kept and above a focused window |
| Other Wayland desktops | Also through XWayland. KDE Plasma is expected to honour it; tiling compositors decide themselves. Not tested yet |
| No XWayland at all | Widgets open as normal windows. The widgets page says that position and always on top are up to the desktop |

XWayland's drawback was blur with fractional scaling. Two ways around it were looked at and written off:

- **The GNOME extension placing the app's own Wayland windows.** Not needed: GNOME Shell 50 lets X11 windows draw at full size. Tested there with a screen at 150%: the widgets draw at twice the size and are scaled down, so they stay sharp. GNOME 47 to 49 have the same as the setting `xwayland-native-scaling`. It would also put window control into an extension that GNOME reviews by hand.
- **Layer-shell** (Sway, Hyprland and KDE, never GNOME). It would keep widgets in place on tiling compositors, which decide the place of X11 windows themselves. But a layer surface cannot be moved like a window, so placing, dragging, snapping, monitors and the keyboard would all need a second version next to the X11 one, with its own tests on such a compositor. That is too much for the few who use one; worth another look when they ask.

## 6. Settings and saved state

- Calendar settings (language, formats, digits, events, theme, fonts) are the existing keys and settings page, so a backup from GNOME or the browser imports here.
- Widgets (type, size, position, on top or below, opacity, locked, the event of a countdown) and the accent choice are in `widgets.json` in the app's configuration folder, written to a temporary file first so a crash cannot damage it. An unreadable file is set aside, not overwritten.
- Position is saved after a move, and snaps to screen edges and other widgets when dropped near them. A locked widget cannot be dragged. When its monitor is gone, a widget opens on the main monitor.

## 7. System integration

- **Tray**: add a widget, open the calendar, settings, quit. GNOME shows tray icons only with an extension (Ubuntu has it), so starting Roj again always opens the widgets page, which has the same actions.
- **Open at login**: a switch, off by default.
- **One copy** runs at a time.
- **Monitors**: any position on any monitor; positions are checked against the monitors at start.
- **Network**: none, except online calendars the user adds and, when the user turns it on, a daily look at the latest release on GitHub. The app says that a newer version exists and opens its page; it never downloads or installs one.
- **Accessibility**: every action works from the keyboard, with names and announcements for screen readers; high contrast, forced colours and reduced motion follow the system.

## 8. Packages

| System | Package | Phase |
| --- | --- | --- |
| Windows 10 and 11, x64 | Installer (`-setup.exe`, NSIS), for the current user, no administrator rights | 3 |
| Ubuntu, Debian | `.deb`, separate from the extension's packages | 3 |
| Other Linux | AppImage | 3 |
| Windows 11 on ARM | Its own installer (`-arm64-setup.exe`), otherwise the same | 5 |
| winget | `scripts/winget.mjs` writes the manifests from a published release; someone submits them | 5 |

**No Flatpak.** Flathub does not take generated manifests and wants a person to write and submit them, with every Rust crate as a source. In its sandbox, open at login needs another way (a portal), and always on top still needs X11. The `.deb` and the AppImage already cover the systems it would reach. Someone who wants to maintain it there is welcome.

**Signing.** The first Windows installers are unsigned. SmartScreen then warns "Windows protected your PC" and the user has to choose **More info**, **Run anyway**; managed computers may block it. Even a signed installer starts without a reputation and can warn at first. The checksum in `SHA256SUMS` is published either way. Decided: the first release ships unsigned; signing can follow in a later one.

## 9. Tests and CI

- `make test`: the widget logic (upcoming events, colours, contrast) in Node, translations, and that every page's files are in the build.
- `make desktop-test`: the Rust side: saved state, placement on monitors.
- `.github/workflows/desktop.yml`: on Ubuntu, Windows and Windows on ARM runners, builds the app, runs both test sets, starts the real app, checks that the windows exist and that always on top is really set, and keeps a screenshot. It builds only when something the app uses changes; its `desktop-checks` job always reports a result, so it can be a required check.
- The same workflow installs, updates and uninstalls the packages as a user would (`tests/desktop/packages.sh` and `.ps1`).
- A runner is Windows Server, not a user's Windows 11. Each release needs a short check by hand on a real computer: tray, two monitors, scaling, sleep, login.

## 10. Releases

The app shares Roj's version and git flow. The release workflow runs `desktop.yml` on Windows (x64 and ARM) and Linux and adds the packages that pass: when one fails, the extension release still goes out. The app never touches the extensions.gnome.org upload.

## 11. Phases

1. **Widgets that work.** (done) Today, Month and Upcoming events in three sizes; system theme and accent; always on top; saved positions; tray; open at login; widgets page, calendar and settings; five languages; CI on Ubuntu and Windows.
   *Done when* both CI runners build it, start it and confirm always on top, every widget has been looked at in light, dark and right-to-left, and it is merged into `develop`.
2. **More widgets and polish.** (done) Countdown, clock, converter; opacity; "below other windows"; snapping to edges; online calendars that block web pages; lock position.
   *Done when* each is in the tests and screenshots, and a feed that fails in the web app loads here.
3. **Installers and the first release.** (done; open: checks on real computers) NSIS, `.deb`, AppImage, release jobs, download section on the website and in the guide, unsigned for now.
   *Done when* a release carries the files and install, update and uninstall were checked on a real Windows 11 and an Ubuntu computer.
4. **Memory, updates, accessibility.** (done; open: a listen with Orca and Narrator on real computers) A memory budget, update notice, screen reader and high-contrast check.
   *Done when* five widgets stay within the budget and every action works from the keyboard.
5. **Reach.** (done; open: submitting to winget) Layer-shell, GNOME extension help for always on top without XWayland, Windows on ARM, winget, Flatpak.
   *Done when* each ships or is written off here with the reason.
6. **The first desktop release.** (released; open: the checklist on real computers, `desktop-checks` required on `main`, and winget) The Release workflow rehearsed on a pull request; the packages tried on real computers with the checklist in `RELEASING.md`; then the release, with `desktop-checks` required on `main`, and winget after it.
   *Done when* a release carries the packages and the checklist has been gone through.
