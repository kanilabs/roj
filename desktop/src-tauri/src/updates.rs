// SPDX-License-Identifier: GPL-3.0-or-later
//! Whether a newer Roj can be downloaded. Only a notice: the user installs it.

use serde::Deserialize;

/// Where the notice leads.
pub const PAGE: &str = "https://github.com/kanilabs/roj/releases/latest";
const LATEST: &str = "https://api.github.com/repos/kanilabs/roj/releases/latest";
/// What this system installs. Releases also carry the extension alone.
const FILES: &[&str] = if cfg!(windows) { &["-setup.exe"] } else { &[".AppImage"] };

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
}

fn numbers(version: &str) -> Option<[u32; 3]> {
    let mut parts = version.strip_prefix('v').unwrap_or(version).split('.').map(|n| n.parse().ok());
    let found = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(found)
}

/// The version in GitHub's answer when it is newer than `current` and has the app for this system.
fn newer(answer: &str, current: &str) -> Result<Option<String>, String> {
    let release: Release = serde_json::from_str(answer).map_err(|e| e.to_string())?;
    let found = numbers(&release.tag_name).ok_or("not a version")?;
    let has_app = release.assets.iter().any(|a| FILES.iter().any(|end| a.name.ends_with(end)));
    let is_newer = numbers(current).is_some_and(|current| found > current);
    Ok((has_app && is_newer).then(|| found.map(|n| n.to_string()).join(".")))
}

/// Ask GitHub. `ROJ_RELEASE` is another address to ask, for the tests.
pub fn check(current: &str) -> Result<Option<String>, String> {
    let address = std::env::var("ROJ_RELEASE").unwrap_or_else(|_| LATEST.into());
    newer(&crate::feed::read(&address)?, current)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, file: &str) -> String {
        format!(r#"{{"tag_name": "{tag}", "assets": [{{"name": "roj.zip"}}, {{"name": "{file}"}}]}}"#)
    }

    #[test]
    fn only_a_newer_version_with_the_app() {
        let file = format!("Roj_1.0.0{}", FILES[0]);
        assert_eq!(newer(&release("v0.10.0", &file), "0.9.1"), Ok(Some("0.10.0".into())));
        assert_eq!(newer(&release("v0.9.1", &file), "0.9.1"), Ok(None));
        assert_eq!(newer(&release("v0.9.0", &file), "0.9.1"), Ok(None));
        assert_eq!(newer(&release("v0.10.0", "roj.xpi"), "0.9.1"), Ok(None));
    }

    #[test]
    fn a_strange_answer_is_an_error() {
        assert!(newer("<html>", "0.9.1").is_err());
        assert!(newer(&release("nightly", "x"), "0.9.1").is_err());
        assert!(newer(&release("v1.2.3.4", "x"), "0.9.1").is_err());
    }
}
