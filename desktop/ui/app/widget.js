// SPDX-License-Identifier: GPL-3.0-or-later
// One desktop widget: widget.html?id=... in a window of its own. Its type and
// size come from the app, its dates, events and look from Roj's settings.

import {RojEngine, SECONDARY_CALENDARS, pinClock, weekdayOf} from '../lib/engine.js';
import {N_, localizedText, translator} from '../lib/i18n.js';
import {engineOptions, loadSettings, uiLanguage} from './settings.js';
import {loadEvents} from './sources.js';
import {applyLook} from './look.js';
import {onStoreChanged} from './store.js';
import {esc, icon} from './ui.js';
import {accentColors, upcomingEvents} from './model.js';
import {KIND_NAMES} from './messages.js';
import {appState, call, onAppChanged, reportLook} from './shell.js';

const CALENDAR_NAMES = {gregorian: N_('Gregorian'), persian: N_('Persian'), islamic: N_('Islamic')};
const UPCOMING_ROWS = {small: 1, medium: 3, large: 8};
const DEFAULT_EVENT_COLOR = '#F5CD0E'; // the included Kurdish events: they take the accent

const params = new URLSearchParams(location.search);
const id = params.get('id');
if (params.get('now'))
    pinClock(params.get('now'));

const root = document.getElementById('widget');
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
    const cells = grid.weeks.flat().map(cell => {
        const events = eventsOn(cell.jdn);
        const marked = settings['highlight-holidays'] && events.some(e => e.holiday);
        const cls = ['roj-day', !cell.inMonth && 'roj-day-outside', cell.jdn === today && 'roj-day-today',
            cell.jdn === selected && cell.jdn !== today && widget.size === 'large' && 'roj-day-selected',
            days.has(cell.weekday) && 'roj-day-weekend', marked && 'roj-day-holiday', subs.length && 'roj-day-has-sub'].filter(Boolean).join(' ');
        const names = events.map(title).join(', ');
        const label = engine.format(cell.jdn, 'kurdish', '%A %d %B %Y') + (names ? `, ${names}` : '');
        return `<button type="button" class="${cls}" data-jdn="${cell.jdn}" aria-label="${esc(label)}" title="${esc(names)}">` +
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

const DRAW = {today: drawToday, month: drawMonth, upcoming: drawUpcoming};

function draw() {
    root.dir = engine.isRtl ? 'rtl' : 'ltr';
    root.lang = settings.locale;
    root.className = `roj-popup w w-${widget.kind} w-${widget.size}`;
    root.dataset.layout = settings['card-layout'];
    document.documentElement.lang = uiLanguage(settings);
    applyAccent();
    root.innerHTML = `${DRAW[widget.kind]()}<button type="button" class="w-menu" data-do="menu" aria-label="${esc(_('Widget menu'))}" title="${esc(_('Widget menu'))}">${icon('list')}</button>`;
}

const ACTIONS = {
    menu: () => call('widget_menu'),
    today: () => {
        selected = today;
        view = engine.dateIn('kurdish', today).slice(0, 2);
    },
    back: () => shift(-1),
    forward: () => shift(1),
};

function shift(months) {
    view = RojEngine.shiftMonth(view[0], view[1], months);
}

root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button)
        return;
    if (button.dataset.jdn)
        selected = Number(button.dataset.jdn);
    else
        ACTIONS[button.dataset.do]?.();
    if (button.dataset.do === 'menu')
        return;
    const same = button.dataset.jdn ? `[data-jdn="${button.dataset.jdn}"]` : `[data-do="${button.dataset.do}"]`;
    draw();
    root.querySelector(same)?.focus({preventScroll: true});
});
addEventListener('contextmenu', event => {
    event.preventDefault();
    call('widget_menu');
});
root.addEventListener('dblclick', event => {
    if (!event.target.closest('button'))
        call('open_page', {page: 'calendar'});
});

// Drag from anywhere, buttons too, once the pointer has really moved.
let press = null;
addEventListener('pointerdown', event => {
    press = event.button === 0 ? [event.screenX, event.screenY] : null;
});
addEventListener('pointermove', event => {
    if (!press || !(event.buttons & 1) || Math.hypot(event.screenX - press[0], event.screenY - press[1]) < 5)
        return;
    press = null;
    call('start_drag');
});

async function load() {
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
    index = (await loadEvents(engine, settings)).index;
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
setInterval(load, 3600000); // online calendars, when they are due

systemDark.addEventListener('change', () => engine && draw());
onStoreChanged(load);
onAppChanged(load);
await load();
