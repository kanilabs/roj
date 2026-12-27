// SPDX-License-Identifier: GPL-3.0-or-later
// What the widgets compute, without the page: the next events, and colours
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
