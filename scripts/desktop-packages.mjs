#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Build the desktop app and its packages for this system into dist/:
//   Windows   Roj-Windows-VERSION-x64-setup.exe, or -arm64- on a computer with an ARM processor
//   Linux     roj-desktop_VERSION_amd64.deb, Roj-Linux-VERSION-x86_64.AppImage
// With --older, also the same app as version 0.0.1 in build/desktop-older/, to test updating.
import {execSync} from 'node:child_process';
import {cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const {version} = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const bundles = join(root, 'desktop/src-tauri/target/release/bundle');
const run = (command, cwd = root) => execSync(command, {cwd, stdio: 'inherit'});
const tauri = 'npx --yes @tauri-apps/cli@2.13.1';

function collect(target, v) {
    mkdirSync(target, {recursive: true});
    const kinds = [
        ['nsis', '-setup.exe', `Roj-Windows-${v}-${process.arch}-setup.exe`],
        ['deb', '.deb', `roj-desktop_${v}_amd64.deb`],
        ['appimage', '.AppImage', `Roj-Linux-${v}-x86_64.AppImage`],
    ];
    for (const [folder, ending, name] of kinds) {
        let files = [];
        try { files = readdirSync(join(bundles, folder)).filter(f => f.endsWith(ending)); } catch { /* another system's package */ }
        for (const file of files) {
            cpSync(join(bundles, folder, file), join(target, name));
            console.log(join(target, name));
        }
    }
}

run('node scripts/build-desktop.mjs');
rmSync(bundles, {recursive: true, force: true});
run(`${tauri} build -- --locked`, join(root, 'desktop'));
collect(join(root, 'dist'), version);

if (process.argv.includes('--older')) {
    const config = join(root, 'build/desktop-older.json');
    writeFileSync(config, '{"version": "0.0.1"}\n');
    rmSync(bundles, {recursive: true, force: true});
    run(`${tauri} bundle --bundles ${process.platform === 'win32' ? 'nsis' : 'deb'} --config "${config}"`, join(root, 'desktop'));
    collect(join(root, 'build/desktop-older'), '0.0.1');
}
