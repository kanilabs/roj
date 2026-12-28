# Images

Every image of Roj in one place. roj, [tsroj](https://github.com/kanilabs/tsroj) and [pyroj](https://github.com/kanilabs/pyroj) share one logo and one look: Roj is the app, and tsroj and pyroj are the libraries it is built on.

| Folder | What is in it | Sizes | Made by |
| --- | --- | --- | --- |
| [brand/](brand/) | The logo as vectors for any size: `logo.svg` (web), `logo.pdf` (print and most apps), `logo.ai` (Adobe Illustrator, PDF-compatible) and `logo.eps` (older print tools); as PNG `logo-16.png` to `logo-1024.png`; and `social-preview.png`, the GitHub social preview | vectors any size, PNG 16 to 1024 px square, preview 1280x640 | `make icons`, `make marketing` |
| [terminal/](terminal/) | The `roj` command, one shot per command, in English, Sorani and Kurmanji | 1400 px wide | `make images` |
| [screenshots/](screenshots/) | The top bar, the settings window and the day cards in a real GNOME Shell | as captured | `make screenshots` |
| [popup/](popup/) | The calendar popup in every language and theme | as captured | `make screenshots` |
| [browser/](browser/) | The browser extension, its options page and the store images | 1280x800 and others | `make marketing` |
| [desktop/](desktop/) | The desktop app: its widgets, menu, Widgets page and installer on Windows | as captured, whole screens cut to 1160x768 | the **Windows pictures** workflow |
| [marketing/](marketing/) | `banner.png` (README hero), `features.png`, `store.png`, `themes.png` and `cli.png` | 1280x640, 1600x1000 | `make marketing` |
| [ads/](ads/) | Social media ads: `roj-app-en-*` and `roj-app-ckb-*` show the web app, `roj-cli-*` the command | 1080x1080 (feed), 1080x1350 (portrait), 1080x1920 (story), 1200x675 (X and link cards) | `make images` for `roj-cli-*` |
| [story/](story/) | Pictures for the story page | as given | by hand |

`logo.svg` and `logo-256.png` at the top of this folder are the copies the website uses.

## Logo use

- Use the logo as it is: no recolouring, stretching or added effects. The master is `assets/logo.svg` (made by `scripts/make-logo.py`). For print, signs, video and anything large use a vector (`logo.svg`, `logo.pdf`, `logo.ai` or `logo.eps`); use a PNG only where a vector is not accepted, picking the size nearest what you need.
- Leave clear space around it of at least a quarter of its width.
- Brand colours: sun `#f5cd0e`, background `#111217`, Gregorian `#62a0ea`, Persian `#57e389`, Islamic `#c061cb`.
- Fonts: Manrope for Latin text and Vazirmatn for Kurdish (Sorani), both under the SIL Open Font License (see `extension/fonts/licenses/`).
- tsroj and pyroj copy the logo from here into their own `docs/images/brand/`. When it changes, copy it there too.

## Making the images again

Every picture of Roj is real output, never a mock-up, and "today" is pinned to 17 December 2026 (Kurdistan Flag Day) so the images do not change from day to day.

```sh
make icons        # the logo sizes (needs Inkscape)
make screenshots  # GNOME Shell screenshots (needs ImageMagick)
make marketing    # banner, features, store, themes, cli and browser images
make images       # terminal shots and the roj-cli ads
```

The Windows pictures come from the installer of the latest release on a real Windows desktop: run the **Windows pictures** workflow on GitHub, download the pictures from the run, look at each one and commit them to `desktop/`.

`make images` runs `scripts/images/render.py`, the same script tsroj and pyroj use, with the sessions in `scripts/images/config.json`. It needs Python 3 and Google Chrome or Chromium.
