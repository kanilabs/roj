<div align="center">
  <img src="assets/logo-256.png" alt="Roj logo" width="128">

# Roj

**The Kurdish solar calendar for Linux, Windows and your browser.**

ڕۆژ · Roj · *sun* and *day* in Kurdish

[![CI](https://github.com/kanilabs/roj/actions/workflows/ci.yml/badge.svg)](https://github.com/kanilabs/roj/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/kanilabs/roj)](https://github.com/kanilabs/roj/releases/latest)
[![GNOME Extensions](https://img.shields.io/badge/GNOME%20Extensions-Roj-4a86cf?logo=gnome&logoColor=white)](https://extensions.gnome.org/extension/11501/roj-kurdish-calendar/)
[![GNOME Shell 45 to 51](https://img.shields.io/badge/GNOME%20Shell-45%20to%2051-4a86cf)](#install)
[![Windows 10 and 11](https://img.shields.io/badge/Windows-10%20and%2011-0078d4)](#windows)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](LICENSE)

[Website](https://kanilabs.github.io/roj/) · [GNOME Extensions](https://extensions.gnome.org/extension/11501/roj-kurdish-calendar/) · [Live calendar](https://kanilabs.github.io/roj/calendar/) · [Events map](https://kanilabs.github.io/roj/map/) · [Guide](https://kanilabs.github.io/roj/guide.html) · [The name and the logo](docs/STORY.md) · [Releases](https://github.com/kanilabs/roj/releases) · [Changelog](CHANGELOG.md)

<img src="docs/images/marketing/banner.png" alt="Roj in Sorani and Kurmanji" width="100%">
</div>

Roj shows the Kurdish date in the GNOME top bar, and a full calendar when you click it. On Windows and Linux it puts [widgets on your desktop](#on-your-desktop), and it runs [in your browser](#in-your-browser) too. Every day shows the Kurdish day with the Gregorian, Persian and Islamic days beside it, in Sorani, Kurmanji, English, Persian or Arabic. A `roj` command gives the same answers in a terminal.

The name means both *sun* and *day* in Kurdish, and the logo joins a traditional *deq* tattoo with the sun of the Kurdistan flag. [Read the story and its sources](docs/STORY.md).

## Features

- **Five languages.** Dates and interface in Sorani, Kurmanji, English, Persian or Arabic, laid out right to left where needed. The other calendars can follow your language, the interface, or their own: Gregorian in English, Persian in Persian, Islamic in Arabic.
- **Four calendars in every day.** The Kurdish day is large; the Gregorian (on by default), Persian and Islamic days appear as small numbers of the same size, in a row or in the corners.
- **Written properly.** Sorani ezafe (ی), on for the Kurdish date by default and switchable per calendar. Each calendar keeps the digits of its own language: Persian ۰۱۲, Islamic ٠١٢, Gregorian 012, and the Kurdish date those of your language, unless you choose otherwise. Traditional month names.
- **On the web too.** [The live calendar](https://kanilabs.github.io/roj/calendar/) runs the same engine in any browser: the popup, every Kurdish day with its history, and a converter.
- **Widgets for Windows and Linux.** Today, a month, upcoming events, a countdown, a clock and a converter, in your system's colours, [always on top if you like](#on-your-desktop).
- **Events.** The Kurdish days are included. [The events map](https://kanilabs.github.io/roj/map/) shows what happened, where and the sources, in six languages, and you can [add them to Google Calendar or an iPhone](#kurdish-events-in-google-calendar-or-on-an-iphone) too. Add your own JSON events or any `.ics` calendar, local or online, with one-click public holidays for Iraq, Iran, Turkey, Syria and Germany. The top bar shows a dot, a count or the title when today has an event.
- **Fonts per script.** Manrope for left-to-right text; Vazirmatn, Estedad or Sahel for Arabic-script text; or any installed font or font file.
- **Your own patterns.** Every strftime token of [tsroj](https://www.npmjs.com/package/@0xdolan/tsroj) and [pyroj](https://pypi.org/project/pyroj/), with presets and live previews.
- **Converter, guide and About pages**, light, dark and system themes, settings export and import, and a popup that keeps the same size on every day.
- **`roj` on the command line**, with a man page, for GJS or Node.js.

<img src="docs/images/marketing/features.png" alt="Roj features" width="100%">

## Screenshots

| Sorani · Kurdistan Flag Day | Kurmanji · Newroz | Persian · own languages |
| --- | --- | --- |
| <img src="docs/images/popup/popup-ckb-dark.png" width="270"> | <img src="docs/images/popup/popup-kmr-newroz.png" width="270"> | <img src="docs/images/popup/popup-fa-native.png" width="270"> |

| All four calendars | Arabic | English · light |
| --- | --- | --- |
| <img src="docs/images/popup/popup-ckb-events.png" width="270"> | <img src="docs/images/popup/popup-ar.png" width="270"> | <img src="docs/images/popup/popup-en-light.png" width="270"> |

| Languages and digits | Appearance | Converter |
| --- | --- | --- |
| <img src="docs/images/screenshots/prefs-general.png" width="270"> | <img src="docs/images/screenshots/prefs-appearance.png" width="270"> | <img src="docs/images/screenshots/prefs-converter.png" width="270"> |

<img src="docs/images/screenshots/panel-markers.png" alt="Today's events in the top bar: a dot, a count, the title, and red on a holiday" width="100%">

| Windows · light | Windows · Sorani, dark |
| --- | --- |
| <img src="docs/images/desktop/windows-widgets.png" alt="Roj widgets on Windows, in English" width="410"> | <img src="docs/images/desktop/windows-widgets-dark-ckb.png" alt="Roj widgets on Windows, in Sorani" width="410"> |

Every screenshot comes from a real GNOME Shell session (`make screenshots`) or a real Windows desktop, on three fixed days with Kurdish events: 17 December 2026 (Kurdistan Flag Day), 22 January 2027 (the Republic of Kurdistan) and 21 March 2027 (Newroz).

## Guides

The [guide](https://kanilabs.github.io/roj/guide.html) explains everything with screenshots. Quick recipes:

- [Install Roj on Windows](https://kanilabs.github.io/roj/guide.html#desktop-windows) and [use its widgets](https://kanilabs.github.io/roj/guide.html#desktop-windows-use)
- [Show the dates in your language](https://kanilabs.github.io/roj/guide.html#howto-language)
- [Show the Persian and Islamic days on every card](https://kanilabs.github.io/roj/guide.html#howto-cards)
- [Add your country's public holidays](https://kanilabs.github.io/roj/guide.html#howto-holidays)
- [Change what the top bar shows](https://kanilabs.github.io/roj/guide.html#howto-topbar)
- [Convert a date](https://kanilabs.github.io/roj/guide.html#howto-convert)
- [Get the Kurdish days on your phone](#kurdish-events-in-google-calendar-or-on-an-iphone)

## Install

On Windows, go to [Windows](#windows); for a browser or a phone, to [In your browser](#in-your-browser). This part is for the GNOME extension.

The extension needs **GNOME Shell 45 to 51**, as in Ubuntu 24.04 and 26.04 or Debian 13; `gnome-shell --version` shows yours. Every method below except extensions.gnome.org also installs the `roj` command; there, add it with the `roj` package.

| Method | Commands | Updates |
| --- | --- | --- |
| [extensions.gnome.org](https://extensions.gnome.org/extension/11501/roj-kurdish-calendar/) | Switch it on at [its page](https://extensions.gnome.org/extension/11501/roj-kurdish-calendar/), or search for **Roj** in Extension Manager | Automatic |
| Ubuntu PPA | `sudo add-apt-repository ppa:0xdolan/roj`<br>`sudo apt install gnome-shell-extension-roj roj` | With apt |
| .deb (Debian, Ubuntu, Kali) | Download both from the [latest release](https://github.com/kanilabs/roj/releases/latest), then<br>`sudo apt install ./gnome-shell-extension-roj_*_all.deb ./roj_*_all.deb` | Manual |
| Tarball (any distribution) | `tar xzf roj-*.tar.gz && cd roj-*`<br>`make install` (your user) or `sudo make install-system PREFIX=/usr` | Manual |
| From source | `git clone https://github.com/kanilabs/roj.git && cd roj && make install` | `git pull && make install` |

On Wayland, log out and back in once after installing so GNOME Shell loads Roj. The `roj` command alone needs only GJS or Node.js: the `roj` .deb, or `node extension/cli/roj.js` from a checkout.

## In your browser

Roj also runs in Chrome, Edge, Firefox and Safari, with the same calendar, settings, events, converter and five languages as on GNOME. The toolbar button shows today's Kurdish day, with a dot or a count when today has an event, and its tooltip shows the date in your top-bar pattern. Settings backups move between GNOME and the browser.

| Browser | Install |
| --- | --- |
| Chrome, Edge, Brave, Opera | Not in the Chrome Web Store yet: download `roj-chrome-*.zip` from the [latest release](https://github.com/kanilabs/roj/releases/latest), see [the guide](https://kanilabs.github.io/roj/guide.html#browser-chrome) |
| Firefox (desktop and Android) | Firefox Add-ons: search for **Roj: Kurdish Calendar** |
| Safari on macOS | Download `Roj-Safari-macOS-*.zip` from the [latest release](https://github.com/kanilabs/roj/releases/latest), see [the guide](https://kanilabs.github.io/roj/guide.html#browser) |
| Any browser, phones too | [The web app](https://kanilabs.github.io/roj/app/): open it and choose **Install the app** to add it to your home screen; it works offline |

<img src="docs/images/browser/store-1-popup.png" alt="Roj in the browser toolbar" width="100%">

## On your desktop

A desktop app for Windows and Linux puts Roj on the desktop itself: Today, Month, Upcoming events, Countdown, Clock and Converter widgets in up to three sizes, in your system's light or dark style and accent colour. Each can stay **always on top** or below other windows, be see-through, and be locked in place.

| System | Install |
| --- | --- |
| Windows 10 and 11 | `Roj-Windows-*-setup.exe` from the [latest release](https://github.com/kanilabs/roj/releases/latest): see [Windows](#windows) |
| Ubuntu 22.04, Debian 12 and newer | `roj-desktop_*.deb` from the [latest release](https://github.com/kanilabs/roj/releases/latest), then `sudo apt install ./roj-desktop_*_amd64.deb` |
| Other Linux | `Roj-Linux-*.AppImage` from the [latest release](https://github.com/kanilabs/roj/releases/latest) |

### Windows

1. Download the installer from the [latest release](https://github.com/kanilabs/roj/releases/latest): `Roj-Windows-*-x64-setup.exe` for most computers, `Roj-Windows-*-arm64-setup.exe` for one with an ARM processor.
2. Open it. It is not signed yet, so Windows may say **Windows protected your PC**: choose **More info**, then **Run anyway**. To check the file first, compare `Get-FileHash` in PowerShell with `SHA256SUMS` on the release page.
3. Follow it with **Next** and **Install**, then **Finish**. It installs for your account only and needs no administrator.
4. Roj opens in Sorani. For another language, open **Settings** (ڕێکخستن): **Main date language** is the first choice.
5. On the **Widgets** page, choose **Add** beside a widget. Drag it into place, and right-click it for its size and **Always on top**. Turn on **Open at login** to have it every day.

To update, open the newer installer; to remove Roj, use **Settings, Apps** in Windows. [The guide for Windows](https://kanilabs.github.io/roj/guide.html#desktop-windows) shows every step with pictures.

| Always on top | Adding widgets |
| --- | --- |
| <img src="docs/images/desktop/windows-on-top.png" alt="A Today widget above a Notepad window" width="410"> | <img src="docs/images/desktop/windows-page.png" alt="The Widgets page on Windows" width="410"> |

[The guide](https://kanilabs.github.io/roj/guide.html#desktop) has the details, [desktop/README.md](desktop/README.md) shows how to build it, and [desktop/PLAN.md](desktop/PLAN.md) what comes next.

## How it works

The Kurdish calendar follows the sun: the year starts at Newroz, the March equinox. Months 1 to 6 have 31 days, months 7 to 11 have 30, and month 12 has 29, or 30 in a leap year; the same lengths as the Persian calendar. Only the year differs: **Kurdish year = Persian year + 1321**, or + 1233 when counting from the fall of Nineveh.

Every date goes through a Julian Day Number, so any calendar converts to any other:

| | 26 June 2026 |
| --- | --- |
| Gregorian | 2026-06-26 |
| Julian Day Number | 2461218 |
| Persian | 1405-04-05 · ۵ تیر ۱۴۰۵ |
| Kurdish | 2726-04-05 · ٥ی پووشپەڕی ٢٧٢٦ · 05 Tîrmeh 2726 |
| Islamic (tabular) | 1448-01-10 · ١٠ محرم ١٤٤٨ |

The engine is [tsroj](https://github.com/kanilabs/tsroj), copied unchanged into [`extension/lib/tsroj.js`](extension/lib/tsroj.js). It was chosen over pyroj because GNOME Shell runs JavaScript: it works inside the shell, with no Python process per redraw and nothing extra to install. The [guide](https://kanilabs.github.io/roj/guide.html) explains every setting, the patterns, fonts, events and the CLI.

## The roj command

```sh
roj                                   # today in all four calendars
roj cal --with g                      # this Kurdish month, with Gregorian days
roj convert 2026-06-26                # Gregorian to every calendar
roj convert 2726-01-01 --from kurdish --to gregorian
roj format "%A %d %B %Y" --locale kmr
roj -l fa --secondary native          # Persian, each calendar in its own language
roj events --month --file holidays.ics
roj ics --locale en > kurdish-events.ics  # events for Google or Apple Calendar
```

<img src="docs/images/marketing/cli.png" alt="roj in a terminal" width="100%">

| Today, in Sorani | A month, with Gregorian and Persian days | Newroz in every calendar |
| --- | --- | --- |
| <img src="docs/images/terminal/today-ckb.png" alt="roj -l ckb"> | <img src="docs/images/terminal/calendar.png" alt="roj cal --with g,p -l kmr"> | <img src="docs/images/terminal/convert.png" alt="roj convert 2027-03-21 -l en"> |

## Events

```json
{
  "name": { "ckb": "بۆنەکانی من", "kmr": "Bûyerên min" },
  "events": [
    { "calendar": "kurdish", "month": 1, "day": 1, "holiday": true,
      "title": { "ckb": "نەورۆز", "kmr": "Newroz", "en": "Newroz" } },
    { "calendar": "gregorian", "year": 2026, "month": 12, "day": 31,
      "time": "20:00", "title": "A one-off event" }
  ]
}
```

`calendar` is `kurdish`, `gregorian`, `persian` or `islamic`; leave out `year` for yearly events. Titles can be `ckb`, `kmr`, `en`, `fa` and `ar`. The included events are in [`extension/data/events/kurdish.json`](extension/data/events/kurdish.json); the full reference is in the [guide](https://kanilabs.github.io/roj/guide.html#events).

## Kurdish events in Google Calendar or on an iPhone

The included Kurdish events are also published as calendars, so you can see them on any phone or computer. The [live calendar page](https://kanilabs.github.io/roj/calendar/) has one-click buttons, the popup itself and every event with its history:

| Language | Subscribe (stays up to date) | Download |
| --- | --- | --- |
| Sorani | `https://kanilabs.github.io/roj/calendar/kurdish-events-ckb.ics` | [kurdish-events-ckb.ics](docs/calendar/kurdish-events-ckb.ics) |
| Kurmanji | `https://kanilabs.github.io/roj/calendar/kurdish-events-kmr.ics` | [kurdish-events-kmr.ics](docs/calendar/kurdish-events-kmr.ics) |
| English | `https://kanilabs.github.io/roj/calendar/kurdish-events-en.ics` | [kurdish-events-en.ics](docs/calendar/kurdish-events-en.ics) |

- **Google Calendar**: on a computer, open [Settings, Add calendar, From URL](https://calendar.google.com/calendar/r/settings/addbyurl), paste a link and choose **Add calendar**. It then shows on your phone too.
- **iPhone and iPad**: open **Settings, Apps, Calendar, Calendar Accounts, Add Account, Other, Add Subscribed Calendar**, paste a link and tap **Next**, then **Save**.
- **Mac**: in Calendar, choose **File, New Calendar Subscription**, paste a link.
- **Import once** instead: download a file, then use Google Calendar's **Settings, Import and export**, or open the file on an iPhone or Mac.

A subscription follows changes to the events; an imported copy does not. Newroz and the two Eids are listed from 2020 to 2060; Eid dates use the arithmetic Hijri calendar and can differ by a day or two from the sighting of the moon. `roj ics` writes the same file, plus any events of your own.

## Development

```sh
make test            # syntax, the no-dash rule, translations and unit tests
make dev-link        # use this checkout as your installed extension (and roj)
make i18n            # untranslated interface messages, per language
make screenshots     # real screenshots from a sandboxed, headless GNOME Shell
make web             # rebuild the website calendar files after editing the engine or events
make marketing       # banner, features, store, themes and terminal images
make images          # terminal shots and social media ads
make browser         # the extension for Chrome, Firefox and Safari
make desktop         # the desktop app for Windows and Linux (needs Rust)
make release-assets  # tests, then the packages above without the desktop app, and SHA256SUMS
```

| Path | What it holds |
| --- | --- |
| `extension/lib/` | The GNOME-free core: engine, events, ICS reader, fonts per script, translations |
| `extension/ui/` | The top-bar button and popup (St) |
| `extension/prefs/` | The settings window (GTK 4, libadwaita) |
| `extension/locale/` | Interface translations: Sorani, Kurmanji, Persian, Arabic |
| `extension/data/events/` | The included Kurdish events |
| `extension/cli/roj.js` | The `roj` command |
| `bin/`, `man/` | The `roj` launcher and its man page |
| `browser/` | The browser extension and the web app |
| `desktop/` | The desktop app: widgets for Windows and Linux |
| `debian/` | Packaging for the `roj` and `gnome-shell-extension-roj` packages |
| `scripts/` | Packaging, releases, screenshots, marketing images and the logo |
| `tests/` | Unit tests, and the checks of the desktop app |
| `assets/` | The logo and its sources |
| `docs/` | The website, the events map, the guide, the story and the Kurdish events calendars (GitHub Pages) |

Every image, its size and how it is made: [docs/images](docs/images/README.md).

Please read [CONTRIBUTING.md](CONTRIBUTING.md) first; it includes the project's rules, such as never using em or en dashes.

## Branches and releases

Roj follows git flow. Work happens on `feature/NAME` branches from `develop`, merged by pull request into `develop`. A release goes from `develop` to `main` on a `release/X.Y.Z` branch, also by pull request; `develop` can also go into `main` without a release, to update the website. `main` is what is released and what the website serves. Both branches are protected: no direct or force pushes, no deletion, and CI must pass. See rule 11 in [CONTRIBUTING.md](CONTRIBUTING.md).

Roj uses [Semantic Versioning](https://semver.org/) and keeps a [changelog](CHANGELOG.md). One command runs the whole release: the release branch, the version bump, the changelog, screenshots, tests, the pull request into `main` (merged once CI passes), the tag and the merge back into `develop`:

```sh
make release V=X.Y.Z
```

The tag then builds and publishes everything: the files on the [releases page](https://github.com/kanilabs/roj/releases/latest), and the uploads to the stores and the Ubuntu PPA that are set up. [RELEASING.md](RELEASING.md#what-the-tag-does) lists them and has the rules.

## Credits

- Calendar engine: [tsroj](https://github.com/kanilabs/tsroj), also available for Python as [pyroj](https://pypi.org/project/pyroj/).
- Fonts under the SIL Open Font License 1.1: [Manrope](https://github.com/sharanda/manrope), [Vazirmatn](https://github.com/rastikerdar/vazirmatn), [Estedad](https://github.com/aminabedi68/Estedad), [Sahel](https://github.com/rastikerdar/sahel-font).
- Story sources and image credits: [docs/STORY.md](docs/STORY.md).

## License

[GPL-3.0-or-later](LICENSE) © 0xdolan. The fonts keep their own licences ([`extension/fonts/licenses`](extension/fonts/licenses)).
