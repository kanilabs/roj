// SPDX-License-Identifier: GPL-3.0-or-later
// Names shared by the widgets, the widgets page and the menus. No imports, so
// scripts/build-desktop.mjs can read it from the source tree.

const N_ = message => message;

export const KIND_NAMES = {
    today: N_('Today'), month: N_('Month'), upcoming: N_('Upcoming events'),
    countdown: N_('Countdown'), clock: N_('Clock'), converter: N_('Converter'),
};
export const SIZE_NAMES = {small: N_('Small'), medium: N_('Medium'), large: N_('Large')};
export const LAYER_NAMES = {normal: N_('Like other windows'), top: N_('Always on top'), below: N_('Below other windows')};

export const KEYS_HELP = N_('Ctrl and the arrow keys move a widget, Enter opens the calendar and Shift+F10 its menu.');

/** Messages the Rust side shows in the tray and widget menus. */
export const MENU_MESSAGES = [
    ...Object.values(KIND_NAMES), ...Object.values(SIZE_NAMES),
    N_('Always on top'), N_('Below other windows'), N_('Lock position'), N_('Add a widget'), N_('Remove this widget'), N_('Widgets'), N_('Open the calendar'),
    N_('Settings'), N_('Quit Roj'), N_('Roj {version} is available'),
];
