// SPDX-License-Identifier: GPL-3.0-or-later
//! Roj on the desktop: the windows of the widgets, the tray icon and what the
//! system is asked for. Everything about dates is in the pages it shows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod appearance;
mod state;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, MutexGuard};
use std::time::Duration;

use serde::Serialize;
use tauri::menu::{CheckMenuItemBuilder, Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::webview::NewWindowResponse;
use tauri::{
    AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, RunEvent, State, Url, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, WindowEvent, Wry,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_opener::OpenerExt;

use state::{clamp_scale, dimensions, free_place, reachable, Colors, Kind, Rect, Saved, Size, Widget};

const TRAY: &str = "roj";
/// Given at login, so only the widgets open.
const AT_LOGIN: &str = "--at-login";
/// Windows reports minimised windows at -32000.
const OFF_SCREEN: i32 = -30000;

struct Roj {
    saved: Mutex<Saved>,
    accent: Mutex<Option<String>>,
    path: PathBuf,
    save_soon: Sender<()>,
    /// Menu messages by language, from build/desktop/menu.json.
    messages: HashMap<String, HashMap<String, String>>,
    /// Whether the desktop lets windows choose their place and stay on top.
    placed: bool,
}

impl Roj {
    fn saved(&self) -> MutexGuard<'_, Saved> {
        self.saved.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn text(&self, message: &str) -> String {
        let language = self.saved().language.clone();
        self.messages.get(&language).and_then(|m| m.get(message)).map_or(message, |t| t).to_string()
    }

    fn save_now(&self) {
        if let Err(e) = self.saved().save(&self.path) {
            eprintln!("roj: cannot save {}: {e}", self.path.display());
        }
    }
}

fn roj(app: &AppHandle) -> State<'_, Roj> {
    app.state::<Roj>()
}

/// Save, and tell every page.
fn changed(app: &AppHandle) {
    let _ = roj(app).save_soon.send(());
    let _ = app.emit("roj-changed", ());
}

fn label(id: &str) -> String {
    format!("widget-{id}")
}

fn widget_window(app: &AppHandle, id: &str) -> Option<WebviewWindow> {
    app.get_webview_window(&label(id))
}

// Windows

/// Roj's own pages stay in the window; web links open in the browser.
fn is_own_page(url: &Url) -> bool {
    url.scheme() == "tauri" || (matches!(url.scheme(), "http" | "https") && url.host_str() == Some("tauri.localhost"))
}

fn open_link(app: &AppHandle, url: &Url) {
    if matches!(url.scheme(), "http" | "https") {
        if let Err(e) = app.opener().open_url(url.as_str(), None::<&str>) {
            eprintln!("roj: cannot open a link: {e}");
        }
    }
}

/// The web view's own menu (Back, Reload) has no place in an app; text fields keep Copy and Paste.
const NO_BROWSER_MENU: &str = "addEventListener('contextmenu', e => {
    if (!e.target.closest?.('input, textarea')) e.preventDefault();
});";

fn window_builder<'a>(app: &'a AppHandle, label: &str, page: &str) -> WebviewWindowBuilder<'a, Wry, AppHandle> {
    let (on_link, on_new) = (app.clone(), app.clone());
    let is_calendar = label == "calendar";
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(page.into()))
        .initialization_script(NO_BROWSER_MENU)
        .on_navigation(move |url| {
            if !is_own_page(url) {
                open_link(&on_link, url);
                return url.scheme() == "blob"; // a file being saved
            }
            // The settings do not fit in the calendar's window.
            if is_calendar && url.path().ends_with("options.html") {
                let page = format!("options.html#{}", url.fragment().unwrap_or("general"));
                in_background(&on_link, move |app| open_main(app, &page));
                return false;
            }
            true
        })
        .on_new_window(move |url, _| {
            open_link(&on_new, &url);
            NewWindowResponse::Deny
        })
}

/// Windows made inside an event handler can hang on Windows, so make them on
/// another thread.
fn in_background(app: &AppHandle, work: impl FnOnce(&AppHandle) + Send + 'static) {
    let app = app.clone();
    std::thread::spawn(move || work(&app));
}

fn show(window: &WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

/// The widgets page, or the settings, in the one main window.
fn open_main(app: &AppHandle, page: &str) {
    if let Some(window) = app.get_webview_window("main") {
        let open = serde_json::to_string(page).unwrap_or_default();
        let _ = window.eval(format!("location.href = new URL({open}, location.origin + '/').href"));
        show(&window);
        return;
    }
    let made = window_builder(app, "main", page).title("Roj").inner_size(860.0, 720.0).min_inner_size(420.0, 400.0).build();
    if let Err(e) = made {
        eprintln!("roj: cannot open a window: {e}");
    }
}

fn open_calendar(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("calendar") {
        show(&window);
        return;
    }
    let made = window_builder(app, "calendar", "calendar.html").title("Roj").inner_size(480.0, 760.0).min_inner_size(360.0, 400.0).build();
    if let Err(e) = made {
        eprintln!("roj: cannot open a window: {e}");
    }
}

fn open(app: &AppHandle, page: &str) {
    match page {
        "calendar" => open_calendar(app),
        "settings" => open_main(app, "options.html#general"),
        _ => open_main(app, "index.html"),
    }
}

/// The size of a widget in physical pixels on a screen of this scale.
fn physical(widget: &Widget, text: f64, screen: f64) -> (i32, i32) {
    let (w, h) = dimensions(widget.kind, widget.size);
    ((w * text * screen).round() as i32, (h * text * screen).round() as i32)
}

fn screens(app: &AppHandle) -> Vec<(Rect, f64)> {
    let mut all = app.available_monitors().unwrap_or_default();
    if let Ok(Some(primary)) = app.primary_monitor() {
        all.sort_by_key(|m| m.position() != primary.position());
    }
    all.iter()
        .map(|m| {
            let area = m.work_area();
            ((area.position.x, area.position.y, area.size.width as i32, area.size.height as i32), m.scale_factor())
        })
        .collect()
}

/// Where a widget goes: its saved place while that is on a screen, else a free one.
fn place(app: &AppHandle, widget: &Widget) -> Option<(i32, i32)> {
    let screens = screens(app);
    let (primary, factor) = *screens.first()?;
    let saved = roj(app).saved().clone();
    let size = physical(widget, saved.scale, factor);
    let areas: Vec<Rect> = screens.iter().map(|s| s.0).collect();
    if let Some((x, y)) = widget.position {
        if reachable((x, y, size.0, size.1), &areas) {
            return Some((x, y));
        }
    }
    let taken: Vec<Rect> = saved
        .widgets
        .iter()
        .filter(|w| w.id != widget.id)
        .filter_map(|w| {
            let (x, y) = w.position?;
            let (width, height) = physical(w, saved.scale, factor);
            Some((x, y, width, height))
        })
        .collect();
    Some(free_place(size, &taken, primary, (16.0 * factor) as i32))
}

fn open_widget(app: &AppHandle, id: &str) {
    let (widget, scale) = {
        let state = roj(app);
        let saved = state.saved();
        match saved.widget(id) {
            Some(w) => (w.clone(), saved.scale),
            None => return,
        }
    };
    let (width, height) = dimensions(widget.kind, widget.size);
    let now = std::env::var("ROJ_NOW").ok().filter(|n| n.chars().all(|c| c.is_ascii_digit() || "-T:".contains(c)));
    let page = format!("widget.html?id={id}{}", now.map(|n| format!("&now={n}")).unwrap_or_default());
    let built = window_builder(app, &label(id), &page)
        .title(format!("Roj: {}", roj(app).text(widget.kind.name())))
        .inner_size(width * scale, height * scale)
        .min_inner_size(width * scale, height * scale)
        .max_inner_size(width * scale, height * scale)
        // GTK makes windows that cannot be resized at least 200 pixels high;
        // there the limits above hold the size.
        .resizable(cfg!(target_os = "linux"))
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(false)
        .always_on_top(widget.on_top)
        .visible_on_all_workspaces(true)
        .build();
    let window = match built {
        Ok(window) => window,
        Err(e) => return eprintln!("roj: cannot open a widget: {e}"),
    };
    if roj(app).placed {
        if let Some((x, y)) = place(app, &widget) {
            if let Some(w) = roj(app).saved().widget_mut(id) {
                w.position = Some((x, y));
            }
            let _ = window.set_position(PhysicalPosition::new(x, y));
        }
    }
    let _ = window.show();
    let (handle, id) = (app.clone(), id.to_string());
    window.on_window_event(move |event| match event {
        WindowEvent::Moved(at) if at.x > OFF_SCREEN && at.y > OFF_SCREEN && roj(&handle).placed => {
            if let Some(w) = roj(&handle).saved().widget_mut(&id) {
                w.position = Some((at.x, at.y));
            }
            let _ = roj(&handle).save_soon.send(());
        }
        // Alt+F4: the widget goes for good, as with Remove. Roj closing its own
        // windows does not come through here.
        WindowEvent::CloseRequested { .. } => remove(&handle, &id),
        _ => {}
    });
    let _ = roj(app).save_soon.send(());
}

fn fit(app: &AppHandle, id: &str) {
    let size = {
        let state = roj(app);
        let saved = state.saved();
        saved.widget(id).map(|w| (dimensions(w.kind, w.size), saved.scale))
    };
    if let (Some(((width, height), scale)), Some(window)) = (size, widget_window(app, id)) {
        let size = LogicalSize::new(width * scale, height * scale);
        let _ = window.set_min_size(None::<LogicalSize<f64>>);
        let _ = window.set_max_size(None::<LogicalSize<f64>>);
        let _ = window.set_size(size);
        let _ = window.set_min_size(Some(size));
        let _ = window.set_max_size(Some(size));
    }
}

// Changes

fn add(app: &AppHandle, kind: Kind, size: Size) {
    let id = {
        let state = roj(app);
        let mut saved = state.saved();
        let id = saved.free_id();
        saved.widgets.push(Widget { id: id.clone(), kind, size, on_top: false, position: None });
        id
    };
    open_widget(app, &id);
    changed(app);
}

fn update(app: &AppHandle, id: &str, size: Option<Size>, on_top: Option<bool>) {
    {
        let state = roj(app);
        let mut saved = state.saved();
        let Some(widget) = saved.widget_mut(id) else { return };
        widget.size = size.unwrap_or(widget.size);
        widget.on_top = on_top.unwrap_or(widget.on_top);
    }
    if size.is_some() {
        fit(app, id);
    }
    if let (Some(on_top), Some(window)) = (on_top, widget_window(app, id)) {
        let _ = window.set_always_on_top(on_top);
    }
    changed(app);
}

fn remove(app: &AppHandle, id: &str) {
    roj(app).saved().widgets.retain(|w| w.id != id);
    if let Some(window) = widget_window(app, id) {
        let _ = window.destroy();
    }
    changed(app);
}

fn quit(app: &AppHandle) {
    roj(app).save_now();
    app.exit(0);
}

// Menus

fn tray_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let text = |m: &str| roj(app).text(m);
    let item = |id: &str, m: &str| MenuItemBuilder::with_id(id, text(m)).build(app);
    let mut kinds = SubmenuBuilder::new(app, text("Add a widget"));
    for kind in Kind::ALL {
        kinds = kinds.item(&item(&format!("add:{}", kind.key()), kind.name())?);
    }
    MenuBuilder::new(app)
        .item(&item("open:calendar", "Open the calendar")?)
        .item(&item("open:widgets", "Widgets")?)
        .item(&kinds.build()?)
        .item(&item("open:settings", "Settings")?)
        .separator()
        .item(&item("quit", "Quit Roj")?)
        .build()
}

fn widget_menu_for(app: &AppHandle, widget: &Widget) -> tauri::Result<Menu<Wry>> {
    let text = |m: &str| roj(app).text(m);
    let item = |id: &str, m: &str| MenuItemBuilder::with_id(id, text(m)).build(app);
    let mut menu = MenuBuilder::new(app);
    for size in Size::ALL {
        let id = format!("size:{}:{}", widget.id, size.key());
        menu = menu.item(&CheckMenuItemBuilder::with_id(id, text(size.name())).checked(size == widget.size).build(app)?);
    }
    let on_top = CheckMenuItemBuilder::with_id(format!("top:{}", widget.id), text("Always on top"))
        .checked(widget.on_top)
        .enabled(roj(app).placed)
        .build(app)?;
    menu.separator()
        .item(&on_top)
        .separator()
        .item(&item("open:calendar", "Open the calendar")?)
        .item(&item("open:widgets", "Widgets")?)
        .item(&item("open:settings", "Settings")?)
        .separator()
        .item(&item(&format!("remove:{}", widget.id), "Remove this widget")?)
        .build()
}

fn on_menu(app: &AppHandle, id: &str) {
    let parts: Vec<String> = id.split(':').map(str::to_string).collect();
    in_background(app, move |app| match parts.iter().map(String::as_str).collect::<Vec<_>>()[..] {
        ["open", page] => open(app, page),
        ["add", key] => {
            if let Some(kind) = Kind::ALL.into_iter().find(|k| k.key() == key) {
                add(app, kind, Size::Medium);
            }
        }
        ["size", id, key] => update(app, id, Size::ALL.into_iter().find(|s| s.key() == key), None),
        ["top", id] => {
            let now = roj(app).saved().widget(id).map(|w| w.on_top);
            update(app, id, None, now.map(|on| !on));
        }
        ["remove", id] => remove(app, id),
        ["quit"] => quit(app),
        _ => {}
    });
}

// Commands: everything a page can ask for. Async, so none runs on the main
// thread (see in_background).

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AppState {
    widgets: Vec<Widget>,
    colors: Colors,
    accent: Option<String>,
    autostart: bool,
    placed: bool,
}

#[tauri::command(async)]
fn app_state(app: AppHandle) -> AppState {
    let state = roj(&app);
    let saved = state.saved().clone();
    let accent = state.accent.lock().unwrap_or_else(|e| e.into_inner()).clone();
    AppState {
        widgets: saved.widgets,
        colors: saved.colors,
        accent,
        autostart: app.autolaunch().is_enabled().unwrap_or(false),
        placed: state.placed,
    }
}

#[tauri::command(async)]
fn add_widget(app: AppHandle, kind: Kind, size: Size) {
    add(&app, kind, size);
}

#[tauri::command(async)]
fn update_widget(app: AppHandle, id: String, size: Option<Size>, on_top: Option<bool>) {
    update(&app, &id, size, on_top);
}

#[tauri::command(async)]
fn remove_widget(app: AppHandle, id: String) {
    remove(&app, &id);
}

#[tauri::command(async)]
fn set_colors(app: AppHandle, colors: Colors) {
    roj(&app).saved().colors = colors;
    changed(&app);
}

#[tauri::command(async)]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let login = app.autolaunch();
    if on { login.enable() } else { login.disable() }.map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn report_look(app: AppHandle, language: String, scale: f64) {
    let scale = clamp_scale(scale);
    let (new_language, new_scale, ids) = {
        let state = roj(&app);
        let mut saved = state.saved();
        let new = (saved.language != language, saved.scale != scale);
        saved.language = language;
        saved.scale = scale;
        (new.0, new.1, saved.widgets.iter().map(|w| w.id.clone()).collect::<Vec<_>>())
    };
    if new_scale {
        ids.iter().for_each(|id| fit(&app, id));
    }
    if new_language {
        if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY), tray_menu(&app)) {
            let _ = tray.set_menu(Some(menu));
        }
    }
    if new_language || new_scale {
        let _ = roj(&app).save_soon.send(());
    }
}

#[tauri::command(async)]
fn widget_menu(app: AppHandle, window: WebviewWindow) -> Result<(), String> {
    let widget = window.label().strip_prefix("widget-").and_then(|id| roj(&app).saved().widget(id).cloned());
    let Some(widget) = widget else { return Ok(()) };
    let menu = widget_menu_for(&app, &widget).map_err(|e| e.to_string())?;
    window.popup_menu(&menu).map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn start_drag(window: WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|e| e.to_string())
}

#[tauri::command(async)]
fn open_page(app: AppHandle, page: String) {
    open(&app, &page);
}

#[tauri::command(async)]
fn quit_app(app: AppHandle) {
    quit(&app);
}

// Start

/// Saves a moment after the last change: dragging reports every step.
fn start_saver(app: AppHandle) -> Sender<()> {
    let (sender, receiver) = channel::<()>();
    std::thread::spawn(move || {
        while receiver.recv().is_ok() {
            while !matches!(receiver.recv_timeout(Duration::from_millis(400)), Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected)) {}
            roj(&app).save_now();
        }
    });
    sender
}

#[cfg(target_os = "linux")]
fn places_windows() -> bool {
    use gtk::prelude::*;
    gtk::gdk::Display::default().is_some_and(|d| d.type_().name().contains("X11"))
}

#[cfg(not(target_os = "linux"))]
fn places_windows() -> bool {
    true
}

fn setup(app: &AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    let path = app.path().app_config_dir()?.join("widgets.json");
    let messages = app
        .asset_resolver()
        .get("menu.json".into())
        .and_then(|asset| serde_json::from_slice(&asset.bytes).ok())
        .unwrap_or_default();
    let loaded = Saved::load(&path);
    let first_run = loaded.is_none();
    let saved = loaded.unwrap_or_else(|| Saved {
        widgets: vec![Widget { id: "1".into(), kind: Kind::Today, size: Size::Medium, on_top: false, position: None }],
        ..Saved::default()
    });
    let ids: Vec<String> = saved.widgets.iter().map(|w| w.id.clone()).collect();
    app.manage(Roj {
        saved: Mutex::new(saved),
        accent: Mutex::new(None),
        path,
        save_soon: start_saver(app.clone()),
        messages,
        placed: places_windows(),
    });

    let handle = app.clone();
    appearance::watch(move |accent| {
        *roj(&handle).accent.lock().unwrap_or_else(|e| e.into_inner()) = accent;
        let _ = handle.emit("roj-changed", ());
    });

    let mut tray = TrayIconBuilder::with_id(TRAY)
        .tooltip("Roj")
        .menu(&tray_menu(app)?)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                in_background(tray.app_handle(), open_calendar);
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    // A desktop without a tray still has the widgets' own menus.
    if let Err(e) = tray.build(app) {
        eprintln!("roj: no tray icon: {e}");
    }

    for id in &ids {
        open_widget(app, id);
    }
    if first_run || ids.is_empty() || !std::env::args().any(|a| a == AT_LOGIN) {
        open_main(app, "index.html");
    }
    Ok(())
}

fn main() {
    // On Wayland a window cannot choose its place or stay on top; through
    // XWayland it can. GDK_BACKEND in the environment still decides first.
    #[cfg(target_os = "linux")]
    gtk::gdk::set_allowed_backends("x11,*");

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            in_background(app, |app| open_main(app, "index.html"));
        }))
        .plugin(tauri_plugin_autostart::Builder::new().arg(AT_LOGIN).build())
        .plugin(tauri_plugin_opener::init())
        .on_menu_event(|app, event| on_menu(app, event.id().as_ref()))
        .invoke_handler(tauri::generate_handler![
            app_state, add_widget, update_widget, remove_widget, set_colors, set_autostart, report_look, widget_menu,
            start_drag, open_page, quit_app
        ])
        .setup(|app| setup(app.handle()))
        .build(tauri::generate_context!())
        .expect("Roj could not start");

    app.run(|app, event| match event {
        // The tray and login keep Roj running without a window.
        RunEvent::ExitRequested { code: None, api, .. } => api.prevent_exit(),
        RunEvent::Exit => roj(app).save_now(),
        _ => {}
    });
}
