#!/usr/bin/env python3
"""Packages the extension twice: dist/kitsumizen-chrome.zip (Chrome Web Store, Edge, Brave) and
dist/kitsumizen-firefox.zip (Firefox AMO). The only difference is the manifest: the Firefox-only
`browser_specific_settings` block (add-on id, data-collection declaration) is left out for Chrome, and the
Chrome-only `use_dynamic_url` (hides the extension from fingerprinting pages) is left out for Firefox.

Run from anywhere:  python3 scripts/build.py
"""
import json
import os
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
DIST = os.path.join(ROOT, "dist")
FILES = ["src", "icons", "pointers", "stickers", "LICENSE"]


def build(target):
    with open(os.path.join(ROOT, "manifest.json"), encoding="utf-8") as fh:
        manifest = json.load(fh)
    if target == "chrome":
        manifest.pop("browser_specific_settings", None)
    else:  # Firefox already randomizes its resource URLs per install and rejects this Chrome-only key
        for entry in manifest.get("web_accessible_resources", []):
            entry.pop("use_dynamic_url", None)
    out = os.path.join(DIST, f"kitsumizen-{target}.zip")
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
        for name in FILES:
            path = os.path.join(ROOT, name)
            if os.path.isfile(path):
                z.write(path, name)
                continue
            for folder, _, files in os.walk(path):
                for f in sorted(files):
                    full = os.path.join(folder, f)
                    z.write(full, os.path.relpath(full, ROOT).replace(os.sep, "/"))
    print(f"Built {os.path.relpath(out, ROOT)}")


if __name__ == "__main__":
    os.makedirs(DIST, exist_ok=True)
    for t in ("chrome", "firefox"):
        build(t)
