#!/usr/bin/env python3
"""Render the Roj family's brand, terminal, marketing and ad images.

The same script lives in roj, tsroj and pyroj; only config.json differs.
Every terminal image is real output: each session in config.json is run,
its ANSI colours become HTML, and headless Chrome takes the pictures from
the templates in this folder. Your own Chrome profile is never touched.

Usage: python3 scripts/marketing/render.py [--only terminal|brand|marketing|ads]
Outputs go under docs/images; config.json "outputs" can move or skip them.
Needs: Python 3.10+, Google Chrome or Chromium.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

HERE = Path(__file__).resolve().parent
ROOT = next(p for p in HERE.parents if (p / ".git").exists() or (p / "README.md").exists())
IMAGES = ROOT / "docs" / "images"
BUILD = ROOT / "build" / "images"  # the pages are staged here, beside data.js

LINE = 26  # terminal line height in px, matches style.css
TERM_CHROME = 42 + 2 * 22  # title bar and padding of the terminal window
AD_SIZES = ["1080x1080", "1080x1350", "1080x1920", "1200x675"]


def ansi_to_html(text: str) -> str:
    out, depth = [], 0
    for chunk in re.split(r"(\x1b\[[0-9;]*m)", text):
        m = re.fullmatch(r"\x1b\[([0-9;]*)m", chunk)
        if not m:
            out.append(html.escape(chunk))
            continue
        code = m.group(1)
        if code in ("", "0", "39", "22"):
            out.append("</span>" * depth)
            depth = 0
        else:
            out.append(f'<span class="a{code.replace(";", " a")}">')
            depth += 1
    return "".join(out) + "</span>" * depth


def run_session(session: dict[str, Any]) -> dict[str, Any]:
    env = {**os.environ, **session.get("env", {}), "FORCE_COLOR": "1", "PYTHONIOENCODING": "utf-8"}
    parts = []
    for cmd in session["commands"]:
        res = subprocess.run(
            cmd["run"], cwd=ROOT, env=env, capture_output=True, text=True, check=False
        )
        if res.returncode != 0:
            sys.exit(f"render.py: {' '.join(cmd['run'])} failed:\n{res.stderr}")
        body = ansi_to_html(res.stdout.rstrip("\n"))
        shown = cmd.get("show")
        parts.append(
            (
                f'<span class="prompt">$</span> <span class="cmd">{html.escape(shown)}</span>\n'
                if shown
                else ""
            )
            + body
        )
    text = "\n\n".join(parts)
    lines = text.count("\n") + 1
    return {
        "shot": session.get("terminal", True),
        "id": session["id"],
        "title": session.get("title", "Terminal"),
        "html": text,
        "lines": lines,
    }


def chrome() -> str:
    for name in (os.environ.get("CHROME"), "google-chrome", "chromium", "chromium-browser"):
        path = shutil.which(name) if name else None
        if path:
            return path
    sys.exit("render.py: install Google Chrome or Chromium, or set CHROME")


def shoot(browser: str, profile: str, page: str, query: str, size: str, out: Path) -> None:
    w, h = size.split("x")
    out.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-first-run",
            "--no-default-browser-check",
            f"--user-data-dir={profile}",
            "--allow-file-access-from-files",
            "--force-device-scale-factor=1",
            f"--window-size={w},{h}",
            "--virtual-time-budget=4000",
            f"--screenshot={out}",
            f"file://{BUILD / page}?{query}",
        ],
        check=True,
        capture_output=True,
    )
    print(out.relative_to(ROOT))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--only", choices=["terminal", "brand", "marketing", "ads"])
    args = ap.parse_args()
    cfg = json.loads((HERE / "config.json").read_text(encoding="utf-8"))

    out = {
        "social_preview": "brand/social-preview.png",
        "terminal": "terminal",
        "marketing": "marketing/terminal.png",
        "ads": "ads",
        **cfg.get("outputs", {}),
    }

    sessions = [run_session(s) for s in cfg["sessions"]]
    if BUILD.exists():
        shutil.rmtree(BUILD)
    BUILD.mkdir(parents=True)
    for f in HERE.iterdir():
        if f.suffix in (".html", ".css", ".js"):
            shutil.copy2(f, BUILD / f.name)
    shutil.copytree(ROOT / cfg.get("fonts", HERE.relative_to(ROOT) / "fonts"), BUILD / "fonts")
    data = {k: v for k, v in cfg.items() if k != "sessions"}
    data["sessions"] = {s["id"]: s for s in sessions}
    data["logo"] = (ROOT / cfg["logo"]).as_uri()
    (BUILD / "data.js").write_text(
        "window.DATA = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8"
    )

    browser = chrome()
    with tempfile.TemporaryDirectory() as profile:
        if args.only in (None, "brand"):
            src = ROOT / cfg["logo_dir"]
            dest = IMAGES / "brand"
            dest.mkdir(parents=True, exist_ok=True)
            vectors = [src / f"logo.{ext}" for ext in ("svg", "pdf", "ai", "eps")]
            for f in [*vectors, *sorted(src.glob("logo-*.png"))]:
                if f.exists() and f.resolve() != (dest / f.name).resolve():
                    shutil.copy2(f, dest / f.name)
            if out["social_preview"]:
                shoot(
                    browser, profile, "banner.html", "", "1280x640", IMAGES / out["social_preview"]
                )
        if args.only in (None, "terminal") and out["terminal"]:
            for s in sessions:
                if not s["shot"]:  # used only inside the ads and banner
                    continue
                height = TERM_CHROME + s["lines"] * LINE + 2 * 40
                page = IMAGES / out["terminal"] / f"{s['id']}.png"
                shoot(browser, profile, "terminal.html", f"s={s['id']}", f"1400x{height}", page)
        if args.only in (None, "marketing") and out["marketing"]:
            shoot(browser, profile, "hero.html", "", "1600x1000", IMAGES / out["marketing"])
        if args.only in (None, "ads") and out["ads"]:
            for size in AD_SIZES:
                page = IMAGES / out["ads"] / f"{cfg['name']}-{size}.png"
                shoot(browser, profile, "ad.html", f"size={size}", size, page)


if __name__ == "__main__":
    main()
