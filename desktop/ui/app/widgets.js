// SPDX-License-Identifier: GPL-3.0-or-later
// The widgets page: add, resize, pin and remove the desktop widgets.

import {RTL_LOCALES} from '../lib/engine.js';
import {N_, translator} from '../lib/i18n.js';
import {loadSettings, uiLanguage} from './settings.js';
import {applyLook} from './look.js';
import {onStoreChanged} from './store.js';
import {esc, icon} from './ui.js';
import {KIND_NAMES, SIZE_NAMES} from './messages.js';
import {appState, call, onAppChanged, reportLook} from './shell.js';

const main = document.getElementById('main');
const COLOR_NAMES = {system: N_('System accent colour'), roj: N_('Roj yellow')};
let _;

const options = (names, chosen) => Object.entries(names)
    .map(([value, name]) => `<option value="${value}"${value === chosen ? ' selected' : ''}>${esc(_(name))}</option>`).join('');
const toggle = (attrs, on, label, disabled = false) =>
    `<span class="opt-switch"><input type="checkbox" role="switch" ${attrs} aria-label="${esc(label)}"${on ? ' checked' : ''}${disabled ? ' disabled' : ''}><span></span></span>`;
const row = (title, sub, controls) => `<div class="opt-row"><div class="opt-row-text"><div class="opt-row-title">${esc(title)}</div>
    ${sub ? `<div class="opt-row-sub">${esc(sub)}</div>` : ''}</div>${controls}</div>`;
const group = (title, description, rows) => `<section class="opt-group"><h2>${esc(title)}</h2>
    ${description ? `<p class="opt-desc">${esc(description)}</p>` : ''}<div class="opt-rows">${rows}</div></section>`;

const KIND_HELP = () => ({
    today: _('The Kurdish date, with the other calendars and today’s events in larger sizes'),
    month: _('A month to look through, with events'),
    upcoming: _('The next events and how far away they are'),
});

function draw(app) {
    const help = KIND_HELP();
    const focus = document.activeElement?.dataset?.key;
    main.innerHTML = `
        <header class="m-head"><img src="icons/roj-128.png" alt=""><h1>${esc(_('Widgets'))}</h1>
            <button type="button" class="btn" data-open="calendar">${icon('today')}${esc(_('Open the calendar'))}</button>
            <a class="btn" href="options.html#general">${icon('settings')}${esc(_('Settings'))}</a></header>
        ${group(_('Add a widget'), _('Drag a widget to move it. Right-click it for its size and other choices.'),
        Object.entries(KIND_NAMES).map(([kind, name]) => row(_(name), help[kind],
            `<select data-new="${kind}" data-key="new-${kind}" aria-label="${esc(_('Size'))}">${options(SIZE_NAMES, 'medium')}</select>
             <button type="button" class="btn primary" data-add="${kind}" data-key="add-${kind}">${icon('add')}${esc(_('Add'))}</button>`)).join(''))}
        ${group(_('On your desktop'), app.placed ? '' : _('This desktop does not let Roj place its windows or keep them on top.'),
        app.widgets.length ? app.widgets.map(w => row(_(KIND_NAMES[w.kind]), '',
            `<select data-size="${w.id}" data-key="size-${w.id}" aria-label="${esc(_('Size'))}">${options(SIZE_NAMES, w.size)}</select>
             <label class="m-top">${esc(_('Always on top'))}${toggle(`data-top="${w.id}" data-key="top-${w.id}"`, w.onTop, _('Always on top'), !app.placed)}</label>
             <button type="button" class="btn icon" data-remove="${w.id}" title="${esc(_('Remove this widget'))}" aria-label="${esc(_('Remove this widget'))}">${icon('remove')}</button>`)).join('')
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
    if (el.dataset.size)
        call('update_widget', {id: el.dataset.size, size: el.value});
    else if (el.dataset.top)
        call('update_widget', {id: el.dataset.top, onTop: el.checked});
    else if (el.id === 'colors')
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
    draw(app);
    reportLook(language, settings['font-scale']);
}

onStoreChanged(load);
onAppChanged(load);
await load();
