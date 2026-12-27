// SPDX-License-Identifier: GPL-3.0-or-later
// Run with: node --test tests/
// What the desktop widgets compute, and the messages the Rust side shows.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {accentColors, contrast, upcomingEvents} from '../desktop/ui/app/model.js';
import {MENU_MESSAGES} from '../desktop/ui/app/messages.js';
import {RojEngine} from '../extension/lib/engine.js';
import {EventIndex, parseEventsJson} from '../extension/lib/events.js';

test('upcoming events come in order, from today on', () => {
    const days = new Map([[10, ['past']], [12, ['a', 'b']], [15, ['c']], [500, ['far']]]);
    const index = {eventsOn: jdn => days.get(jdn) ?? []};
    assert.deepEqual(upcomingEvents(index, 12, 8), [
        {jdn: 12, days: 0, event: 'a'}, {jdn: 12, days: 0, event: 'b'}, {jdn: 15, days: 3, event: 'c'}]);
    assert.equal(upcomingEvents(index, 12, 1).length, 1);
    assert.deepEqual(upcomingEvents(index, 16, 3, 30), []);
});

test('the included events always give eight upcoming ones', () => {
    const engine = new RojEngine({});
    const {events} = parseEventsJson(readFileSync(new URL('../extension/data/events/kurdish.json', import.meta.url), 'utf8'));
    const index = new EventIndex(engine);
    index.setSources([{id: 'kurdish', events}]);
    const today = engine.todayJdn();
    const found = upcomingEvents(index, today, 8);
    assert.equal(found.length, 8);
    assert.ok(found.every((e, i) => e.days >= (found[i - 1]?.days ?? 0) && e.jdn === today + e.days));
});

test('every accent is readable, light and dark', () => {
    const accents = ['#3584e4', '#2190a4', '#3a944a', '#c88800', '#ed5b00', '#e62d42', '#d56199', '#9141ac', '#6f8396',
        '#000000', '#ffffff', '#f5cd0e', '#0078d4', '#808080'];
    for (const accent of accents) {
        for (const [surface, dark] of [['#fbfbfc', false], ['#1d1d21', true]]) {
            const {fill, ink, text} = accentColors(accent, surface, dark);
            assert.equal(fill, accent);
            assert.ok(contrast(text, surface) >= 4.5, `${accent} text on ${surface}`);
            assert.ok(contrast(ink, fill) >= 4.5, `text on ${accent}`);
        }
    }
    assert.equal(contrast('#000000', '#ffffff'), 21);
    assert.equal(accentColors(null, '#ffffff', false), null);
    assert.equal(accentColors('red', '#ffffff', false), null);
});

test('the menus only use messages that are translated', () => {
    const rust = ['main', 'state'].map(f => readFileSync(new URL(`../desktop/src-tauri/src/${f}.rs`, import.meta.url), 'utf8')).join('\n');
    const used = [...rust.matchAll(/(?:\btext\(|\bitem\([^"]*"[^"]*", |=> )"([A-Z][^"]*)"/g)].map(m => m[1]);
    assert.ok(used.length >= 12);
    assert.deepEqual(used.filter(m => !MENU_MESSAGES.includes(m)), []);
});
