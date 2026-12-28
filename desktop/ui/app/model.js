// SPDX-License-Identifier: GPL-3.0-or-later
// What the widgets compute, without the page: events, dates typed by hand and colours
// made from the system accent. Tested by tests/desktop.test.js.

/** The next `count` events from `today` on, soonest first: `[{jdn, days, event}]`. */
export function upcomingEvents(index, today, count, horizon = 366) {
    const found = [];
    for (let days = 0; days <= horizon && found.length < count; days++) {
        for (const event of index.eventsOn(today + days))
            found.push({jdn: today + days, days, event});
    }
    return found.slice(0, count);
}

/** A name for an event that stays the same between days, languages and restarts. */
export function eventKey(event) {
    const title = typeof event.title === 'string' ? event.title : Object.values(event.title)[0];
    return `${event.sourceId}/${event.id ?? [event.calendar, event.year ?? '', event.month, event.day, title].join('-')}`.slice(0, 300);
}

/** Every event of the coming year once, at its next day, soonest first. */
export function choosableEvents(index, today) {
    const seen = new Set();
    return upcomingEvents(index, today, Infinity).filter(({event}) => {
        const key = eventKey(event);
        return !seen.has(key) && seen.add(key);
    });
}

const YEARS_AHEAD = 9 * 366; // a leap day can be eight years away
const DEFAULT_ID = 'newroz';

/**
 * What a countdown shows, as `{jdn, days, event}`: the next day of the event
 * named `key`, the last one when it is over (`days` below 0), Newroz or else
 * the next event when none was chosen or it is gone. Null without events.
 */
export function countdownEvent(index, today, key) {
    const on = (jdn, matches) => {
        const event = index.eventsOn(jdn).find(matches);
        return event && {jdn, days: jdn - today, event};
    };
    if (key) {
        const matches = event => eventKey(event) === key;
        for (let days = 0; days <= YEARS_AHEAD; days++) {
            const found = on(today + days, matches) ?? (days <= 366 && on(today - days, e => e.year !== null && matches(e)));
            if (found)
                return found;
        }
    }
    const coming = upcomingEvents(index, today, Infinity);
    return coming.find(({event}) => event.id === DEFAULT_ID) ?? coming[0] ?? null;
}

/** The day of a typed date, its day moved into the month. Null when there is no such year or month. */
export function typedDate(engine, calendar, year, month, day) {
    try {
        return engine.toJdn(calendar, year, month, Math.min(Math.max(day, 1), engine.monthLength(calendar, year, month)));
    } catch {
        return null;
    }
}

const HEX = /^#[0-9a-f]{6}$/i;
const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = rgb => `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function luminance(rgb) {
    const [r, g, b] = rgb.map(v => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #rrggbb colours, 1 to 21. */
export function contrast(a, b) {
    const [hi, lo] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

const INK = '#000000'; // with white, one of the two always reaches 4.5:1
const PAPER = '#ffffff';

/**
 * Colours for an accent on a surface: `fill` is the accent as it is, `ink` the
 * readable text colour on it, `text` the accent moved towards black or white
 * until it reads on the surface. Null when `accent` is not a colour.
 */
export function accentColors(accent, surface, dark) {
    if (!HEX.test(accent ?? ''))
        return null;
    const fill = accent.toLowerCase();
    const ink = contrast(fill, INK) >= contrast(fill, PAPER) ? INK : PAPER;
    const from = parse(fill);
    const to = dark ? [255, 255, 255] : [0, 0, 0];
    let text = fill;
    for (let step = 0; step <= 20 && contrast(text, surface) < 4.5; step++)
        text = toHex(from.map((v, i) => v + (to[i] - v) * step / 20));
    return {fill, ink, text};
}

/**
 * `fn`, run for each call but never twice at a time, so that what the last call
 * reads is also what stays. Calls made while one is waiting share it.
 */
export function oneAtATime(fn) {
    let last = Promise.resolve();
    let waiting = null;
    return () => waiting ??= last = last.catch(() => {}).then(() => {
        waiting = null;
        return fn();
    });
}
