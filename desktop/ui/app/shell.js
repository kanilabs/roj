// SPDX-License-Identifier: GPL-3.0-or-later
// The Rust side of the app, as the pages see it (desktop/src-tauri/src/main.rs).

const {core, event} = window.__TAURI__;

export const call = (command, args) => core.invoke(command, args);

/**
 * `{widgets: [{id, kind, size, layer, opacity, locked, event}], sizes: {kind: [size]},
 * colors, accent, contrast, autostart, placed, version, updates, update}`: `accent` is the system's #rrggbb or null,
 * `contrast` its high contrast on Linux, `placed` says whether the desktop lets Roj set positions and layers,
 * `update` is a newer version that was found.
 */
export const appState = () => call('app_state');

/** Call `fn` when widgets, colours or the system accent change. */
export const onAppChanged = fn => event.listen('roj-changed', () => fn());

/** Tell the app the language of its menus and how large the text is. */
export const reportLook = (language, scale) => call('report_look', {language, scale});

// Every page of the app loads this file, the calendar and the settings too.
// Windows tells the pages about high contrast by itself, as forced-colors.
async function applyContrast() {
    document.documentElement.toggleAttribute('data-contrast', (await appState()).contrast);
}
onAppChanged(applyContrast);
applyContrast();
