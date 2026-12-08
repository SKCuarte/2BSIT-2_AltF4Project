from pathlib import Path
from shutil import which
from subprocess import run
import sys

ROOT = Path("/home/blck/Documents/Hope, Inc/Sprint_4/S4-UIX-03")
DESKTOP = ROOT / "screenshots" / "desktop"
OUTPUT = ROOT / "exports" / "S4-UIX-03-Wireframes.pdf"

pages = []
reports = [
    "01-product-master-list",
    "02-active-employees",
    "03-all-employees",
    "04-employee-job-history",
    "05-top-customers",
    "06-top-products",
    "07-top-sales",
]
pages.extend(DESKTOP / f"{name}.png" for name in reports)
pages.extend(DESKTOP / f"{name}-empty.png" for name in reports)
pages.extend([
    DESKTOP / "01-product-master-list-access-denied.png",
    DESKTOP / "02-active-employees-access-denied.png",
    DESKTOP / "03-all-employees-access-denied.png",
    DESKTOP / "04-job-history-report-only.png",
    DESKTOP / "04-job-history-no-report.png",
    DESKTOP / "05-top-customers-access-denied.png",
    DESKTOP / "06-top-products-access-denied.png",
    DESKTOP / "07-top-sales-access-denied.png",
    DESKTOP / "audit-01-eligible-superadmin.png",
    DESKTOP / "audit-02-admin-denied.png",
    DESKTOP / "audit-03-user-denied.png",
    DESKTOP / "audit-04-ineligible-superadmin.png",
])
missing = [str(path) for path in pages if not path.is_file()]
if missing:
    raise SystemExit("Missing rendered screenshots:\n" + "\n".join(missing))
magick = which("magick")
if not magick:
    raise SystemExit("ImageMagick is required to assemble the screenshot PDF.")
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
run([magick, "-density", "120", *map(str, pages), "-compress", "Zip", str(OUTPUT)], check=True)
print(f"Wrote {OUTPUT} ({len(pages)} rendered screenshot pages).")
