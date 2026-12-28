// SPDX-License-Identifier: GPL-3.0-or-later
// Run with: node --test tests/
// What the desktop widgets compute, and the messages the Rust side shows.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {accentColors, choosableEvents, contrast, countdownEvent, eventKey, oneAtATime, typedDate, upcomingEvents} from '../desktop/ui/app/model.js';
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

const included = parseEventsJson(readFileSync(new URL('../extension/data/events/kurdish.json', import.meta.url), 'utf8')).events;

function indexOf(engine, ...sources) {
    const index = new EventIndex(engine);
    index.setSources([{id: 'kurdish', events: included}, ...sources]);
    return index;
}

test('the included events always give eight upcoming ones', () => {
    const engine = new RojEngine({});
    const index = indexOf(engine);
    const today = engine.todayJdn();
    const found = upcomingEvents(index, today, 8);
    assert.equal(found.length, 8);
    assert.ok(found.every((e, i) => e.days >= (found[i - 1]?.days ?? 0) && e.jdn === today + e.days));
});

test('a countdown can count to every included event', () => {
    const engine = new RojEngine({});
    const index = indexOf(engine);
    const today = engine.toJdn('gregorian', 2026, 12, 17);
    const keys = choosableEvents(index, today).map(({event}) => eventKey(event));
    assert.equal(new Set(keys).size, keys.length);
    assert.deepEqual(new Set(keys), new Set(included.map(e => `kurdish/${e.id}`)));
    for (const key of keys)
        assert.equal(eventKey(countdownEvent(index, today, key).event), key);
});

test('a countdown finds the day, and Newroz when none is chosen', () => {
    const engine = new RojEngine({});
    const event = (year, month, day, title) => ({calendar: 'gregorian', year, month, day, title});
    const {events} = parseEventsJson(JSON.stringify({events: [
        event(2026, 12, 7, 'Past'), event(2028, 5, 1, 'Far'), {calendar: 'gregorian', month: 2, day: 29, title: 'Leap'}]}));
    const index = indexOf(engine, {id: 'mine', events});
    const today = engine.toJdn('gregorian', 2026, 12, 17);
    const on = (...date) => engine.toJdn('gregorian', ...date) - today;
    const days = title => countdownEvent(index, today, eventKey({...events.find(e => e.title === title || e.title.en === title), sourceId: 'mine'})).days;
    assert.equal(days('Past'), -10);
    assert.equal(days('Far'), on(2028, 5, 1));
    assert.equal(days('Leap'), on(2028, 2, 29));
    for (const key of [null, 'gone/event']) {
        const found = countdownEvent(index, today, key);
        assert.equal(found.event.id, 'newroz');
        assert.equal(found.days, on(2027, 3, 21));
    }
    assert.equal(countdownEvent({eventsOn: () => []}, today, null), null);
});

test('a typed date is kept inside its month', () => {
    const engine = new RojEngine({});
    const typed = (...date) => {
        const jdn = typedDate(engine, ...date);
        return jdn && engine.dateIn(date[0], jdn);
    };
    assert.deepEqual(typed('gregorian', 2027, 2, 31), [2027, 2, 28]);
    assert.deepEqual(typed('kurdish', 2726, 1, 0), [2726, 1, 1]);
    assert.equal(typed('gregorian', 2027, 13, 1), null);
    assert.equal(typed('gregorian', NaN, 1, 1), null);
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

test('a page that is told of a change while it reads ends with the newest settings', async () => {
    let language = 'ckb';
    let shown;
    const waits = [30, 1, 1];
    const load = oneAtATime(async () => {
        const read = language;
        await new Promise(done => setTimeout(done, waits.shift()));
        shown = read;
    });
    const first = load();
    await Promise.resolve().then(() => {});
    await Promise.resolve();
    language = 'en';
    const second = load();
    assert.equal(load(), second);
    await Promise.all([first, second]);
    assert.equal(shown, 'en');
    assert.equal(waits.length, 1);

    let calls = 0;
    const failing = oneAtATime(async () => {
        if (!calls++)
            throw new Error('no');
        return calls;
    });
    await assert.rejects(failing());
    assert.equal(await failing(), 2);
});
