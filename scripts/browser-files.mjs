// SPDX-License-Identifier: GPL-3.0-or-later
// The files the browser editions and the desktop app are made of: browser/ and
// the GNOME-free parts of extension/, by the path they are published at.
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {dirname, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SRC = join(ROOT, 'browser');
export const EXT = join(ROOT, 'extension');

// Files of extension/ the browser code imports, at the same paths.
const SHARED = [
    'lib/engine.js', 'lib/tsroj.js', 'lib/events.js', 'lib/ics.js', 'lib/i18n.js', 'lib/constants.js',
    'locale/ckb.js', 'locale/kmr.js', 'locale/fa.js', 'locale/ar.js',
    'data/events/kurdish.json',
];
const FONT_DIR = 'fonts';
const PAGES = ['popup.html', 'options.html', 'roj.css'];

export function walk(dir) {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
    });
}

/** A path as it is published, with forward slashes on Windows too. */
export const published = (base, path) => relative(base, path).replaceAll('\\', '/');

/** The common file set: published path to bytes. */
export function commonFiles() {
    const files = new Map();
    for (const page of PAGES)
        files.set(page, readFileSync(join(SRC, page)));
    for (const path of walk(join(SRC, 'app')))
        files.set(published(SRC, path), readFileSync(path));
    for (const path of walk(join(SRC, 'icons')))
        files.set(published(SRC, path), readFileSync(path));
    for (const file of SHARED)
        files.set(file, readFileSync(join(EXT, file)));
    for (const path of walk(join(EXT, FONT_DIR)))
        files.set(published(EXT, path), readFileSync(path));
    return files;
}
