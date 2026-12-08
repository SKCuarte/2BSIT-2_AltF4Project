#!/usr/bin/env python3
"""Render the copied Sprint 4 UIX sources into viewport-specific PNG references."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from shutil import which, rmtree
from subprocess import DEVNULL, run
from tempfile import mkdtemp
from urllib.parse import urlencode
import argparse
import csv

ROOT = Path(__file__).resolve().parents[1]
MOCKUPS = ROOT / "mockups"
ASSETS = ROOT / "assets"
VIEWPORTS = {
    "desktop": (1440, 900),
    "tablet": (768, 1024),
    "mobile": (390, 844),
}

@dataclass(frozen=True)
class Job:
    screen_id: str
    title: str
    source_uix: str
    state: str
    viewport: str
    html: Path
    fragment: str = ""
    query: tuple[tuple[str, str], ...] = ()


def make_jobs() -> list[Job]:
    jobs: list[Job] = []
    sales_screens = [
        ("SE-01", "New Sale — Initial State"),
        ("SE-02", "New Sale — Header Selected"),
        ("SE-03", "Add Sale Line Item"),
        ("SE-04", "Sale with One Line Item"),
        ("SE-05", "Sale with Multiple Line Items"),
        ("SE-06", "Edit Sale Line Item"),
        ("SE-07", "Remove Sale Line Item"),
        ("SE-08", "No Applicable Price"),
        ("SE-09", "Validation and Error States"),
        ("SE-10", "Permission-Restricted States"),
        ("SE-11", "Unresolved Sales and Pricing Scenarios"),
    ]
    for number, (screen_id, title) in enumerate(sales_screens, 1):
        html = MOCKUPS / "sales" / "sales-entry.html"
        jobs.append(Job(screen_id, title, "S4-UIX-01", "default / source state", "desktop", html, f"screen-{number:02d}"))
    for number in (2, 3, 4, 5, 8, 9, 10):
        screen_id, title = sales_screens[number - 1]
        for viewport in ("tablet", "mobile"):
            jobs.append(Job(screen_id, title, "S4-UIX-01", "responsive source state", viewport,
                            MOCKUPS / "sales" / "sales-entry.html", f"screen-{number:02d}"))

    payment_screens = [
        ("PM-01", "Payment Overview"),
        ("PM-02", "Customer Balance List"),
        ("PM-03", "Customer Balance Detail"),
        ("PM-04", "Payment Entry — Initial"),
        ("PM-05", "Payment Entry — Sale Selected"),
        ("PM-06", "Payment Validation States"),
        ("PM-07", "Payment History"),
        ("PM-08", "Transaction Payment Breakdown"),
        ("PM-09", "Customer Balance Summary"),
        ("PM-10", "Unpaid, Partially Paid, and Paid States"),
        ("PM-11", "Unresolved Payment Scenarios"),
    ]
    for number, (screen_id, title) in enumerate(payment_screens, 1):
        html = MOCKUPS / "payment-balance" / "assets" / "capture-pages" / f"s{number:02d}.html"
        jobs.append(Job(screen_id, title, "S4-UIX-02", "default / source state", "desktop", html))
    for number in (1, 2, 4, 5, 7, 9):
        screen_id, title = payment_screens[number - 1]
        html = MOCKUPS / "payment-balance" / "assets" / "capture-pages" / f"s{number:02d}.html"
        for viewport in ("tablet", "mobile"):
            jobs.append(Job(screen_id, title, "S4-UIX-02", "responsive source state", viewport, html))

    reports = [
        ("RP-01", "Product Master List", "product-master-list"),
        ("RP-02", "Active Employees", "active-employees"),
        ("RP-03", "All Employees", "all-employees"),
        ("RP-04", "Employee Job History", "employee-job-history"),
        ("RP-05", "Top Customers", "top-customers"),
        ("RP-06", "Top Products", "top-products"),
        ("RP-07", "Top Sales", "top-sales"),
    ]
    report_html = MOCKUPS / "reports" / "reports.html"
    for screen_id, title, report in reports:
        states = ("results", "empty", "report-only", "no-report") if report == "employee-job-history" else ("results", "empty", "denied")
        for state in states:
            jobs.append(Job(screen_id, title, "S4-UIX-03", state, "desktop", report_html,
                            query=(("report", report), ("state", state))))
    for screen_id, title, report in reports:
        for viewport in ("tablet", "mobile"):
            jobs.append(Job(screen_id, title, "S4-UIX-03", "results", viewport, report_html,
                            query=(("report", report), ("state", "results"))))

    audit_html = MOCKUPS / "audit-viewer" / "audit-viewer.html"
    audit_states = [
        ("AU-01", "Audit Viewer — Eligible Superadmin", "eligible"),
        ("AU-02", "Audit Viewer — Admin Restricted", "admin"),
        ("AU-03", "Audit Viewer — Regular User Restricted", "user"),
        ("AU-04", "Audit Viewer — Ineligible Superadmin", "ineligible"),
    ]
    for screen_id, title, state in audit_states:
        jobs.append(Job(screen_id, title, "S4-UIX-03", state, "desktop", audit_html,
                        query=(("state", state),)))
    for viewport in ("tablet", "mobile"):
        jobs.append(Job("AU-01", audit_states[0][1], "S4-UIX-03", "eligible", viewport, audit_html,
                        query=(("state", "eligible"),)))
    return jobs


def filename(job: Job) -> str:
    clean_state = job.state.lower().replace(" / source state", "").replace("responsive source state", "results")
    clean_state = clean_state.replace(" ", "-").replace("—", "-").replace("/", "-")
    return f"{job.screen_id}-{clean_state}-{job.viewport}.png"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--viewport", choices=("all", *VIEWPORTS), default="all")
    args = parser.parse_args()
    firefox = which("firefox")
    if not firefox:
        raise SystemExit("Firefox is required to render the HTML mockups.")
    jobs = make_jobs()
    if args.viewport != "all":
        jobs = [job for job in jobs if job.viewport == args.viewport]
    rendered: list[tuple[Job, Path]] = []
    for index, job in enumerate(jobs, 1):
        target = ASSETS / job.viewport / filename(job)
        target.parent.mkdir(parents=True, exist_ok=True)
        width, height = VIEWPORTS[job.viewport]
        url = job.html.resolve().as_uri()
        if job.fragment:
            url += f"#{job.fragment}"
        if job.query:
            url += "?" + urlencode(job.query)
        profile = Path(mkdtemp(prefix="hope-s4uix04-firefox-"))
        try:
            result = run(
                [firefox, "--headless", "--no-remote", "--profile", str(profile),
                 "--screenshot", str(target), "--window-size", f"{width},{height}", url],
                stdout=DEVNULL, stderr=DEVNULL, check=False, timeout=60,
            )
            if result.returncode or not target.is_file() or target.stat().st_size == 0:
                raise RuntimeError(f"Screenshot failed: {job.screen_id} {job.state} {job.viewport}")
        finally:
            rmtree(profile, ignore_errors=True)
        rendered.append((job, target))
        print(f"[{index}/{len(jobs)}] {job.screen_id} · {job.state} · {job.viewport}", flush=True)

    index_file = ROOT / "handoff" / "screen-index.csv"
    index_file.parent.mkdir(parents=True, exist_ok=True)
    all_jobs = make_jobs()
    with index_file.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream)
        writer.writerow(("Screen ID", "Screen title", "Source UIX", "State", "Viewport", "Asset", "Source HTML"))
        for job in all_jobs:
            writer.writerow((job.screen_id, job.title, job.source_uix, job.state, job.viewport,
                             f"assets/{job.viewport}/{filename(job)}", str(job.html.relative_to(ROOT))))
    print(f"Rendered {len(rendered)} screenshots. Screen index: {index_file}")

if __name__ == "__main__":
    main()
