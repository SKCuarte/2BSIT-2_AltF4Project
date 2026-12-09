#!/usr/bin/env python3
"""Assemble the rendered desktop screen references into review PDFs."""
from pathlib import Path
from shutil import which
from subprocess import run

ROOT = Path(__file__).resolve().parents[1]
DESKTOP = ROOT / "assets" / "desktop"
EXPORTS = ROOT / "exports"
REPORTS = [f"RP-{n:02d}" for n in range(1, 8)]

GROUPS = {
    "Sales-Mockups.pdf": [f"SE-{n:02d}" for n in range(1, 12)],
    "Payment-Balance-Mockups.pdf": [f"PM-{n:02d}" for n in range(1, 12)],
    "Reports-Mockups.pdf": REPORTS,
    "Audit-Viewer-Mockups.pdf": [f"AU-{n:02d}" for n in range(1, 5)],
}

def state_pages(screen_ids: list[str]) -> list[Path]:
    paths: list[Path] = []
    for screen_id in screen_ids:
        order = {"default": 0, "results": 0, "empty": 1, "denied": 2, "report-only": 3,
                 "no-report": 4, "eligible": 0, "admin": 1, "user": 2, "ineligible": 3}
        candidates = list(DESKTOP.glob(f"{screen_id}-*-desktop.png"))
        candidates.sort(key=lambda path: (order.get(path.name[len(screen_id) + 1:-len("-desktop.png")], 9), path.name))
        for path in candidates:
            # Keep all report result/empty/restricted and all source states in the group export.
            paths.append(path)
    return paths

def main() -> None:
    magick = which("magick")
    if not magick:
        raise SystemExit("ImageMagick is required to assemble the PDFs.")
    EXPORTS.mkdir(parents=True, exist_ok=True)
    all_pages: list[Path] = []
    for name, ids in GROUPS.items():
        pages = state_pages(ids)
        if not pages:
            raise SystemExit(f"No desktop captures found for {name}")
        out = EXPORTS / name
        run([magick, "-density", "120", *map(str, pages), "-compress", "Zip", str(out)], check=True)
        print(f"Wrote {out} ({len(pages)} pages)")
        all_pages.extend(pages)
    # Preserve a stable module order in the consolidated document.
    consolidated = []
    for ids in (GROUPS["Sales-Mockups.pdf"], GROUPS["Payment-Balance-Mockups.pdf"],
                GROUPS["Reports-Mockups.pdf"], GROUPS["Audit-Viewer-Mockups.pdf"]):
        consolidated.extend(state_pages(ids))
    out = EXPORTS / "High-Fidelity-Mockups.pdf"
    run([magick, "-density", "120", *map(str, consolidated), "-compress", "Zip", str(out)], check=True)
    print(f"Wrote {out} ({len(consolidated)} pages)")

if __name__ == "__main__":
    main()
