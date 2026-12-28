// SPDX-License-Identifier: GPL-3.0-or-later
// One desktop widget: widget.html?id=... in a window of its own. Its type and
// size come from the app, its dates, events and look from Roj's settings.

import {CALENDARS, RojEngine, SECONDARY_CALENDARS, pinClock, weekdayOf} from '../lib/engine.js';
import {N_, localizedText, translator} from '../lib/i18n.js';
import {engineOptions, loadSettings, uiLanguage} from './settings.js';
import {loadEvents} from './sources.js';
import {applyLook} from './look.js';
import {onStoreChanged} from './store.js';
import {esc, icon} from './ui.js';
import {accentColors, countdownEvent, oneAtATime, typedDate, upcomingEvents} from './model.js';
import {KEYS_HELP, KIND_NAMES} from './messages.js';
import {appState, call, onAppChanged, reportLook} from './shell.js';
import './feeds.js';

const CALENDAR_NAMES = {kurdish: N_('Kurdish'), gregorian: N_('Gregorian'), persian: N_('Persian'), islamic: N_('Islamic')};
const UPCOMING_ROWS = {small: 1, medium: 3, large: 8};
const DEFAULT_EVENT_COLOR = '#F5CD0E'; // the included Kurdish events: they take the accent

const params = new URLSearchParams(location.search);
const id = params.get('id');
if (params.get('now'))
    pinClock(params.get('now'));

const root = document.getElementById('widget');
const say = text => {
    document.getElementById('say').textContent = text;
};
const systemDark = matchMedia('(prefers-color-scheme: dark)');
let app;
let widget;
let settings;
let engine;
let _;
let index = null;
let today;
let selected;
let view; // [year, month] of the month widget
const converter = {calendar: 'gregorian', jdn: null};

const weekend = () => new Set(settings['weekend-days']);
const eventsOn = jdn => settings['events-enabled'] && index ? index.eventsOn(jdn) : [];
const title = event => localizedText(event.title, settings.locale);

function formatted(jdn, cal, format) {
    const r = engine.tryFormat(jdn, cal, format);
    return r.ok ? r.text : '⚠';
}

function dot(event) {
    const own = event.color && event.color.toUpperCase() !== DEFAULT_EVENT_COLOR;
    return `<span class="roj-event-dot"${own ? ` style="background:${esc(event.color)}"` : ''}></span>`;
}

// Colours
function applyAccent() {
    const dark = settings.theme === 'dark' || (settings.theme !== 'light' && systemDark.matches);
    const style = document.documentElement.style;
    const names = ['--w-fill', '--w-ink', '--p-dot', '--p-selected', '--p-events-title', '--p-link', '--p-title'];
    names.forEach(n => style.removeProperty(n));
    if (app.colors !== 'system')
        return;
    const surface = getComputedStyle(document.documentElement).getPropertyValue('--p-surface').trim();
    const colors = accentColors(app.accent, surface, dark);
    if (!colors)
        return;
    const values = [colors.fill, colors.ink, colors.text, colors.text, colors.text, colors.text];
    if (dark)
        values.push(colors.text); // the popup's title is only coloured in dark
    values.forEach((v, i) => style.setProperty(names[i], v));
}

// Parts

/** The other calendars. The weekday stands beside them already, so it is left out. */
function dates(jdn) {
    const shown = SECONDARY_CALENDARS.filter(cal => settings[`header-show-${cal}`]);
    return `<div class="w-dates">${shown.map(cal => `
        <div class="w-date"><span class="roj-chip roj-chip-${cal}">${esc(_(CALENDAR_NAMES[cal]))}</span>
        <bdi>${esc(formatted(jdn, cal, settings[`header-format-${cal}`].replace(/^%[Aa][,،]?\s+(?=.)/, '')))}</bdi></div>`).join('')}</div>`;
}

/** One short line for each calendar: its name and its date. */
function dateLines(jdn, calendars) {
    return calendars.map(cal => `<div class="w-line"><span class="roj-chip roj-chip-${cal}">${esc(_(CALENDAR_NAMES[cal]))}</span>
        <bdi>${esc(engine.format(jdn, cal, '%-d %B %Y'))}</bdi></div>`).join('');
}

function eventList(events, limit) {
    if (!events.length)
        return `<div class="roj-event-empty">${esc(_('No events on this day'))}</div>`;
    const shown = events.length > limit ? limit - 1 : events.length;
    return events.slice(0, shown).map(ev => `
        <div class="roj-event">${dot(ev)}<span class="roj-event-title w-clip" title="${esc(title(ev))}">${esc(ev.time ? `${ev.time} · ${title(ev)}` : title(ev))}</span>
        ${ev.holiday ? `<span class="roj-event-badge">${esc(_('Holiday'))}</span>` : ''}</div>`).join('') +
        (events.length > shown ? `<div class="roj-event-more">${esc(_('+{count} more', {count: engine.number(events.length - shown)}))}</div>` : '');
}

function daysAway(days) {
    return days === 0 ? _('Today') : days === 1 ? _('Tomorrow') : _('In {n} days', {n: engine.number(days, 'kurdish')});
}

// Widgets
function drawToday() {
    const events = eventsOn(today);
    const off = weekend().has(weekdayOf(today)) || (settings['highlight-holidays'] && events.some(e => e.holiday));
    const dots = settings['show-event-dots'] && events.length ? `<div class="w-dots">${events.slice(0, 4).map(dot).join('')}</div>` : '';
    const face = `<div class="w-face${off ? ' w-off' : ''}">
        <div class="w-weekday">${esc(engine.format(today, 'kurdish', '%A'))}</div>
        <div class="w-day">${esc(engine.format(today, 'kurdish', '%-d'))}</div>
        <div class="w-name">${esc(engine.format(today, 'kurdish', '%B %Y'))}</div>${widget.size === 'large' ? '' : dots}</div>`;
    if (widget.size === 'small')
        return face;
    const row = `<div class="w-row">${face}${dates(today)}</div>`;
    if (widget.size === 'medium')
        return row;
    return `${row}<section class="roj-events w-fill"><div class="roj-events-title">${esc(_('Today’s events'))}</div>${eventList(events, 4)}</section>`;
}

function drawMonth() {
    const grid = engine.monthGrid(...view);
    const small = widget.size === 'small';
    const subs = small ? [] : SECONDARY_CALENDARS.filter(cal => settings[`card-show-${cal}`]);
    const days = weekend();
    const [back, forward] = engine.isRtl ? ['next', 'prev'] : ['prev', 'next'];
    const inView = grid.weeks.flat().some(cell => cell.jdn === selected);
    const cells = grid.weeks.flat().map(cell => {
        const events = eventsOn(cell.jdn);
        const marked = settings['highlight-holidays'] && events.some(e => e.holiday);
        const cls = ['roj-day', !cell.inMonth && 'roj-day-outside', cell.jdn === today && 'roj-day-today',
            cell.jdn === selected && cell.jdn !== today && widget.size === 'large' && 'roj-day-selected',
            days.has(cell.weekday) && 'roj-day-weekend', marked && 'roj-day-holiday', subs.length && 'roj-day-has-sub'].filter(Boolean).join(' ');
        const names = events.map(title).join(', ');
        const label = engine.format(cell.jdn, 'kurdish', '%A %d %B %Y') + (marked ? `, ${_('Holiday')}` : '') + (names ? `, ${names}` : '');
        // One stop for the Tab key; the arrow keys go from day to day.
        const stop = cell.jdn === (inView ? selected : grid.first) ? 0 : -1;
        return `<button type="button" class="${cls}" data-jdn="${cell.jdn}" tabindex="${stop}"${cell.jdn === today ? ' aria-current="date"' : ''} aria-label="${esc(label)}" title="${esc(names)}">` +
            (settings['show-event-dots'] && events.length ? '<span class="roj-day-dot"></span>' : '') +
            `<span class="roj-day-number">${engine.number(cell.dates.kurdish[2], 'kurdish')}</span>` +
            (subs.length ? `<span class="roj-day-secondary">${subs.map(cal => `<span class="roj-sub roj-sub-${cal}">${engine.number(cell.dates[cal][2], cal)}</span>`).join('')}</span>` : '') +
            '</button>';
    }).join('');
    return `<div class="w-nav">
            <button type="button" class="w-title" data-do="today" title="${esc(_('Today'))}">${esc(engine.format(grid.first, 'kurdish', '%B %Y'))}</button>
            <button type="button" class="roj-icon-button" data-do="back" aria-label="${esc(_('Previous month'))}">${icon(back)}</button>
            <button type="button" class="roj-icon-button" data-do="forward" aria-label="${esc(_('Next month'))}">${icon(forward)}</button>
        </div>
        <div class="roj-weekdays">${engine.weekdayNames('%a').map(({jsDay, name}) => `<span class="roj-weekday${days.has(jsDay) ? ' roj-weekday-weekend' : ''}">${esc(name)}</span>`).join('')}</div>
        <div class="roj-grid">${cells}</div>
        ${widget.size === 'large' ? `<section class="roj-events w-fill"><div class="roj-events-title">${esc(formatted(selected, 'kurdish', settings['header-format-kurdish']))}</div>${eventList(eventsOn(selected), 3)}</section>` : ''}`;
}

function drawUpcoming() {
    const heading = `<div class="w-heading">${esc(_(KIND_NAMES.upcoming))}</div>`;
    const found = settings['events-enabled'] && index ? upcomingEvents(index, today, UPCOMING_ROWS[widget.size]) : [];
    if (!found.length)
        return `${heading}<div class="roj-event-empty">${esc(_('No upcoming events'))}</div>`;
    if (widget.size === 'small') {
        const [{jdn, days, event}] = found;
        return `<div class="w-next"><div class="w-heading">${esc(daysAway(days))}</div>
            <div class="w-next-title" title="${esc(title(event))}">${esc(title(event))}</div>
            <div class="w-when${event.holiday ? ' w-off' : ''}">${esc(engine.format(jdn, 'kurdish', '%-d %B'))}</div></div>`;
    }
    return `${heading}<div class="w-list">${found.map(({jdn, days, event}) => `
        <div class="w-item"><div class="w-tile${event.holiday ? ' w-off' : ''}"><b>${esc(engine.format(jdn, 'kurdish', '%-d'))}</b><span>${esc(engine.format(jdn, 'kurdish', '%B'))}</span></div>
        <div class="w-item-text"><div class="w-item-title" title="${esc(title(event))}">${esc(title(event))}</div><div class="w-when">${esc(daysAway(days))}</div></div></div>`).join('')}</div>`;
}

function drawCountdown() {
    const found = settings['events-enabled'] && index ? countdownEvent(index, today, widget.event) : null;
    if (!found)
        return `<div class="w-heading">${esc(_(KIND_NAMES.countdown))}</div><div class="roj-event-empty">${esc(_('No upcoming events'))}</div>`;
    const {jdn, days, event} = found;
    const near = days === 0 || days === 1;
    const count = `<div class="w-count${near ? ' w-near' : ''}${event.holiday ? ' w-off' : ''}">
        <b>${esc(near ? daysAway(days) : engine.number(Math.abs(days), 'kurdish'))}</b>
        ${near ? '' : `<span>${esc(days < 0 ? _('days ago') : _('days left'))}</span>`}</div>`;
    const name = `<div class="w-count-title" title="${esc(title(event))}">${esc(title(event))}</div>`;
    if (widget.size === 'small')
        return `<div class="w-face">${count}${name}</div>`;
    const row = `<div class="w-row"><div class="w-face">${count}</div><div class="w-dates">${name}<div class="w-lines">${dateLines(jdn, CALENDARS)}</div></div></div>`;
    if (widget.size === 'medium')
        return row;
    // Sources are links, which do not belong on the desktop; the calendar shows them.
    const history = (localizedText(event.description, settings.locale) ?? '').split('\n').filter(line => !/https?:/.test(line)).join('\n').trim();
    return `${row}<section class="roj-events w-fill"><div class="roj-events-title">${esc(_('History'))}</div>
        <div class="w-history" tabindex="0">${esc(history || _('Nothing is written about this event'))}</div></section>`;
}

const twelveHours = new Intl.DateTimeFormat([], {hour: 'numeric'}).resolvedOptions().hour12;

function timeHtml() {
    const now = RojEngine.clock();
    const part = pattern => esc(engine.format(today, 'kurdish', pattern, {hour: now.getHours(), minute: now.getMinutes(), second: 0}));
    return `<bdi>${part(twelveHours ? '%I:%M' : '%H:%M')}</bdi>${twelveHours ? `<small>${part('%p')}</small>` : ''}`;
}

function drawClock() {
    const time = `<div class="w-time" id="time">${timeHtml()}</div>`;
    const weekday = `<div class="w-weekday">${esc(engine.format(today, 'kurdish', '%A'))}</div>`;
    const date = `<div class="w-name">${esc(engine.format(today, 'kurdish', '%-d %B %Y'))}</div>`;
    if (widget.size === 'small')
        return `<div class="w-face">${time}${weekday}${date}</div>`;
    const days = weekend();
    const week = engine.monthGrid(...engine.dateIn('kurdish', today).slice(0, 2)).weeks.find(w => w.some(cell => cell.jdn === today));
    const names = engine.weekdayNames('%a');
    return `<div class="w-now">${time}<div class="w-now-date">${weekday}${date}</div></div>
        <div class="w-week">${week.map((cell, i) => `<div class="w-week-day${cell.jdn === today ? ' w-is-today' : ''}${days.has(cell.weekday) ? ' w-off' : ''}">
            <span>${esc(names[i].name)}</span><b>${engine.number(cell.dates.kurdish[2], 'kurdish')}</b></div>`).join('')}</div>`;
}

function drawConverter() {
    const {calendar} = converter;
    const jdn = converter.jdn ?? today;
    const [year, month, day] = engine.dateIn(calendar, jdn);
    const choice = (value, name, chosen) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${esc(name)}</option>`;
    const days = jdn - today;
    const away = days < 0 ? _('{n} days ago', {n: engine.number(-days, 'kurdish')}) : daysAway(days);
    return `<div class="w-convert">
            <select data-part="calendar" aria-label="${esc(_('Calendar'))}">${CALENDARS.map(cal => choice(cal, _(CALENDAR_NAMES[cal]), calendar)).join('')}</select>
            <button type="button" class="w-button" data-do="now">${esc(_('Today'))}</button></div>
        <div class="w-convert">
            <input type="number" data-part="day" min="1" max="${engine.monthLength(calendar, year, month)}" value="${day}" aria-label="${esc(_('Day'))}">
            <select data-part="month" aria-label="${esc(_('Month'))}">${engine.monthNames(calendar).map((name, i) => choice(i + 1, name, month)).join('')}</select>
            <input type="number" data-part="year" min="1" max="9999" value="${year}" aria-label="${esc(_('Year'))}"></div>
        <div class="w-result"><b>${esc(engine.format(jdn, 'kurdish', '%A'))}</b><span>${esc(away)}</span></div>
        <div class="w-lines">${dateLines(jdn, CALENDARS)}</div>`;
}

const DRAW = {today: drawToday, month: drawMonth, upcoming: drawUpcoming, countdown: drawCountdown, clock: drawClock, converter: drawConverter};

/** Finds the button or field again after everything is drawn anew. */
function focused() {
    const el = document.activeElement;
    const key = root.contains(el) && ['jdn', 'do', 'part'].find(name => el.dataset[name]);
    return key && `[data-${key}="${el.dataset[key]}"]`;
}

function draw(focus = focused()) {
    root.dir = engine.isRtl ? 'rtl' : 'ltr';
    root.lang = settings.locale;
    root.className = `roj-popup w w-${widget.kind} w-${widget.size}`;
    root.dataset.layout = settings['card-layout'];
    root.style.setProperty('--w-solid', `${widget.opacity}%`);
    document.documentElement.lang = uiLanguage(settings);
    applyAccent();
    root.setAttribute('aria-label', _(KIND_NAMES[widget.kind]));
    document.getElementById('keys').textContent = _(KEYS_HELP);
    root.innerHTML = `${DRAW[widget.kind]()}<button type="button" class="w-menu" data-do="menu" aria-label="${esc(_('Widget menu'))}" title="${esc(_('Widget menu'))}">${icon('list')}</button>`;
    if (focus)
        root.querySelector(focus)?.focus({preventScroll: true});
}

const openMenu = (x, y) => call('widget_menu', {x, y});

const ACTIONS = {
    today: () => {
        selected = today;
        view = engine.dateIn('kurdish', today).slice(0, 2);
    },
    back: () => shift(-1),
    forward: () => shift(1),
    now: () => {
        converter.jdn = null;
    },
};

function shift(months) {
    view = RojEngine.shiftMonth(view[0], view[1], months);
    say(engine.format(engine.toJdn('kurdish', ...view, 1), 'kurdish', '%B %Y'));
}

root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button)
        return;
    if (button.dataset.do === 'menu') {
        const {left, bottom} = button.getBoundingClientRect();
        openMenu(left, bottom);
        return;
    }
    if (button.dataset.jdn)
        selected = Number(button.dataset.jdn);
    else
        ACTIONS[button.dataset.do]?.();
    draw(button.dataset.jdn ? `[data-jdn="${selected}"]` : `[data-do="${button.dataset.do}"]`);
});

const ARROWS = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
const STEP = 8; // logical pixels; one with Shift

function moveDay(event) {
    const [x, y] = ARROWS[event.key] ?? [];
    const from = Number(event.target.dataset.jdn);
    let to;
    if (ARROWS[event.key]) {
        to = from + 7 * y + (engine.isRtl ? -x : x);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
        const [year, month, day] = engine.dateIn('kurdish', from);
        const next = RojEngine.shiftMonth(year, month, event.key === 'PageUp' ? -1 : 1);
        to = engine.toJdn('kurdish', ...next, Math.min(day, engine.monthLength('kurdish', ...next)));
    } else if (event.key === 'Home') {
        to = today;
    } else {
        return;
    }
    event.preventDefault();
    selected = to;
    view = engine.dateIn('kurdish', to).slice(0, 2);
    draw(`[data-jdn="${to}"]`);
}

root.addEventListener('keydown', event => {
    if (event.ctrlKey && ARROWS[event.key] && !inField(event)) {
        event.preventDefault();
        const step = event.shiftKey ? 1 : STEP;
        const [x, y] = ARROWS[event.key];
        call('move_widget', {x: x * step, y: y * step});
    } else if (event.ctrlKey || event.altKey || event.metaKey) {
        // for the system
    } else if (event.target.dataset.jdn) {
        moveDay(event);
    } else if (event.key === 'Enter' && event.target === root) {
        call('open_page', {page: 'calendar'});
    }
});
root.addEventListener('change', event => {
    const {part} = event.target.dataset;
    if (!part)
        return;
    if (part === 'calendar') {
        converter.calendar = event.target.value;
    } else {
        const field = name => Number(root.querySelector(`[data-part="${name}"]`).value);
        // Not a date: the fields go back to the last one.
        converter.jdn = typedDate(engine, converter.calendar, field('year'), field('month'), field('day')) ?? converter.jdn;
    }
    draw(`[data-part="${part}"]`);
    say(root.querySelector('.w-result').innerText);
});

const inField = event => event.target.closest?.('input, select');

addEventListener('contextmenu', event => {
    if (inField(event))
        return; // copy and paste
    event.preventDefault();
    openMenu(event.clientX, event.clientY);
});
root.addEventListener('dblclick', event => {
    if (!event.target.closest('button') && !inField(event))
        call('open_page', {page: 'calendar'});
});

// Drag from anywhere, buttons too, once the pointer has really moved.
let press = null;
let dragged = false;
addEventListener('pointerdown', event => {
    press = event.button === 0 && !inField(event) ? [event.screenX, event.screenY] : null;
});
addEventListener('pointermove', event => {
    // While the window moves the page sees no pointer; the first one after it
    // without the button is the end of the drag.
    if (dragged && !(event.buttons & 1)) {
        dragged = false;
        call('end_drag');
    }
    if (!press || !(event.buttons & 1) || Math.hypot(event.screenX - press[0], event.screenY - press[1]) < 5)
        return;
    press = null;
    call('start_drag').then(moves => {
        dragged = moves;
    });
});

const load = oneAtATime(async () => {
    [app, settings] = await Promise.all([appState(), loadSettings()]);
    widget = app.widgets.find(w => w.id === id);
    if (!widget)
        return; // being removed
    engine = new RojEngine(engineOptions(settings));
    _ = translator(uiLanguage(settings));
    await applyLook(settings);
    today = engine.todayJdn();
    selected ??= today;
    view ??= engine.dateIn('kurdish', today).slice(0, 2);
    draw();
    reportLook(uiLanguage(settings), settings['font-scale']);
    showEvents(settings);
});
// Apart from load(), as an online calendar can be slow.
async function showEvents(used) {
    const found = (await loadEvents(engine, used)).index;
    if (used !== settings)
        return; // read again since
    index = found;
    draw();
}

// Timers stop while the computer sleeps, so look at the date instead of
// waiting for midnight.
setInterval(() => {
    if (engine && engine.todayJdn() !== today) {
        selected = undefined;
        view = undefined;
        load();
    }
}, 20000);
function tick() {
    const time = document.getElementById('time');
    if (time)
        time.innerHTML = timeHtml();
    setTimeout(tick, Math.min(60000 - RojEngine.clock() % 60000, 5000) + 20);
}
setInterval(load, 3600000); // online calendars, when they are due

systemDark.addEventListener('change', () => engine && draw());
onStoreChanged(load);
onAppChanged(load);
await load();
if (widget?.kind === 'clock')
    tick();
