from pathlib import Path
from tempfile import mkdtemp
from shutil import rmtree, which
from subprocess import run, DEVNULL
from urllib.parse import urlencode
import sys

ROOT = Path("/home/blck/Documents/Hope, Inc/Sprint_4/S4-UIX-03")
REPORTS = ROOT / "wireframes" / "reports.html"
AUDIT = ROOT / "wireframes" / "audit-viewer.html"
FIREFOX = which("firefox")
if not FIREFOX:
    raise SystemExit("Firefox is required to capture rendered wireframes.")

screens = [
    ("01-product-master-list", "product-master-list"),
    ("02-active-employees", "active-employees"),
    ("03-all-employees", "all-employees"),
    ("04-employee-job-history", "employee-job-history"),
    ("05-top-customers", "top-customers"),
    ("06-top-products", "top-products"),
    ("07-top-sales", "top-sales"),
]

jobs = []
for name, report in screens:
    jobs.append(("desktop", f"{name}.png", REPORTS, 1600, 1300, {"report": report, "state": "results"}))
for name, report in screens:
    jobs.append(("desktop", f"{name}-empty.png", REPORTS, 1600, 1300, {"report": report, "state": "empty"}))
for name, report in screens:
    if report == "employee-job-history":
        jobs.append(("desktop", "04-job-history-report-only.png", REPORTS, 1600, 1300, {"report": report, "state": "report-only"}))
        jobs.append(("desktop", "04-job-history-no-report.png", REPORTS, 1600, 1300, {"report": report, "state": "no-report"}))
    else:
        jobs.append(("desktop", f"{name}-access-denied.png", REPORTS, 1600, 1300, {"report": report, "state": "denied"}))
for name, state in [
    ("audit-01-eligible-superadmin", "eligible"),
    ("audit-02-admin-denied", "admin"),
    ("audit-03-user-denied", "user"),
    ("audit-04-ineligible-superadmin", "ineligible"),
]:
    jobs.append(("desktop", f"{name}.png", AUDIT, 1600, 1300, {"state": state}))
for viewport, width, height in [("tablet", 900, 1400), ("mobile", 390, 2200)]:
    for name, report in screens:
        jobs.append((viewport, f"{name}.png", REPORTS, width, height, {"report": report, "state": "results"}))
    jobs.append((viewport, "audit-01-eligible-superadmin.png", AUDIT, width, height, {"state": "eligible"}))

for index, (folder, filename, html_file, width, height, query) in enumerate(jobs, start=1):
    target = ROOT / "screenshots" / folder / filename
    target.parent.mkdir(parents=True, exist_ok=True)
    profile = Path(mkdtemp(prefix="hope-s4uix03-firefox-"))
    url = html_file.as_uri() + "?" + urlencode(query)
    try:
        result = run(
            [
                FIREFOX, "--headless", "--profile", str(profile),
                "--screenshot", str(target),
                "--window-size", f"{width},{height}", url,
            ],
            stdout=DEVNULL,
            stderr=DEVNULL,
            check=False,
            timeout=45,
        )
        if result.returncode != 0 or not target.exists() or target.stat().st_size == 0:
            raise RuntimeError(f"Capture failed for {folder}/{filename} (exit {result.returncode}).")
    finally:
        rmtree(profile, ignore_errors=True)
    print(f"[{index:02d}/{len(jobs):02d}] {folder}/{filename}", flush=True)

print(f"Captured {len(jobs)} rendered wireframe screenshots.")
