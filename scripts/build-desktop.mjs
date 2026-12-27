#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Put the pages of the desktop app together in build/desktop/: desktop/ui, the
// calendar and settings pages of browser/, and the GNOME-free parts of
// extension/. The Tauri app in desktop/src-tauri embeds that folder.
//
//   node scripts/build-desktop.mjs
import {mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, posix} from 'node:path';

import {ROOT, commonFiles, published, walk} from './browser-files.mjs';

const UI = join(ROOT, 'desktop/ui');
const OUT = join(ROOT, 'build/desktop');

const files = commonFiles();
const page = name => files.get(name).toString()
    .replace('<!--app-head-->', '<script type="module" src="app/feeds.js"></script>').replace(/<!--app-bar-->\r?\n?/, '');
files.set('calendar.html', page('popup.html').replace('class="roj-popup-page"', 'class="roj-app"'));
files.set('options.html', page('options.html').replace('href="popup.html"', 'href="./"'));
files.delete('popup.html');
for (const path of walk(UI)) {
    const name = published(UI, path);
    if (files.has(name))
        throw new Error(`desktop/ui/${name} would replace a file of browser/ or extension/`);
    files.set(name, readFileSync(path));
}
files.set('roj.css', `${files.get('roj.css')}\n${files.get('lists.css')}`);
files.delete('lists.css');

// The menus are drawn by the Rust side, which reads its few messages from here.
const {MENU_MESSAGES} = await import('../desktop/ui/app/messages.js');
const strings = {};
for (const lang of ['ckb', 'kmr', 'fa', 'ar']) {
    const {default: catalog} = await import(`../extension/locale/${lang}.js`);
    strings[lang] = Object.fromEntries(MENU_MESSAGES.map(m => [m, catalog[m] ?? m]));
}
files.set('menu.json', JSON.stringify(strings));

// A page that names a file the app does not carry would only fail when opened.
for (const [path, data] of files) {
    const names = path.endsWith('.js') ? data.toString().matchAll(/^(?:import|export)\b[^;]*?from '(\.[^']+)'/gm)
        : path.endsWith('.html') ? data.toString().matchAll(/(?:src|href)="([^"#:]+)[^"]*"/g) : [];
    for (const [, name] of names) {
        const target = posix.normalize(posix.join(posix.dirname(path), name));
        if (!files.has(target === './' ? 'index.html' : target))
            throw new Error(`${path} needs ${target}, which is not in the desktop app`);
    }
}

rmSync(OUT, {recursive: true, force: true});
for (const [path, data] of files) {
    const target = join(OUT, path);
    mkdirSync(dirname(target), {recursive: true});
    writeFileSync(target, data);
}
console.log(`build/desktop: ${files.size} files`);
