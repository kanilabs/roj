// SPDX-License-Identifier: GPL-3.0-or-later
// The events map: every Kurdish event is on it, complete in six languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';

import {ARTICLE_LANGUAGE, LANDS, LANGUAGES, PARTS, TEXTS, WIKIPEDIA} from '../docs/map/texts.js';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const kurdish = read('extension/data/events/kurdish.json').events;
const {places, events} = read('docs/map/data/events.json');
const geography = read('docs/map/data/geography.json');
const cities = read('docs/map/data/cities.json');
const LANGS = ['en', 'ckb', 'kmr', 'fa', 'ar', 'tr'];
// Holidays of the whole world or of every Muslim country have no place here.
const NOT_ON_MAP = ['gregorian-new-year', 'eid-al-fitr', 'eid-al-adha'];

const complete = (texts, where, langs = LANGS) =>
    langs.forEach(lang => assert.ok(texts[lang]?.trim?.(), `${where} has no ${lang}`));

test('the map has every Kurdish event and no other', () => {
    assert.deepEqual(Object.keys(events).sort(), kurdish.map(e => e.id).filter(id => !NOT_ON_MAP.includes(id)).sort());
});

test('every event is complete', () => {
    for (const e of kurdish.filter(k => events[k.id])) {
        const {place, part, kind, title, description, sources} = events[e.id];
        assert.ok(places[place], `${e.id}: unknown place ${place}`);
        assert.ok([...Object.keys(PARTS), 'outside', 'none'].includes(part), `${e.id}: part ${part}`);
        assert.ok(kind in TEXTS.en.kinds, `${e.id}: kind ${kind}`);
        complete({...e.title, ...title}, `${e.id} title`);
        complete({...e.description, ...description}, `${e.id} description`);
        assert.ok(sources.length, `${e.id} has no source`);
        for (const source of sources) {
            assert.ok(source.site === 'x' || source.site in ARTICLE_LANGUAGE, `${e.id}: site ${source.site}`);
            assert.ok(source.title, `${e.id}: a source has no title`);
            assert.match(new URL(source.url).protocol, /^https?:$/);
        }
    }
});

test('every place is used, named and on the map', () => {
    const used = new Set(Object.values(events).map(e => e.place));
    for (const [id, {at, name}] of Object.entries(places)) {
        assert.ok(used.has(id), `${id} is not used`);
        complete(name, id);
        if (at)
            assert.ok(Math.abs(at[0]) < 75 && Math.abs(at[1]) <= 180, `${id}: ${at}`);
    }
});

test('every picture exists and has its credit', () => {
    const images = Object.values(events).flatMap(e => e.image ?? []);
    for (const {file, by, license, page} of images) {
        assert.ok(by && license, `${file} has no credit`);
        assert.equal(new URL(page).hostname, 'commons.wikimedia.org');
    }
    assert.deepEqual([...new Set(images.map(i => i.file))].sort(), readdirSync(new URL('../docs/map/images/', import.meta.url)).sort());
});

test('the interface has the same texts in six languages', () => {
    const keys = (o, path = '') => Object.entries(o).flatMap(([k, v]) =>
        v && typeof v === 'object' ? keys(v, `${path}${k}.`) : [`${path}${k}:${typeof v}`]).sort();
    assert.deepEqual(LANGUAGES.map(([lang]) => lang).sort(), [...LANGS].sort());
    for (const lang of LANGS) {
        assert.deepEqual(keys(TEXTS[lang]), keys(TEXTS.en), lang);
        assert.ok(WIKIPEDIA[lang], lang);
    }
    Object.entries(ARTICLE_LANGUAGE).forEach(([site, names]) => complete(names, site));
    LANDS.forEach(land => complete(land.name, land.name.en));
});

test('the outlines have their four parts and named provinces', () => {
    geography.provinces.forEach(name => complete(name, name.en));
    assert.deepEqual(Object.keys(geography.borders).sort(), Object.keys(TEXTS.en.borders).sort());
    for (const [id, border] of Object.entries(geography.borders)) {
        for (const part of Object.keys(PARTS))
            assert.ok(border.parts[part] && border.shapes[part].length, `${id}: ${part}`);
        border.labels.forEach(({name}) => assert.ok(geography.provinces[name], `${id}: province ${name}`));
    }
});

test('every city is named in every language, once and in the region', () => {
    for (const {at: [lat, lon], name} of cities) {
        complete(name, name.en);
        assert.ok(lat > 30 && lat < 43 && lon > 34 && lon < 52, `${name.en}: ${lat}, ${lon}`);
    }
    assert.equal(new Set(cities.map(({name}) => name.en)).size, cities.length);
});
