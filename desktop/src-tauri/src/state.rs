// SPDX-License-Identifier: GPL-3.0-or-later
//! The widgets on the desktop and where they are, kept in widgets.json.

use std::{fs, io, path::Path};

use serde::{Deserialize, Deserializer, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Today,
    Month,
    Upcoming,
    Countdown,
    Clock,
    Converter,
}

impl Kind {
    pub const ALL: [Kind; 6] = [Kind::Today, Kind::Month, Kind::Upcoming, Kind::Countdown, Kind::Clock, Kind::Converter];

    pub fn key(self) -> &'static str {
        match self {
            Kind::Today => "today",
            Kind::Month => "month",
            Kind::Upcoming => "upcoming",
            Kind::Countdown => "countdown",
            Kind::Clock => "clock",
            Kind::Converter => "converter",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Kind::Today => "Today",
            Kind::Month => "Month",
            Kind::Upcoming => "Upcoming events",
            Kind::Countdown => "Countdown",
            Kind::Clock => "Clock",
            Kind::Converter => "Converter",
        }
    }

    /// The sizes it comes in. Every kind has Medium.
    pub fn sizes(self) -> &'static [Size] {
        match self {
            Kind::Today | Kind::Month | Kind::Upcoming | Kind::Countdown => &Size::ALL,
            Kind::Clock => &[Size::Small, Size::Medium],
            Kind::Converter => &[Size::Medium],
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Size {
    Small,
    Medium,
    Large,
}

impl Size {
    pub const ALL: [Size; 3] = [Size::Small, Size::Medium, Size::Large];

    pub fn key(self) -> &'static str {
        match self {
            Size::Small => "small",
            Size::Medium => "medium",
            Size::Large => "large",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Size::Small => "Small",
            Size::Medium => "Medium",
            Size::Large => "Large",
        }
    }
}

/// Width and height in logical pixels at the normal text size.
pub fn dimensions(kind: Kind, size: Size) -> (f64, f64) {
    match (kind, size) {
        (Kind::Today | Kind::Upcoming | Kind::Countdown | Kind::Clock, Size::Small) => (170.0, 170.0),
        (Kind::Today | Kind::Countdown | Kind::Clock, Size::Medium) => (340.0, 170.0),
        (Kind::Today | Kind::Countdown | Kind::Clock, Size::Large) => (340.0, 340.0),
        (Kind::Month, Size::Small) => (260.0, 260.0),
        (Kind::Month, Size::Medium) => (340.0, 340.0),
        (Kind::Month, Size::Large) => (400.0, 520.0),
        (Kind::Upcoming, Size::Medium) => (340.0, 220.0),
        (Kind::Upcoming, Size::Large) => (340.0, 460.0),
        (Kind::Converter, _) => (340.0, 220.0),
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Colors {
    #[default]
    System,
    Roj,
}

/// Where a widget is among the other windows.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Layer {
    Top,
    #[default]
    Normal,
    Below,
}

/// The first previews saved `"onTop": true` or `false` instead.
fn layer_or_on_top<'de, D: Deserializer<'de>>(from: D) -> Result<Layer, D::Error> {
    #[derive(Deserialize)]
    #[serde(untagged)]
    enum Either {
        Layer(Layer),
        OnTop(bool),
    }
    Ok(match Either::deserialize(from)? {
        Either::Layer(layer) => layer,
        Either::OnTop(true) => Layer::Top,
        Either::OnTop(false) => Layer::Normal,
    })
}

const OPAQUE: u8 = 100;

fn opaque() -> u8 {
    OPAQUE
}

/// Below 30 percent the text would be lost on most wallpapers.
pub fn clamp_opacity(percent: u8) -> u8 {
    percent.clamp(30, OPAQUE)
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Widget {
    pub id: String,
    pub kind: Kind,
    pub size: Size,
    #[serde(default, alias = "onTop", deserialize_with = "layer_or_on_top")]
    pub layer: Layer,
    /// How solid the background is, in percent.
    #[serde(default = "opaque")]
    pub opacity: u8,
    /// Cannot be dragged.
    #[serde(default)]
    pub locked: bool,
    /// What a countdown counts to, as the pages name events; none for their choice.
    #[serde(default)]
    pub event: Option<String>,
    /// Top left corner in physical pixels; none until the widget was placed.
    #[serde(default)]
    pub position: Option<(i32, i32)>,
}

impl Widget {
    pub fn new(id: String, kind: Kind, size: Size) -> Widget {
        let size = if kind.sizes().contains(&size) { size } else { Size::Medium };
        Widget { id, kind, size, layer: Layer::Normal, opacity: OPAQUE, locked: false, event: None, position: None }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Saved {
    pub colors: Colors,
    /// The language and text scale the pages last reported.
    pub language: String,
    pub scale: f64,
    /// Whether to look for a newer version now and then.
    pub updates: bool,
    pub widgets: Vec<Widget>,
}

impl Default for Saved {
    fn default() -> Self {
        Saved { colors: Colors::System, language: "en".into(), scale: 1.0, updates: false, widgets: Vec::new() }
    }
}

impl Saved {
    /// Read the file. None on the first run. A file that cannot be understood
    /// is kept beside the new one as widgets.json.unreadable.
    pub fn load(path: &Path) -> Option<Saved> {
        let text = match fs::read_to_string(path) {
            Ok(text) => text,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return None,
            Err(e) => {
                eprintln!("roj: cannot read {}: {e}", path.display());
                return Some(Saved::default());
            }
        };
        match serde_json::from_str::<Saved>(&text) {
            Ok(mut saved) => {
                saved.scale = clamp_scale(saved.scale);
                let mut seen = std::collections::HashSet::new();
                saved.widgets.retain(|w| valid_id(&w.id) && seen.insert(w.id.clone()));
                for w in &mut saved.widgets {
                    w.opacity = clamp_opacity(w.opacity);
                    if !w.kind.sizes().contains(&w.size) {
                        w.size = Size::Medium;
                    }
                }
                Some(saved)
            }
            Err(e) => {
                eprintln!("roj: {} is not readable, starting without widgets: {e}", path.display());
                let _ = fs::rename(path, path.with_extension("json.unreadable"));
                Some(Saved::default())
            }
        }
    }

    /// Write through a temporary file, so a crash cannot leave half a file.
    pub fn save(&self, path: &Path) -> io::Result<()> {
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir)?;
        }
        let temporary = path.with_extension("json.new");
        fs::write(&temporary, serde_json::to_string_pretty(self)?)?;
        fs::rename(&temporary, path)
    }

    pub fn widget(&self, id: &str) -> Option<&Widget> {
        self.widgets.iter().find(|w| w.id == id)
    }

    pub fn widget_mut(&mut self, id: &str) -> Option<&mut Widget> {
        self.widgets.iter_mut().find(|w| w.id == id)
    }

    pub fn free_id(&self) -> String {
        (1..).map(|n| n.to_string()).find(|id| self.widget(id).is_none()).unwrap()
    }
}

/// Ids become window labels and part of an address.
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

pub fn clamp_scale(scale: f64) -> f64 {
    if scale.is_finite() { scale.clamp(0.8, 1.5) } else { 1.0 }
}

/// A rectangle in physical pixels: x, y, width, height.
pub type Rect = (i32, i32, i32, i32);

fn overlap(a: Rect, b: Rect) -> (i32, i32) {
    ((a.0 + a.2).min(b.0 + b.2) - a.0.max(b.0), (a.1 + a.3).min(b.1 + b.3) - a.1.max(b.1))
}

/// Whether enough of a widget is on some screen to see it and drag it back.
pub fn reachable(widget: Rect, screens: &[Rect]) -> bool {
    screens.iter().any(|s| {
        let (w, h) = overlap(widget, *s);
        w >= 48 && h >= 48
    })
}

/// A free place for a new widget: down the right edge of the screen, then the
/// next column to the left. The corner when the screen is full.
pub fn free_place(size: (i32, i32), taken: &[Rect], screen: Rect, gap: i32) -> (i32, i32) {
    let mut x = screen.0 + screen.2 - size.0 - gap;
    while x >= screen.0 {
        let mut y = screen.1 + gap;
        while y + size.1 <= screen.1 + screen.3 {
            let here = (x, y, size.0, size.1);
            match taken.iter().filter(|t| shared_area(here, **t)).map(|t| t.1 + t.3).max() {
                None => return (x, y),
                Some(bottom) => y = bottom + gap,
            }
        }
        x -= gap.max(1) * 4;
    }
    (screen.0 + (screen.2 - size.0 - gap).max(0), screen.1 + gap)
}

/// Where a dropped widget comes to rest: at the edge of its screen or `gap`
/// inside it, or in line with or `gap` beside another widget, when one of these
/// is at most `reach` away.
pub fn snapped(widget: Rect, others: &[Rect], screens: &[Rect], gap: i32, reach: i32) -> (i32, i32) {
    let shared = |s: &Rect| {
        let (w, h) = overlap(widget, *s);
        i64::from(w.max(0)) * i64::from(h.max(0))
    };
    let Some(screen) = screens.iter().copied().max_by_key(shared) else { return (widget.0, widget.1) };
    let near = |at: i32, length: i32, start: i32, room: i32, others: &mut dyn Iterator<Item = (i32, i32)>| {
        let last = start + room - length;
        let mut places = vec![start, start + gap, last, last - gap];
        for (other, size) in others {
            places.extend([other, other + size - length, other + size + gap, other - gap - length]);
        }
        places.into_iter().filter(|p| (p - at).abs() <= reach).min_by_key(|p| (p - at).abs()).unwrap_or(at)
    };
    let on_screen = || others.iter().filter(|o| shared_area(**o, screen));
    (
        near(widget.0, widget.2, screen.0, screen.2, &mut on_screen().map(|o| (o.0, o.2))),
        near(widget.1, widget.3, screen.1, screen.3, &mut on_screen().map(|o| (o.1, o.3))),
    )
}

fn shared_area(a: Rect, b: Rect) -> bool {
    let (w, h) = overlap(a, b);
    w > 0 && h > 0
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCREEN: Rect = (0, 0, 1920, 1080);

    fn folder(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("roj-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn saves_and_loads() {
        let dir = folder("saves");
        let path = dir.join("widgets.json");
        assert_eq!(Saved::load(&path), None);
        let mut saved = Saved { language: "ckb".into(), scale: 1.2, ..Saved::default() };
        saved.widgets.push(Widget {
            layer: Layer::Below,
            opacity: 70,
            locked: true,
            event: Some("kurdish/newroz".into()),
            position: Some((-300, 40)),
            ..Widget::new("1".into(), Kind::Countdown, Size::Large)
        });
        saved.save(&path).unwrap();
        assert_eq!(Saved::load(&path), Some(saved.clone()));
        assert_eq!(saved.free_id(), "2");
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn keeps_an_unreadable_file() {
        let dir = folder("unreadable");
        let path = dir.join("widgets.json");
        fs::create_dir_all(&dir).unwrap();
        fs::write(&path, "{\"widgets\": [").unwrap();
        assert_eq!(Saved::load(&path), Some(Saved::default()));
        assert!(!path.exists() && dir.join("widgets.json.unreadable").exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn drops_bad_and_repeated_ids() {
        let dir = folder("ids");
        let path = dir.join("widgets.json");
        fs::create_dir_all(&dir).unwrap();
        fs::write(&path, r#"{"scale": 99, "widgets": [{"id":"1","kind":"today","size":"small"},{"id":"1","kind":"month","size":"small"},{"id":"../x","kind":"today","size":"small"}]}"#).unwrap();
        let saved = Saved::load(&path).unwrap();
        assert_eq!((saved.widgets.len(), saved.scale), (1, 1.5));
        assert_eq!(saved.widgets[0], Widget::new("1".into(), Kind::Today, Size::Small));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn reads_files_of_the_first_previews() {
        let read = |fields: &str| serde_json::from_str::<Widget>(&format!(r#"{{"id":"1","kind":"today","size":"small"{fields}}}"#)).unwrap();
        assert_eq!(read(r#","onTop":true"#).layer, Layer::Top);
        assert_eq!(read(r#","onTop":false"#).layer, Layer::Normal);
        assert_eq!(read(r#","layer":"below""#).layer, Layer::Below);
    }

    #[test]
    fn repairs_sizes_and_opacity() {
        let dir = folder("repairs");
        let path = dir.join("widgets.json");
        fs::create_dir_all(&dir).unwrap();
        fs::write(&path, r#"{"widgets": [{"id":"1","kind":"clock","size":"large","opacity":2},{"id":"2","kind":"converter","size":"small","opacity":200}]}"#).unwrap();
        let saved = Saved::load(&path).unwrap();
        assert_eq!(saved.widgets.iter().map(|w| (w.size, w.opacity)).collect::<Vec<_>>(), [(Size::Medium, 30), (Size::Medium, 100)]);
        assert!(Kind::ALL.iter().all(|k| k.sizes().contains(&Size::Medium)));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn snaps_to_edges_and_widgets() {
        let snap = |x, y, others: &[Rect]| snapped((x, y, 340, 170), others, &[SCREEN, (1920, 0, 1920, 1080)], 16, 10);
        assert_eq!(snap(500, 400, &[]), (500, 400));
        assert_eq!(snap(-7, 21, &[]), (0, 16));
        assert_eq!(snap(1575, 915, &[]), (1580, 910));
        assert_eq!(snap(1570, 890, &[]), (1564, 894));
        assert_eq!(snap(1925, 400, &[]), (1920, 400), "the second screen has its own edge");
        let other = (600, 300, 340, 340);
        assert_eq!(snap(950, 306, &[other]), (956, 300), "beside another, tops in line");
        assert_eq!(snap(607, 650, &[other]), (600, 656), "below another, sides in line");
        assert_eq!(snapped((5, 5, 10, 10), &[], &[], 16, 10), (5, 5));
    }

    #[test]
    fn finds_lost_widgets() {
        assert!(reachable((1800, 1000, 340, 170), &[SCREEN]));
        assert!(!reachable((2500, 100, 340, 170), &[SCREEN]));
        assert!(reachable((2500, 100, 340, 170), &[SCREEN, (1920, 0, 1920, 1080)]));
        assert!(!reachable((1900, 100, 340, 170), &[SCREEN]));
    }

    #[test]
    fn places_without_covering() {
        let mut taken: Vec<Rect> = Vec::new();
        for _ in 0..12 {
            let (x, y) = free_place((340, 340), &taken, SCREEN, 16);
            let here = (x, y, 340, 340);
            assert!(taken.iter().all(|t| overlap(here, *t).0 <= 0 || overlap(here, *t).1 <= 0), "{here:?} covers another");
            assert!(x >= 0 && y >= 0 && x + 340 <= 1920 && y + 340 <= 1080);
            taken.push(here);
        }
        assert_eq!(free_place((4000, 3000), &[], SCREEN, 16), (0, 16));
    }
}
