# Releasing Roj

How versions are numbered, how changes are recorded, and what happens when a
release is tagged.

## Versions

Roj follows [Semantic Versioning](https://semver.org/): **MAJOR.MINOR.PATCH**.

| Change | Bump | Example |
| --- | --- | --- |
| A fix that changes nothing else | PATCH | 0.1.0 to 0.1.1 |
| A new feature, setting, language or event set | MINOR | 0.1.1 to 0.2.0 |
| A removed setting, a changed setting meaning or file format | MAJOR | 0.2.0 to 1.0.0 |

The version is written in these files, and `scripts/check-version.sh` fails when they disagree:
`extension/metadata.json` (`version-name`), `package.json`, `extension/lib/constants.js`,
`debian/changelog` and `man/roj.1`. `scripts/bump-version.sh` updates them all.

extensions.gnome.org numbers uploads itself (1, 2, 3 ...); users see `version-name`.

## Tags

- Every release has an annotated tag `vMAJOR.MINOR.PATCH` on `main`.
- A tag is never moved or reused. If a release is broken, fix it and release the next PATCH version.
- Packaging-only fixes for the PPA raise the Debian revision instead (`DEB_REVISION=2`, giving `X.Y.Z-2`).

## The changelog

Every user-visible change gets a line in [CHANGELOG.md](CHANGELOG.md) under **Unreleased**, in the same pull request as the change. Use the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) sections:

- **Added** for new features,
- **Changed** for changes in existing behaviour,
- **Deprecated** for features that will be removed,
- **Removed** for removed features,
- **Fixed** for bug fixes,
- **Security** for vulnerabilities.

Write for users, in plain words, one change per line. No dashes (see [CONTRIBUTING.md](CONTRIBUTING.md)). The release notes on GitHub are this section, copied automatically.

## Checking the desktop app on real computers

CI installs, updates and starts the desktop app on Ubuntu, Windows and Windows on ARM, but on one plain screen. Before a release that changes it, try the packages of the last `develop` run on a real Windows 11 and an Ubuntu computer:

```sh
gh run download "$(gh run list --workflow desktop.yml --branch develop --limit 1 --json databaseId --jq '.[0].databaseId')" --pattern 'desktop-installer-*'
```

- [ ] It installs over the last version and keeps the widgets. On Windows, the warning about the unsigned installer leaves a way to continue.
- [ ] The tray icon shows, and its menu works.
- [ ] A widget on top stays above a maximised window, one below stays behind, and neither covers a full-screen video by surprise.
- [ ] Two monitors: a widget keeps its place on the second one after a restart, and comes back when that monitor is unplugged.
- [ ] At 125% or 150% scaling, text is sharp and widgets keep their size when moved between monitors.
- [ ] After sleep and past midnight, the date and the clock are right.
- [ ] Open at login starts the widgets without opening the widgets page.
- [ ] Switching the system between light and dark, and changing its accent colour, changes the widgets.
- [ ] Narrator (Windows) and Orca (Ubuntu) read the date, the month and the buttons in a language they speak.
- [ ] Uninstalling removes the program and open at login.

## Cutting a release

`main` and `develop` are protected (see [Branch protection](#branch-protection)), so a release travels as pull requests. One command runs the whole flow, from a clean checkout with the changes already under **Unreleased** in CHANGELOG.md:

```sh
make release V=X.Y.Z
```

`scripts/release.sh` stops at the first failure, so nothing merges unless the tests and CI pass:

1. Creates `release/X.Y.Z` from an up-to-date `develop`.
2. Runs `scripts/bump-version.sh X.Y.Z`: every version string, the Unreleased lines moved under `[X.Y.Z]`, the changelog compare links, and the website's engine copy.
3. Runs `make screenshots marketing`, because the images show the version (`SKIP_IMAGES=1` skips them).
4. Runs `make test` and `make release-assets`.
5. Commits "Release X.Y.Z", pushes, and opens a pull request into `main` with the changelog section as its description. GitHub merges it by itself once the required checks pass (auto-merge).
6. Tags the merge commit `vX.Y.Z`, pushes the tag and waits for the Release workflow.
7. Opens a pull request from `main` back into `develop` and waits for GitHub to merge it.

Choose the version by the table above. A hotfix works the same way by hand: `hotfix/X.Y.Z` from `main`, a pull request into `main`, the tag, then `main` back into `develop`.

### Feature branches

Every change starts on `feature/NAME` from `develop`. When `make test` passes, push it and let GitHub merge the pull request once CI is green:

```sh
gh pr create --base develop --fill
gh pr merge --merge --auto
```

GitHub waits for **test** and **desktop-checks**. The second builds the desktop app only when something the app uses changed, and passes at once otherwise.

## What the tag does

The **Release** workflow (`.github/workflows/release.yml`) runs on the tag. A pull request that changes the workflow rehearses it: the same files are built and collected, and nothing is published.

1. **build**: checks that the tag matches every version string, runs `make release-assets` (tests, then the extension zip, the source tarball, both .deb packages and `SHA256SUMS`) and writes the release notes from the changelog.
2. **safari** and **desktop**: build the Safari app, and the Windows and Linux desktop packages (`desktop.yml`, which also installs and starts them). When one fails, the release goes out without its files.
3. **github-release**: publishes the GitHub release with all those files and their checksums in `SHA256SUMS`.
4. **extensions-gnome-org**: uploads the zip to extensions.gnome.org. GNOME reviews every version; users get it after approval, which can take weeks. A newer upload makes GNOME reject the version still waiting and starts again at the end of the queue, so this step uploads nothing while one waits. After the review, upload the latest release with `gh workflow run publish.yml -f action=upload-ego -f tag=vX.Y.Z`. If the waiting version must not go out, `action=replace-ego` replaces it.
5. **chrome-web-store**: uploads `roj-chrome-VERSION.zip` to the Chrome Web Store and submits it for review (`scripts/cws-upload.sh`).
6. **firefox-add-ons**: uploads `roj-firefox-VERSION.zip` to Firefox Add-ons (`scripts/amo-upload.sh`), then replaces the listing's text (`browser/listing.txt`) and pictures (`docs/images/browser/store-*.png`). For a version that is already released: `gh workflow run publish.yml -f action=upload-amo -f tag=vX.Y.Z`.
7. **launchpad-ppa**: uploads signed source packages to the PPA, where Launchpad builds the packages for apt.

Steps 4 to 7 skip themselves when they are not set up, so a release always works.

| Channel | Users get it |
| --- | --- |
| GitHub release | As soon as the workflow finishes |
| extensions.gnome.org | After GNOME's review |
| Chrome Web Store | After Google's review |
| Firefox Add-ons | Once Mozilla publishes it |
| Ubuntu PPA | After Launchpad builds it, usually within an hour |

## After the release

- `node scripts/winget.mjs` writes the winget manifests of the published release into `build/winget/`. Submit that folder to [microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs) as a pull request.
- Check the GitHub release page, the review queue on extensions.gnome.org, the Chrome Web Store dashboard, the versions on Firefox Add-ons and the PPA's build page.
- Add an empty `## [Unreleased]` heading back to the top of CHANGELOG.md if the bump moved it.

## Branch protection

Both long-lived branches have a repository ruleset (Settings, Rules, Rulesets):

| Branch | Rules |
| --- | --- |
| `main` | No deletion, no force push, changes only by pull request merged with a merge commit, the **test** and **gitflow** checks must pass, the branch must be up to date first |
| `develop` | No deletion, no force push, changes only by pull request, the **test** and **desktop-checks** checks must pass |
| tags `v*` | No deletion, no moving: a released tag is final |

**gitflow** is a job in `.github/workflows/ci.yml`: it lets only `develop`, `release/*` and `hotfix/*` merge into `main`. No review is required, because a maintainer can never approve their own pull request; green checks are the gate. To change a rule, edit the ruleset on GitHub and update this table in the same change.

## Engine updates

`.github/workflows/tsroj-update.yml` checks npm every Monday. When `@0xdolan/tsroj` has a new version, it vendors it on `feature/tsroj-X.Y.Z` from `develop`, runs the tests and opens a pull request into `develop`, or an issue with a link to open it when GitHub does not let workflows open pull requests. Merge it, add a changelog line under **Changed** ("Engine: tsroj X.Y.Z"), and release as usual.
