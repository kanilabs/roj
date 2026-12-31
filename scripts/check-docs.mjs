#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Check that the docs and the website still say what the code says: the GNOME
// Shell versions, languages, Ubuntu releases of the PPA, bundled engine, steps
// of a release and folders. Each fact is read from where it is defined.
//
//     node scripts/check-docs.mjs          list what is out of date
//     node scripts/check-docs.mjs --fix    also correct the GNOME Shell versions
import {existsSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(join(root, file), 'utf8');
const list = (dir, ending) => existsSync(join(root, dir))
    ? readdirSync(join(root, dir)).filter(name => name.endsWith(ending)).map(name => `${dir}/${name}`) : [];
const problems = [];
const lines = (file, check) => read(file).split('\n').forEach((line, i) => {
    const problem = check(line);
    if (problem)
        problems.push(`${file}:${i + 1}: ${problem}`);
});

const guides = ['README.md', 'CONTRIBUTING.md', 'RELEASING.md', 'desktop/README.md'];
const pages = [...list('docs', '.html'), ...list('scripts/marketing', '.html'), 'browser/listing.txt'];
const workflows = list('.github/workflows', '.yml');

// Examples are written X.Y.Z, so no release makes them old. Two lines explain
// version numbers themselves.
for (const file of [...guides, ...pages, ...workflows, ...list('scripts', '.sh')]) {
    lines(file, line => {
        if (/keepachangelog\.com|\| (PATCH|MINOR|MAJOR) \|/.test(line))
            return null;
        const old = line.match(/(?:\bv|V=|release\/|hotfix\/|bump-version\.sh |[Vv]ersion |Roj )(\d+\.\d+\.\d+)\b/);
        return old && !/like 1\.2\.3|\(v1\.2\.3\)/.test(line) ? `${old[1]}: write X.Y.Z, or link to the latest release` : null;
    });
}

// GNOME Shell: "45 to 50" in text, "45%20to%2050" in the badge.
const shell = JSON.parse(read('extension/metadata.json'))['shell-version'].map(Number);
const [first, last] = [Math.min(...shell), Math.max(...shell)];
const range = /(GNOME(?: |%20)Shell(?: <b>|-| ))(\d+)( to |%20to%20)(\d+)/g;
for (const file of [...guides, ...pages]) {
    if (process.argv.includes('--fix')) {
        const text = read(file);
        const fixed = text.replace(range, (_, name, from, to) => `${name}${first}${to}${last}`);
        if (fixed !== text)
            writeFileSync(join(root, file), fixed);
    }
    lines(file, line => {
        if ([...line.matchAll(range)].some(m => Number(m[2]) !== first || Number(m[4]) !== last))
            return `GNOME Shell is ${first} to ${last} in extension/metadata.json (--fix corrects this)`;
        return /GNOME Shell \d+ (or newer|and newer|session)/.test(line) ? `write GNOME Shell ${first} to ${last}` : null;
    });
}
const devtools = JSON.parse(read('scripts/devtools/metadata.json'))['shell-version'];
if (devtools.join() !== shell.join())
    problems.push('scripts/devtools/metadata.json: shell-version differs from extension/metadata.json');

// Languages: English and one catalog for each other. The events map has its own.
const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const languages = words[list('extension/locale', '.js').filter(file => !file.endsWith('/index.js')).length + 1];
const onMap = words[Object.keys(Object.values(JSON.parse(read('docs/map/data/events.json')).places)[0].name).length];
for (const file of [...guides, ...pages, 'desktop/PLAN.md', 'scripts/build-browser.mjs']) {
    lines(file, line => {
        for (const m of line.matchAll(/\b(\w+) languages\b/gi)) {
            const expected = /map/i.test(line.slice(0, m.index)) ? onMap : languages;
            if (words.includes(m[1].toLowerCase()) && m[1].toLowerCase() !== expected)
                return `"${m[0]}" should be ${expected}`;
        }
        return null;
    });
}

// Ubuntu releases of the PPA: the upload script, the workflows and the website.
const series = read('scripts/ppa-upload.sh').match(/SERIES:-([a-z ]+)/)[1];
for (const file of workflows) {
    lines(file, line => {
        const other = line.match(/PPA_SERIES \|\| '([^']*)'/);
        return other && other[1] !== series ? `the PPA has ${series} in scripts/ppa-upload.sh` : null;
    });
}
const named = [...(read('docs/index.html').match(/For Ubuntu [^<]*apt keeps/)?.[0] ?? '').matchAll(/\((\w+)\)/g)].map(m => m[1]).join(' ');
if (named !== series)
    problems.push(`docs/index.html: the PPA has ${series} in scripts/ppa-upload.sh, the page names "${named}"`);

// The bundled engine and the version shown for it on the About page.
const engine = read('extension/lib/tsroj.js').match(/tsroj v([\d.]+)/)?.[1];
if (engine !== read('extension/lib/constants.js').match(/TSROJ_VERSION = '(.*)'/)[1])
    problems.push(`extension/lib/constants.js: TSROJ_VERSION should be ${engine}, run make vendor`);

// What a release does, and what each folder holds.
if (existsSync(join(root, '.github/workflows/release.yml'))) {
    const jobs = read('.github/workflows/release.yml').split(/^jobs:$/m)[1].matchAll(/^ {2}([\w-]+):$/gm);
    for (const [, job] of jobs) {
        if (!read('RELEASING.md').includes(`**${job}**`))
            problems.push(`RELEASING.md: "What the tag does" does not explain the job ${job}`);
    }
}
for (const name of readdirSync(root)) {
    if (!name.startsWith('.') && !['build', 'dist', 'node_modules', 'private'].includes(name) &&
        statSync(join(root, name)).isDirectory() &&
        // Git does not keep empty folders, so one left on a computer is not part of the repo.
        readdirSync(join(root, name)).length && !read('README.md').includes(`\`${name}/`))
        problems.push(`README.md: the table of folders does not have ${name}/`);
}

if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
}
console.log('docs match the code: ok');
