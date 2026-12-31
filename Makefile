UUID     := roj@0xdolan.github.io
VERSION  := $(shell python3 -c 'import json;print(json.load(open("extension/metadata.json"))["version-name"])')
EXT_DIR  := $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
ZIP      := dist/$(UUID).shell-extension.zip
FILES    := $(shell cat scripts/extension-files)
JS_FILES := $(shell find extension scripts tests docs/calendar docs/map browser desktop/ui -name '*.js' -o -name '*.mjs')

# System-wide install (packages, tarball users): make install-system PREFIX=/usr
PREFIX   ?= /usr/local
DESTDIR  ?=
SHARE    := $(DESTDIR)$(PREFIX)/share
BINDIR   := $(DESTDIR)$(PREFIX)/bin
USER_BIN := $(HOME)/.local/bin
USER_CLI := $(HOME)/.local/share/roj/command

.PHONY: help test lint i18n schemas icons pack install uninstall dev-link install-system \
        dist deb calendars browser desktop desktop-test desktop-packages checksums release-assets release vendor web screenshots marketing images clean

help:
	@echo "Roj $(VERSION)"
	@echo
	@echo "  make install         install the extension and the roj command for your user"
	@echo "  make uninstall       remove both again"
	@echo "  make dev-link        use this checkout as the installed extension"
	@echo "  make install-system  install for every user (PREFIX=/usr/local, DESTDIR=)"
	@echo
	@echo "  make test            lint, translations and unit tests"
	@echo "  make pack            $(ZIP) for extensions.gnome.org"
	@echo "  make dist            dist/roj-$(VERSION).tar.gz source tarball"
	@echo "  make deb             dist/roj_*.deb and dist/gnome-shell-extension-roj_*.deb"
	@echo "  make browser         dist/roj-{chrome,firefox,safari}-$(VERSION).zip browser extensions"
	@echo "  make desktop         the desktop app with widgets (needs Rust, see desktop/README.md)"
	@echo "  make desktop-test    unit tests of the desktop app's Rust side"
	@echo "  make desktop-packages  its installer for this system in dist/"
	@echo "  make release-assets  all of the above plus SHA256SUMS"
	@echo "  make release V=X.Y.Z the whole git flow release: branch, bump, test, PR, tag, merge back"
	@echo
	@echo "  make i18n            list untranslated interface messages"
	@echo "  make vendor          update the bundled tsroj engine (TSROJ=latest|x.y.z)"
	@echo "  make web             rebuild the website calendar files from the extension"
	@echo "  make icons           regenerate the logo (SVG, PDF, AI, EPS, PNG) and icons"
	@echo "  make screenshots     capture screenshots in a sandboxed, headless GNOME Shell"
	@echo "  make marketing       render the banner and store images, and the browser store images"
	@echo "  make images          render the terminal shots and the roj-cli ads (docs/images/README.md)"

# Quality

test: lint i18n
	node --test tests/*.test.js
	GSETTINGS_BACKEND=memory gjs -m tests/config.gjs.js
	gjs -m extension/cli/roj.js --no-config convert 2026-06-26 --to kurdish | grep -qx 2726-04-05
	node scripts/build-web.mjs --check
	node scripts/build-browser.mjs --check
	node scripts/build-desktop.mjs

lint: schemas
	@for f in $(JS_FILES); do node --check "$$f" || exit 1; done
	@echo "syntax ok: $(words $(JS_FILES)) files"
	scripts/check-dashes.sh
	@! grep -rq 'St\.Clipboard' extension/ui || grep -qi '"description".*clipboard' extension/metadata.json \
	  || { echo "extensions.gnome.org: the description in metadata.json must mention the clipboard"; exit 1; }
	node scripts/check-kurdish.mjs
	node scripts/check-docs.mjs

i18n:
	node scripts/i18n-check.mjs

schemas:
	glib-compile-schemas --strict extension/schemas

# The desktop app (desktop/README.md)

desktop:
	node scripts/build-desktop.mjs
	cd desktop/src-tauri && cargo build --release --locked

desktop-test:
	node scripts/build-desktop.mjs
	cd desktop/src-tauri && cargo test --locked

desktop-packages:
	node scripts/desktop-packages.mjs

# Installing for your user

install: pack
	gnome-extensions install --force $(ZIP)
	glib-compile-schemas $(EXT_DIR)/schemas
	gnome-extensions enable $(UUID) || true
	# The extensions.gnome.org zip has no roj command, so it gets its own copy.
	command rm -rf $(USER_CLI) && install -d $(USER_CLI)
	cd extension && tar cf - cli lib locale data | tar xf - -C $(USER_CLI)
	@$(MAKE) --no-print-directory install-user-cli CLI_SCRIPT=$(USER_CLI)/cli/roj.js
	@echo
	@echo "Installed Roj $(VERSION). On Wayland, log out and back in once so GNOME Shell loads it."

install-user-cli:
	install -d $(USER_BIN) $(HOME)/.local/share/man/man1
	scripts/write-launcher.sh "$(CLI_SCRIPT)" $(USER_BIN)/roj
	install -m 644 man/roj.1 $(HOME)/.local/share/man/man1/roj.1
	@case ":$$PATH:" in *":$(USER_BIN):"*) echo "roj command: $(USER_BIN)/roj";; \
		*) echo "roj command: $(USER_BIN)/roj (add $(USER_BIN) to your PATH, or open a new terminal)";; esac

uninstall:
	gnome-extensions uninstall $(UUID) || true
	@if grep -q 'roj, the Kurdish calendar' $(USER_BIN)/roj 2>/dev/null; then command rm -f $(USER_BIN)/roj; fi
	command rm -f $(HOME)/.local/share/man/man1/roj.1
	command rm -rf $(USER_CLI)

dev-link: schemas
	mkdir -p $(dir $(EXT_DIR))
	ln -sfn $(CURDIR)/extension $(EXT_DIR)
	@$(MAKE) --no-print-directory install-user-cli CLI_SCRIPT=$(CURDIR)/extension/cli/roj.js
	@echo "Linked $(EXT_DIR) to extension/. Log out and in, then: gnome-extensions enable $(UUID)"

# Installing for every user

install-system:
	install -d $(SHARE)/gnome-shell/extensions/$(UUID) $(SHARE)/glib-2.0/schemas
	# No schemas/ in the extension: the schema goes system-wide, where it is compiled.
	cd extension && tar cf - --exclude='schemas' $(FILES) | tar xf - -C $(SHARE)/gnome-shell/extensions/$(UUID)
	install -m 644 extension/schemas/org.gnome.shell.extensions.roj.gschema.xml $(SHARE)/glib-2.0/schemas/
	install -d $(SHARE)/roj $(BINDIR) $(SHARE)/man/man1
	cd extension && tar cf - cli lib locale data | tar xf - -C $(SHARE)/roj
	scripts/write-launcher.sh $(PREFIX)/share/roj/cli/roj.js $(BINDIR)/roj
	install -m 644 man/roj.1 $(SHARE)/man/man1/roj.1
	@if [ -z "$(DESTDIR)" ]; then glib-compile-schemas $(SHARE)/glib-2.0/schemas; fi

# Release artifacts

pack:
	scripts/pack.sh

dist:
	mkdir -p dist
	git archive --format=tar.gz --prefix=roj-$(VERSION)/ -o dist/roj-$(VERSION).tar.gz HEAD
	@echo "dist/roj-$(VERSION).tar.gz (from the last commit)"

deb:
	scripts/build-deb.sh

calendars:
	mkdir -p dist
	cp docs/calendar/kurdish-events-*.ics dist/

checksums:
	cd dist && sha256sum *.zip *.xpi *.tar.gz *.deb *.ics > SHA256SUMS && cat SHA256SUMS

release-assets: test pack dist deb calendars browser checksums

# Maintenance

web:
	node scripts/build-web.mjs
	node scripts/build-browser.mjs --web

# The browser extension: build/browser/ and dist/roj-{chrome,firefox,safari}-VERSION.zip
browser:
	node scripts/build-browser.mjs

vendor:
	scripts/vendor-tsroj.sh $(or $(TSROJ),latest)
	$(MAKE) test

icons:
	python3 scripts/make-logo.py
	@for s in 16 32 48 64 128 256 512 1024; do \
		inkscape assets/logo.svg -o assets/logo-$$s.png -w $$s -h $$s >/dev/null 2>&1; done
	cp assets/logo-512.png assets/logo.png
	inkscape assets/logo.svg -o assets/logo.pdf >/dev/null 2>&1
	inkscape assets/logo.svg --export-type=eps --export-text-to-path -o assets/logo.eps >/dev/null 2>&1
	cp assets/logo.pdf assets/logo.ai
	inkscape extension/icons/roj-symbolic.svg -o assets/icon-symbolic-64.png -w 64 -h 64 >/dev/null 2>&1
	cp assets/logo.svg docs/images/logo.svg && cp assets/logo-256.png docs/images/logo-256.png
	mkdir -p docs/images/brand && cp assets/logo.svg assets/logo.pdf assets/logo.ai assets/logo.eps assets/logo-*.png docs/images/brand/
	convert assets/logo-16.png assets/logo-32.png assets/logo-48.png docs/favicon.ico
	scripts/make-browser-icons.sh

screenshots:
	scripts/screenshots.sh

marketing: browser
	scripts/marketing/render.sh
	node scripts/browser-shots.mjs
	mkdir -p docs/images/brand && cp docs/images/marketing/banner.png docs/images/brand/social-preview.png

images:
	python3 scripts/images/render.py

release:
	@test -n "$(V)" || { echo "usage: make release V=X.Y.Z"; exit 2; }
	scripts/release.sh $(V)

clean:
	command rm -rf build dist extension/schemas/gschemas.compiled
