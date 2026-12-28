// SPDX-License-Identifier: GPL-3.0-or-later
//! The system's accent colour, and on Linux whether it prefers dark and high
//! contrast. Windows web views follow both by themselves.

#[derive(Clone, Default)]
pub struct Look {
    /// `#rrggbb`
    pub accent: Option<String>,
    pub contrast: bool,
}

/// `#rrggbb` from three channels of 0 to 1. The portal sends values outside
/// that range when no accent is set.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn hex(channels: (f64, f64, f64)) -> Option<String> {
    let byte = |v: f64| (0.0..=1.0).contains(&v).then(|| (v * 255.0).round() as u8);
    Some(format!("#{:02x}{:02x}{:02x}", byte(channels.0)?, byte(channels.1)?, byte(channels.2)?))
}

#[cfg(target_os = "linux")]
mod system {
    use gtk::gio::{self, prelude::*};
    use gtk::glib;
    use gtk::prelude::GtkSettingsExt;

    const NAMESPACE: &str = "org.freedesktop.appearance";

    fn portal() -> Option<gio::DBusProxy> {
        gio::DBusProxy::for_bus_sync(
            gio::BusType::Session,
            gio::DBusProxyFlags::DO_NOT_LOAD_PROPERTIES,
            None,
            "org.freedesktop.portal.Desktop",
            "/org/freedesktop/portal/desktop",
            "org.freedesktop.portal.Settings",
            gio::Cancellable::NONE,
        )
        .ok()
    }

    fn unwrap(mut value: glib::Variant) -> glib::Variant {
        while value.type_() == glib::VariantTy::VARIANT {
            value = value.child_value(0);
        }
        value
    }

    fn read(portal: &gio::DBusProxy, key: &str) -> Option<glib::Variant> {
        // ReadOne is newer; Read wraps its answer once more.
        ["ReadOne", "Read"].iter().find_map(|method| {
            let answer = portal
                .call_sync(method, Some(&(NAMESPACE, key).to_variant()), gio::DBusCallFlags::NONE, 2000, gio::Cancellable::NONE)
                .ok()?;
            Some(unwrap(answer.child_value(0)))
        })
    }

    fn look(portal: &gio::DBusProxy) -> super::Look {
        super::Look {
            accent: read(portal, "accent-color").and_then(|v| super::hex(v.get::<(f64, f64, f64)>()?)),
            contrast: read(portal, "contrast").and_then(|v| v.get::<u32>()) == Some(1),
        }
    }

    /// 1 is dark, 2 is light, 0 is no preference. The web views follow GTK.
    fn prefer(value: &glib::Variant) {
        if let (Some(scheme), Some(settings)) = (value.get::<u32>(), gtk::Settings::default()) {
            settings.set_gtk_application_prefer_dark_theme(scheme == 1);
        }
    }

    /// Read the look once and call `changed` with every new one.
    /// On the main thread, which also receives the signals.
    pub fn watch(changed: impl Fn(super::Look) + 'static) {
        let Some(portal) = portal() else { return };
        if let Some(scheme) = read(&portal, "color-scheme") {
            prefer(&scheme);
        }
        changed(look(&portal));
        portal.connect_local("g-signal", false, move |args| {
            let portal = args[0].get::<gio::DBusProxy>().ok()?;
            let signal = args[2].get::<String>().ok()?;
            let (namespace, key, value) = args[3].get::<glib::Variant>().ok()?.get::<(String, String, glib::Variant)>()?;
            if signal == "SettingChanged" && namespace == NAMESPACE {
                match key.as_str() {
                    "color-scheme" => prefer(&unwrap(value)),
                    "accent-color" | "contrast" => changed(look(&portal)),
                    _ => {}
                }
            }
            None
        });
        // The signal lasts as long as the proxy: keep it until the app ends.
        std::mem::forget(portal);
    }
}

#[cfg(windows)]
mod system {
    use windows::Foundation::TypedEventHandler;
    use windows::UI::ViewManagement::{UIColorType, UISettings};

    fn look(settings: &UISettings) -> super::Look {
        let accent = settings.GetColorValue(UIColorType::Accent).ok();
        super::Look { accent: accent.map(|c| format!("#{:02x}{:02x}{:02x}", c.R, c.G, c.B)), contrast: false }
    }

    /// Read the accent once and call `changed` with every new one.
    pub fn watch(changed: impl Fn(super::Look) + Send + 'static) {
        let Ok(settings) = UISettings::new() else { return };
        changed(look(&settings));
        let changed = std::sync::Mutex::new(changed);
        let handler = TypedEventHandler::new(move |sender: windows::core::Ref<UISettings>, _| {
            if let (Some(settings), Ok(changed)) = (sender.as_ref(), changed.lock()) {
                changed(look(settings));
            }
            Ok(())
        });
        let _ = settings.ColorValuesChanged(&handler);
        // The event lasts as long as the object: keep it until the app ends.
        std::mem::forget(settings);
    }
}

#[cfg(any(target_os = "linux", windows))]
pub use system::watch;

#[cfg(not(any(target_os = "linux", windows)))]
pub fn watch(_changed: impl Fn(Look) + 'static) {}

#[cfg(test)]
mod tests {
    #[test]
    fn accent_as_hex() {
        assert_eq!(super::hex((1.0, 0.5, 0.0)).as_deref(), Some("#ff8000"));
        assert_eq!(super::hex((-1.0, -1.0, -1.0)), None);
    }
}
