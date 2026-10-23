#!/bin/sh
# Package the extension: dist/kitsumizen-chrome.zip and dist/kitsumizen-firefox.zip.
set -e
python3 "$(dirname "$0")/build.py"
