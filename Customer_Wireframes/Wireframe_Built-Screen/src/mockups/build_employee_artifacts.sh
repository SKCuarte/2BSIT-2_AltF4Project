#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
OUT="$ROOT/screenshots/employee"
PDF="$ROOT/pdf"
PROFILE="${TMPDIR:-/tmp}/hope-employee-uix-02-firefox-profile"
BASE="$(python3 -c 'from pathlib import Path; import sys; print(Path(sys.argv[1]).resolve().as_uri())' "$SCRIPT_DIR")"

mkdir -p "$OUT" "$PDF" "$PROFILE"
python3 "$SCRIPT_DIR/generate_employee.py"

SCREENS=(
  e01-employee-list
  e02-employee-search-results
  e03-employee-filtered-results
  e04-employee-no-matches
  e05-employee-empty-list
  e06-employee-create
  e07-employee-create-restricted
  e08-employee-create-validation
  e09-employee-create-success
  e10-employee-edit
  e11-employee-edit-restricted
  e12-employee-edit-validation
  e13-employee-edit-success
  e14-employee-inactive-status
  e15-employee-deactivate-confirm
  e16-employee-profile
  e17-profile-restricted-job-history
  e18-permission-annotations
)

render () {
  local name="$1"
  timeout 90 firefox -profile "$PROFILE" -no-remote --headless \
    --screenshot "$OUT/$name.png" --window-size=1440,900 "$BASE/$name.html" >/dev/null 2>&1
  printf 'Rendered %s\n' "$name"
}

render 00-employee-cover
render 00-employee-index
for screen in "${SCREENS[@]}"; do
  render "$screen"
done

PDF_INPUTS=("$OUT/00-employee-cover.png" "$OUT/00-employee-index.png")
MANAGEMENT_INPUTS=("$OUT/00-employee-cover.png" "$OUT/00-employee-index.png")
CONTACT_INPUTS=("$OUT/00-employee-cover.png" "$OUT/00-employee-index.png")
for screen in "${SCREENS[@]}"; do
  PDF_INPUTS+=("$OUT/$screen.png")
  CONTACT_INPUTS+=("$OUT/$screen.png")
  case "$screen" in
    e16-*|e17-*|e18-*) ;;
    *) MANAGEMENT_INPUTS+=("$OUT/$screen.png") ;;
  esac
done

magick -density 144 "${PDF_INPUTS[@]}" -units PixelsPerInch "$PDF/S3-UIX-02-Employee-Wireframes.pdf"
magick -density 144 "${MANAGEMENT_INPUTS[@]}" -units PixelsPerInch "$PDF/S3-UIX-02-Employee-Management.pdf"
magick -density 144 "$OUT/e16-employee-profile.png" "$OUT/e17-profile-restricted-job-history.png" -units PixelsPerInch "$PDF/S3-UIX-02-Employee-Profile.pdf"
magick -density 144 "$OUT/e18-permission-annotations.png" -units PixelsPerInch "$PDF/S3-UIX-02-Permissions-and-Interactions.pdf"
magick montage "${CONTACT_INPUTS[@]}" \
  -thumbnail 360x225 -tile 4x -geometry +10+10 -background '#dde5ea' "$OUT/00-employee-contact-sheet.png"

printf 'Built PDF packages and contact sheet in %s\n' "$ROOT"
