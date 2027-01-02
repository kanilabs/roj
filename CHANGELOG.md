# Changelog

Every change that users can notice is recorded here, newest first. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions
follow [Semantic Versioning](https://semver.org/). How to write entries and cut
a release is described in [RELEASING.md](RELEASING.md).

## [Unreleased]

## [0.6.1] - 2027-01-02

### Fixed

- Windows: an update no longer stops with "Roj is running!" when Roj is closed and another program, such as a virus scan, is briefly reading its file. The installer waits up to 10 seconds for it, and so does the uninstaller.

## [0.6.0] - 2026-12-31

### Added

- GNOME: Roj supports GNOME Shell 51, beside 45 to 50.

### Fixed

- GNOME: one step of the mouse wheel over the popup moves one month, not two.

## [0.5.1] - 2026-12-31

### Added

- Website: [a map of the Kurdish events](https://kanilabs.github.io/roj/map/). Click an event or a place to read what happened, where and when, with Wikipedia and other sources, in English, Sorani, Kurmanji, Persian, Arabic and Turkish. The cities of Kurdistan are shown in gray behind the events, more of their names as you zoom in. Drag the edge of the event's panel to make it wider. The map goes around the Earth, so you can keep dragging it left or right.
- Website: "Every Kurdish day" on the calendar page shows the picture, the place, more sources, and the Persian and Arabic descriptions, with a link to each event on the map.
- Website and docs: the story of the logo links to [Deq](https://kanilabs.github.io/deq/), to learn more about the Kurdish tattoos.

### Changed

- Engine: tsroj 1.0.8, with the same dates as before.

### Fixed

- Desktop app: a widget no longer keeps the old language, theme or colours after you change them in the settings.

## [0.5.0] - 2026-12-27

### Added

- A desktop app for Windows and Linux, with installers for Windows 10 and 11, and for Windows on ARM (not signed yet, so Windows warns before they run), a `.deb` for Ubuntu 22.04, Debian 12 and newer, and an AppImage for other Linux. It puts widgets on the desktop: Today, Month, Upcoming events, a Countdown to an event you choose, a Clock and a date Converter, in up to three sizes, in light or dark and in the system's accent colour. Each widget can stay on top of other windows or below them, be see-through, snap to screen edges and other widgets, and be locked in place; it keeps its place and size, and opens the calendar. Everything works from the keyboard and with a screen reader, and follows the system's high contrast. It can look for new versions once a day, which is off until you turn it on. Online calendars that refuse web pages load here. The dates, events, settings and five languages are the ones of the extension.
- `SHA256SUMS` covers every file of a release, the Safari app too.

## [0.4.1] - 2026-12-27

### Changed

- The extension's description says what the Copy button does with the clipboard, as extensions.gnome.org requires, and that the `roj` command is installed separately.

## [0.4.0] - 2026-12-27

### Added

- 51 more Kurdish days, 94 in all: uprisings and political milestones, massacres and their remembrance, and the lives of poets, singers, writers and leaders from every part of Kurdistan. Each has its history and sources.
- Every included event now has a title in Sorani, Kurmanji, English, Persian and Arabic, and a description in Sorani, Kurmanji and English. The Kurmanji and English calendars for Google Calendar and phones carry the descriptions too.

### Changed

- The event list on the website shows each description in the language you picked.

### Fixed

- Corrected mistakes in the Sorani descriptions of Newroz, Halabja and the end of the Republic of Kurdistan in Mahabad.

## [0.3.2] - 2026-12-20

### Added

- The Roj logo for any size and any tool: SVG, PDF, AI (Adobe Illustrator) and EPS vectors next to PNGs from 16 to 1024 pixels, in `docs/images/brand`.
- Terminal screenshots of every `roj` command, social media ads in feed, portrait, story and card sizes, and an index of every image in [docs/images](docs/images/README.md). `make images` makes them again.

## [0.3.1] - 2026-12-20

### Changed

- Roj moved to Kanî Labs. The website is now [kanilabs.github.io/roj](https://kanilabs.github.io/roj/) and the source is [github.com/kanilabs/roj](https://github.com/kanilabs/roj). The README, website, extension, man page and calendar links all point there.

## [0.3.0] - 2026-11-11

### Added

- Roj for the browser: an extension for Chrome, Edge, Firefox and Safari with the same popup, settings pages, events, online calendars, fonts and converter as on GNOME. The toolbar button shows today's Kurdish day and marks days with events. Settings backups move between GNOME and the browser.
- [The Roj web app](https://kanilabs.github.io/roj/app/), which installs on phones and desktops and works offline.
- A favicon and home-screen icon for the website.

### Fixed

- The Ubuntu and Debian package no longer stops the extension and its settings from loading: it left an uncompiled settings schema inside the extension folder. The PPA has the corrected package as 0.2.2-5.

## [0.2.2] - 2026-10-26

### Fixed

- The Ubuntu PPA gets packages for every supported release (24.04, 25.10 and 26.04): uploads now retry when Launchpad's server is busy, instead of stopping after the first failure.

## [0.2.1] - 2026-10-26

### Added

- Roj on extensions.gnome.org (<https://extensions.gnome.org/extension/11501/roj-kurdish-calendar/>), linked from the About page, the website, the guide and the README.

### Changed

- The extensions.gnome.org download no longer contains the `roj` command, as that site asks for no files the extension does not use. The packages, the tarball and `make install` still install it, and the About page shows how.

## [0.2.0] - 2026-10-26

The first published release. It also contains everything listed under [0.1.0](https://github.com/kanilabs/roj/blob/main/CHANGELOG.md#010---2026-10-26) in the changelog.

### Added

- 43 Kurdish events, up from 12: the historical, cultural and remembrance days of the pyroj calendar (Halabja, the Anfal, the liberation of the cities in 1991, Shingal, Roboski, the Republic of Kurdistan and more), with Sorani descriptions and sources and titles in Sorani, Kurmanji and English.
- The Kurdish events as calendars for Google Calendar, iPhone and Mac, in Sorani, Kurmanji and English, to subscribe to or import. They are on the website and attached to every release.
- `roj ics` prints your events as an .ics file.
- How-to guides with screenshots: showing the dates in your language, the Persian and Islamic days on the cards, your country's holidays, the top bar and converting a date.
- A live calendar on the website, <https://kanilabs.github.io/roj/calendar/>: the popup running the same engine in any browser, in all five languages, with every Kurdish day and its history, one-click calendar subscriptions and a converter.

### Changed

- Persian and Arabic write "Kurdish" the Kurdish way, with و: کوردی and کوردستان, الكوردية and كوردستان.
- Each calendar's numbers use the digits of its own language, whatever language its words are in: Gregorian in English digits (2026), Persian in Persian digits (۱۴۰۵), Islamic in Arabic digits (١٤٤٨) and the Kurdish date in the digits of the main language. The Digits settings for each language apply to its calendar.
- The description in Extension Manager and on extensions.gnome.org covers all five languages, each calendar's digits and the Kurdish days, and links to the guide and the live calendar.

### Fixed

- The weekday names in the popup sit exactly over their columns of day cards.
- With Leading zero on automatic, Persian and Arabic digits never get a leading zero (۵, not ۰۵), even in Kurmanji or English.

## [0.1.0] - 2026-10-26

The first version. It was never tagged or published on its own; it ships as part of 0.2.0.

### Added

- The Kurdish solar date in the GNOME top bar, with any strftime pattern, and a marker (dot, count or title, red on holidays) when today has events.
- A popup with the selected day in four calendars, a month of day cards, the day's events, quick actions and a credits line. It keeps the same size on every day.
- Day cards: the Kurdish day large, with the Gregorian (on by default), Persian and Islamic days as small numbers, in a row or in the corners.
- Five languages for the dates and the interface: Sorani, Kurmanji, English, Persian and Arabic, with right-to-left layouts. The other calendars can follow the main date, the interface, or their own language.
- Digits per language (Persian ۰۱۲, Sorani and Arabic ٠١٢, English and Kurmanji 012 by default), with overrides.
- Sorani ezafe (ی) per calendar, on for the Kurdish date by default; leading zero control; month and weekday name variants; Kurdish solar or Fall of Nineveh year numbering; Islamic day adjustment.
- Events: built-in Kurdish events, your own JSON files, and local or online .ics calendars with an offline cache and one-click national holiday calendars.
- Fonts per script: Manrope for left-to-right text; Vazirmatn, Estedad or Sahel for right-to-left text; any installed font or a font file.
- Preferences: General, Appearance, Formats (every token with live examples), Events, Converter, Guide and About pages; light, dark and system themes; settings export, import and reset.
- The `roj` command-line tool, with a man page, for GJS or Node.js.
- Packages: extensions.gnome.org bundle, `roj` and `gnome-shell-extension-roj` .deb packages, a source tarball and checksums.
- Engine: tsroj 1.0.6.

[Unreleased]: https://github.com/kanilabs/roj/compare/v0.6.1...HEAD
[0.6.1]: https://github.com/kanilabs/roj/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/kanilabs/roj/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/kanilabs/roj/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/kanilabs/roj/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/kanilabs/roj/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/kanilabs/roj/compare/v0.3.2...v0.4.0
[0.3.2]: https://github.com/kanilabs/roj/compare/v0.3.1...v0.3.2
[0.3.1]: https://github.com/kanilabs/roj/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/kanilabs/roj/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/kanilabs/roj/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/kanilabs/roj/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/kanilabs/roj/releases/tag/v0.2.0
[0.1.0]: https://github.com/kanilabs/roj/tree/4fe8b47
