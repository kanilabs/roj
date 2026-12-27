// SPDX-License-Identifier: GPL-3.0-or-later
// The widgets page: add, change and remove the desktop widgets.

import {RTL_LOCALES, RojEngine} from '../lib/engine.js';
import {N_, localizedText, translator} from '../lib/i18n.js';
import {engineOptions, loadSettings, uiLanguage} from './settings.js';
import {loadEvents} from './sources.js';
import {applyLook} from './look.js';
import {onStoreChanged} from './store.js';
import {esc, icon} from './ui.js';
import {KIND_NAMES, LAYER_NAMES, SIZE_NAMES} from './messages.js';
import {choosableEvents, countdownEvent, eventKey} from './model.js';
import {appState, call, onAppChanged, reportLook} from './shell.js';
import './feeds.js';

const main = document.getElementById('main');
const COLOR_NAMES = {system: N_('System accent colour'), roj: N_('Roj yellow')};
let _;

const options = (names, chosen) => Object.entries(names)
    .map(([value, name]) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${esc(_(name))}</option>`).join('');
const toggle = (attrs, on, label, disabled = false) =>
    `<span class="opt-switch"><input type="checkbox" role="switch" ${attrs} aria-label="${esc(label)}"${on ? ' checked' : ''}${disabled ? ' disabled' : ''}><span></span></span>`;
const sizes = (app, kind, chosen) => options(Object.fromEntries(app.sizes[kind].map(size => [size, SIZE_NAMES[size]])), chosen);
const row = (title, sub, controls) => `<div class="opt-row"><div class="opt-row-text"><div class="opt-row-title">${esc(title)}</div>
    ${sub ? `<div class="opt-row-sub">${esc(sub)}</div>` : ''}</div>${controls}</div>`;
const group = (title, description, rows) => `<section class="opt-group"><h2>${esc(title)}</h2>
    ${description ? `<p class="opt-desc">${esc(description)}</p>` : ''}<div class="opt-rows">${rows}</div></section>`;

const KIND_HELP = () => ({
    today: _('The Kurdish date, with the other calendars and today’s events in larger sizes'),
    month: _('A month to look through, with events'),
    upcoming: _('The next events and how far away they are'),
    countdown: _('Days to an event you choose, its date in every calendar and its history'),
    clock: _('The time and the date, with the week in the medium size'),
    converter: _('One date in the four calendars'),
});

/** The events a countdown can count to, for each widget that is one: `{id: options}`. */
async function eventChoices(app, settings) {
    const counting = app.widgets.filter(w => w.kind === 'countdown');
    if (!counting.length)
        return {};
    const engine = new RojEngine(engineOptions(settings));
    const {index} = await loadEvents(engine, settings);
    const today = engine.todayJdn();
    const coming = choosableEvents(index, today);
    return Object.fromEntries(counting.map(w => {
        const shown = countdownEvent(index, today, w.event);
        const key = shown && eventKey(shown.event);
        const listed = !shown || coming.some(({event}) => eventKey(event) === key) ? coming : [shown, ...coming];
        return [w.id, listed.map(({jdn, event}) => `<option value="${esc(eventKey(event))}"${eventKey(event) === key ? ' selected' : ''}>${
            esc(`${localizedText(event.title, settings.locale)} · ${engine.format(jdn, 'kurdish', '%-d %B')}`)}</option>`).join('')];
    }));
}

function widgetRow(app, w, events) {
    const {id} = w;
    const event = events[id] ? `<label class="m-choice m-wide">${esc(_('Event'))}
        <select data-set="event" data-id="${id}" data-key="event-${id}">${events[id]}</select></label>` : '';
    return row(_(KIND_NAMES[w.kind]), '',
        `<select data-set="size" data-id="${id}" data-key="size-${id}" aria-label="${esc(_('Size'))}">${sizes(app, w.kind, w.size)}</select>
         <button type="button" class="btn icon" data-remove="${id}" title="${esc(_('Remove this widget'))}" aria-label="${esc(_('Remove this widget'))}">${icon('remove')}</button>
         <div class="m-more">${event}
            <label class="m-choice">${esc(_('Place'))}<select data-set="layer" data-id="${id}" data-key="layer-${id}"${app.placed ? '' : ' disabled'}>${options(LAYER_NAMES, w.layer)}</select></label>
            <label class="m-choice">${esc(_('Opacity'))}<input type="range" min="30" max="100" step="5" value="${w.opacity}" data-set="opacity" data-id="${id}" data-key="opacity-${id}"></label>
            <label class="m-choice">${esc(_('Lock position'))}${toggle(`data-set="locked" data-id="${id}" data-key="locked-${id}"`, w.locked, _('Lock position'), !app.placed)}</label></div>`);
}

function draw(app, events) {
    const help = KIND_HELP();
    const focus = document.activeElement?.dataset?.key;
    main.innerHTML = `
        <header class="m-head"><img src="icons/roj-128.png" alt=""><h1>${esc(_('Widgets'))}</h1>
            <button type="button" class="btn" data-open="calendar">${icon('today')}${esc(_('Open the calendar'))}</button>
            <a class="btn" href="options.html#general">${icon('settings')}${esc(_('Settings'))}</a></header>
        ${group(_('Add a widget'), _('Drag a widget to move it. Right-click it for its size and other choices.'),
        Object.entries(KIND_NAMES).map(([kind, name]) => row(_(name), help[kind],
            `<select data-new="${kind}" data-key="new-${kind}" aria-label="${esc(_('Size'))}">${sizes(app, kind, 'medium')}</select>
             <button type="button" class="btn primary" data-add="${kind}" data-key="add-${kind}">${icon('add')}${esc(_('Add'))}</button>`)).join(''))}
        ${group(_('On your desktop'), app.placed ? '' : _('This desktop does not let Roj place its windows or keep them on top.'),
        app.widgets.length ? app.widgets.map(w => widgetRow(app, w, events)).join('')
            : row(_('No widgets yet'), '', ''))}
        ${group(_('Appearance'), '', row(_('Widget colours'), _('Light or dark follows Theme in the settings'),
            `<select id="colors" data-key="colors" aria-label="${esc(_('Widget colours'))}">${options(COLOR_NAMES, app.colors)}</select>`))}
        ${group('Roj', '', row(_('Open at login'), _('Your widgets come back when you sign in'),
            toggle('id="autostart" data-key="autostart"', app.autostart, _('Open at login'))) +
            row(_('Quit Roj'), _('Closes the widgets until Roj is opened again'), `<button type="button" class="btn" data-quit>${esc(_('Quit'))}</button>`))}`;
    if (focus)
        main.querySelector(`[data-key="${focus}"]`)?.focus({preventScroll: true});
}

main.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button)
        return;
    const {add, remove, open} = button.dataset;
    if (add)
        call('add_widget', {kind: add, size: main.querySelector(`[data-new="${add}"]`).value});
    else if (remove)
        call('remove_widget', {id: remove});
    else if (open)
        call('open_page', {page: open});
    else if ('quit' in button.dataset)
        call('quit_app');
});
main.addEventListener('change', async event => {
    const el = event.target;
    const {set, id} = el.dataset;
    if (set) {
        const value = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
        call('update_widget', {id, change: {[set]: value}});
    }
    if (el.id === 'colors')
        call('set_colors', {colors: el.value});
    else if (el.id === 'autostart')
        await call('set_autostart', {on: el.checked}).catch(() => {}).finally(load);
});

async function load() {
    const [app, settings] = await Promise.all([appState(), loadSettings()]);
    const language = uiLanguage(settings);
    _ = translator(language);
    await applyLook(settings);
    document.documentElement.lang = language;
    document.documentElement.dir = RTL_LOCALES.has(language) ? 'rtl' : 'ltr';
    draw(app, await eventChoices(app, settings));
    reportLook(language, settings['font-scale']);
}

onStoreChanged(load);
onAppChanged(load);
await load();
