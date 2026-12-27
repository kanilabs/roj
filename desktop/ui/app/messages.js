// SPDX-License-Identifier: GPL-3.0-or-later
// Names shared by the widgets, the widgets page and the menus. No imports, so
// scripts/build-desktop.mjs can read it from the source tree.

const N_ = message => message;

export const KIND_NAMES = {today: N_('Today'), month: N_('Month'), upcoming: N_('Upcoming events')};
export const SIZE_NAMES = {small: N_('Small'), medium: N_('Medium'), large: N_('Large')};

/** Messages the Rust side shows in the tray and widget menus. */
export const MENU_MESSAGES = [
    ...Object.values(KIND_NAMES), ...Object.values(SIZE_NAMES),
    N_('Always on top'), N_('Add a widget'), N_('Remove this widget'), N_('Widgets'), N_('Open the calendar'),
    N_('Settings'), N_('Quit Roj'),
];
