#!/usr/bin/env python3
"""Generate the static, editable HTML previews for S3-UIX-03."""
from html import escape
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent

CSS = r'''/* Standalone Hope, Inc. Job Timeline wireframes.
   Semantic token names and values mirror the repository design system. */
:root {
  color-scheme: light;
  --bg: #fbfcfd; --surface: #fff; --soft: #f1f6f8;
  --text: #10222e; --muted: #5d7080; --border: #e1e8ed;
  --accent: #0e5a6b; --accent-dark: #0a4653; --accent-light: #d9ecf0; --on-accent: #fff;
  --sun: #f2a541; --sun-light: #fde7c4; --danger: #c0392b;
  --color-success: #18794e; --color-success-bg: #e7f6ee;
  --color-warning: #8a5200; --color-warning-bg: #fff3d6;
  --color-danger-bg: #fdecea; --color-info: #2458a6; --color-info-bg: #eaf2ff;
  --font: "Avenir Next", "Segoe UI", "Noto Sans", system-ui, sans-serif;
  --font-xs: .75rem; --font-sm: .875rem; --font-lg: 1.125rem;
  --font-xl: 1.25rem; --font-2xl: 1.5rem; --font-3xl: 2rem; --font-4xl: 2.5rem;
  --space-2: 8px; --space-3: 12px; --space-4: 16px;
  --radius-sm: 6px; --radius-md: 10px; --radius-lg: 14px; --radius-xl: 18px;
  --radius-pill: 999px; --shadow-md: 0 8px 24px rgba(16,34,46,.12);
  --control-height: 42px; --focus-ring: 0 0 0 3px color-mix(in srgb, var(--accent) 24%, transparent);
  --sidebar: #0f2430; --sidebar-text: #dbe7ee; --sidebar-muted: #8fa6b4; --sidebar-active: #16798d;
}
* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; }
body { background: var(--bg); color: var(--text); font: 14px/1.55 var(--font); -webkit-font-smoothing: antialiased; }
h1, h2, h3, h4, p, dl, ol { margin: 0; }
h1, h2, h3, h4 { line-height: 1.2; letter-spacing: -.015em; }
a { color: inherit; text-decoration: none; }
button, input, select { font: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.app { display: flex; min-height: 100vh; }
.sidebar { width: 240px; flex: 0 0 240px; display: flex; flex-direction: column; padding: 0 12px 14px; background: var(--sidebar); color: var(--sidebar-text); }
.brand { display: flex; align-items: center; gap: 10px; height: 64px; padding: 0 12px; font-size: 15px; font-weight: 700; }
.brand-mark { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; background: var(--accent); color: var(--on-accent); font-weight: 800; }
.nav { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; }
.nav-item { display: flex; align-items: center; min-height: 42px; gap: 12px; padding: 0 14px; border-radius: var(--radius-md); color: var(--sidebar-text); font-size: 13px; }
.nav-item.on { background: var(--sidebar-active); color: #fff; font-weight: 650; }
.nav-symbol { width: 18px; text-align: center; color: currentColor; font-weight: 700; }
.hr-subnav { margin: 1px 0 7px 26px; padding-left: 10px; border-left: 1px solid rgba(219,231,238,.18); }
.hr-subitem { padding: 5px 9px; color: var(--sidebar-muted); font-size: 11.5px; }
.hr-subitem.on { border-radius: 6px; background: rgba(22,121,141,.35); color: #fff; font-weight: 700; }
.side-user { display: flex; align-items: center; gap: 10px; margin-top: auto; padding: 14px 12px 4px; border-top: 1px solid rgba(255,255,255,.08); }
.avatar { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--accent-light); color: var(--accent); font-weight: 800; }
.who { display: flex; flex-direction: column; font-size: 11px; line-height: 1.35; }
.who strong { font-size: 12px; }
.who span { color: var(--sidebar-muted); }
.main { display: flex; flex: 1; min-width: 0; flex-direction: column; }
.topbar { display: flex; flex: 0 0 64px; align-items: center; justify-content: space-between; padding: 0 34px; border-bottom: 1px solid var(--border); background: var(--surface); }
.topbar-title { font-size: 14px; font-weight: 650; }
.role-badge, .permission-state { display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border: 1px solid var(--border); border-radius: var(--radius-pill); background: var(--accent-light); color: var(--accent); font-size: 10.5px; font-weight: 750; }
.permission-state { background: var(--color-success-bg); border-color: #b9e7cc; color: var(--color-success); }
.permission-state.denied { background: var(--color-warning-bg); border-color: #efdbad; color: var(--color-warning); }
.permission-state.neutral { background: var(--soft); color: var(--muted); }
.permission-state.neutral { background: var(--soft); color: var(--muted); }
.content { width: 100%; max-width: 1270px; margin: 0 auto; padding: 24px 34px 34px; }
.content-inner { max-width: 1190px; }
.state-id { display: inline-flex; align-items: center; gap: 7px; margin-bottom: 12px; color: var(--muted); font-size: 9.5px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; }
.state-id::before { width: 18px; height: 2px; background: var(--sun); content: ""; }
.crumb { margin-bottom: 7px; color: var(--muted); font-size: 11px; font-weight: 600; }
.crumb a { color: var(--accent); }
.page-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.page-heading h1 { font-size: clamp(24px, 2.5vw, 30px); font-weight: 720; letter-spacing: -.025em; }
.page-subtitle { margin-top: 5px; color: var(--muted); font-size: 12px; }
.panel { border: 1px solid var(--border); border-radius: var(--radius-lg); background: var(--surface); }
.profile-layout { display: grid; grid-template-columns: minmax(0,1.05fr) minmax(380px,.95fr); align-items: start; gap: 16px; }
.profile-card { padding: 20px; }
.profile-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding-bottom: 14px; border-bottom: 1px solid var(--border); }
.profile-identity { display: flex; align-items: center; min-width: 0; gap: 13px; }
.profile-avatar { display: grid; place-items: center; width: 52px; height: 52px; flex: 0 0 52px; border-radius: 15px; background: var(--accent-light); color: var(--accent); font-size: 20px; font-weight: 800; }
.profile-name { overflow-wrap: anywhere; font-size: 20px; font-weight: 700; }
.profile-id { margin-top: 4px; color: var(--muted); font-size: 11px; }
.action-pair { display: flex; gap: 6px; }
.button { display: inline-flex; align-items: center; justify-content: center; min-height: 32px; padding: 0 10px; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); font-size: 11px; font-weight: 650; white-space: nowrap; }
.button.danger { border-color: #efc1bb; color: var(--danger); }
.button .perm { display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border: 1px solid currentColor; border-radius: 5px; font-size: 9px; font-weight: 800; line-height: 1; opacity: .55; }
.button .perm { display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border: 1px solid currentColor; border-radius: 5px; font-size: 9px; font-weight: 800; line-height: 1; opacity: .55; }
.detail-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 0 22px; margin-top: 7px; }
.detail-item { min-width: 0; padding: 10px 0; border-bottom: 1px solid var(--border); }
.detail-item dt { color: var(--muted); font-size: 10px; font-weight: 650; }
.detail-item dd { margin-top: 3px; font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px; border-radius: var(--radius-pill); font-size: 10px; font-weight: 750; line-height: 1.4; white-space: nowrap; }
.pill.active { background: var(--color-success-bg); color: var(--color-success); }
.pill.inactive { background: var(--color-danger-bg); color: var(--danger); }
.pill .dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.stamp-box { margin-top: 12px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--soft); }
.stamp-box dt { color: var(--muted); font-size: 9px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
.stamp-box dd { margin-top: 4px; color: var(--text); font: 10px/1.5 ui-monospace, SFMono-Regular, Consolas, monospace; overflow-wrap: anywhere; }
.timeline-panel { padding: 18px 20px 20px; }
.timeline-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding-bottom: 13px; border-bottom: 1px solid var(--border); }
.timeline-header h2 { font-size: 17px; font-weight: 700; }
.timeline-header p { margin-top: 4px; color: var(--muted); font-size: 10.5px; }
.employee-chip { display: inline-flex; align-items: center; gap: 7px; padding: 6px 9px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--soft); color: var(--text); font-size: 10px; font-weight: 650; white-space: nowrap; }
.timeline { position: relative; list-style: none; margin: 17px 0 0; padding: 0; }
.timeline::before { position: absolute; top: 9px; bottom: 13px; left: 9px; width: 2px; background: var(--border); content: ""; }
.timeline-item { position: relative; padding: 0 0 15px 31px; }
.timeline-item:last-child { padding-bottom: 0; }
.timeline-node { position: absolute; z-index: 1; top: 6px; left: 3px; width: 14px; height: 14px; border: 3px solid var(--surface); border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
.entry-card { padding: 11px 12px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); }
.entry-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.effective-date { color: var(--accent); font-size: 10px; font-weight: 800; letter-spacing: .015em; }
.entry-title { margin-top: 5px; color: var(--text); font-size: 13px; font-weight: 730; }
.department { margin-top: 2px; color: var(--muted); font-size: 11px; }
.entry-meta { margin-top: 9px; padding-top: 8px; border-top: 1px dashed var(--border); }
.entry-meta .pill { margin-bottom: 5px; }
.entry-stamp { color: var(--muted); font: 9px/1.45 ui-monospace, SFMono-Regular, Consolas, monospace; overflow-wrap: anywhere; }
.standalone { max-width: 840px; }
.standalone .timeline-panel { padding: 22px 24px 24px; }
.standalone .timeline-item { padding-bottom: 18px; }
.standalone .entry-card { padding: 13px 15px; }
.employee-strip { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; padding: 13px 15px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); }
.employee-initial { display: grid; place-items: center; width: 38px; height: 38px; flex: 0 0 38px; border-radius: 11px; background: var(--accent-light); color: var(--accent); font-weight: 800; }
.employee-strip strong { display: block; font-size: 12px; }
.employee-strip small { display: block; margin-top: 2px; color: var(--muted); font-size: 10px; }
.empty-state { display: grid; justify-items: center; padding: 30px 18px 27px; text-align: center; }
.empty-mark { display: grid; place-items: center; width: 38px; height: 38px; margin-bottom: 12px; border: 1px solid var(--border); border-radius: 50%; background: var(--soft); color: var(--accent); font-size: 18px; font-weight: 500; }
.empty-state h3 { font-size: 13px; font-weight: 700; }
.empty-state p { max-width: 360px; margin-top: 5px; color: var(--muted); font-size: 11px; }
.restricted-state { display: flex; align-items: flex-start; gap: 12px; padding: 17px 18px; border: 1px solid #efdbad; border-radius: var(--radius-md); background: var(--color-warning-bg); color: var(--color-warning); }
.restricted-symbol { display: grid; place-items: center; flex: 0 0 24px; height: 24px; border-radius: 50%; background: var(--color-warning); color: #fff; font-size: 13px; font-weight: 800; }
.restricted-state h3 { margin-bottom: 4px; color: var(--text); font-size: 12px; }
.restricted-state p { color: #74500f; font-size: 10.5px; line-height: 1.5; }
.annotation { margin-top: 15px; padding: 11px 13px; border: 1px solid var(--border); border-left: 3px solid var(--sun); border-radius: var(--radius-md); background: var(--surface); color: var(--muted); font-size: 10px; line-height: 1.5; }
.annotation strong { color: var(--text); }
.annotation code { color: var(--text); font: 10px ui-monospace, SFMono-Regular, Consolas, monospace; }
.annotation ul { margin: 5px 0 0; padding-left: 17px; }
.index-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 12px; }
.index-card { display: block; padding: 16px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--surface); }
.index-card:hover { border-color: var(--accent); background: var(--soft); }
.index-card strong { display: block; color: var(--accent); font-size: 12px; }
.index-card span { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; }
@media (max-width: 940px) {
  .sidebar { display: none; }
  .content { padding: 22px 24px 30px; }
  .profile-layout { grid-template-columns: minmax(0,1fr); }
  .timeline-panel { order: 2; }
}
@media (max-width: 560px) {
  body { font-size: 13px; }
  .topbar { flex-basis: 56px; padding: 0 16px; }
  .content { padding: 18px 15px 25px; }
  .page-heading { display: block; }
  .page-heading > .permission-state { margin-top: 10px; }
  .detail-grid { grid-template-columns: minmax(0,1fr); }
  .profile-card { padding: 15px; }
  .profile-head { align-items: flex-start; }
  .action-pair { flex-direction: column; }
  .timeline-panel, .standalone .timeline-panel { padding: 16px 14px 18px; }
  .timeline-header { display: block; }
  .employee-chip { margin-top: 9px; }
  .entry-top { align-items: flex-start; }
  .entry-card { padding: 10px; }
  .index-grid { grid-template-columns: minmax(0,1fr); }
  .annotation { font-size: 9.5px; }
}
'''


def entry(date, iso, title, department, status=None, stamp=None):
    meta = ""
    if status or stamp:
        status_markup = f'<span class="pill {"active" if status == "Active" else "inactive"}"><span class="dot"></span>Job-history record: {escape(status)}</span>' if status else ""
        stamp_markup = f'<div class="entry-stamp">Latest stamp: {escape(stamp)}</div>' if stamp else ""
        meta = f'<div class="entry-meta">{status_markup}{stamp_markup}</div>'
    return f'''<li class="timeline-item"><span class="timeline-node" aria-hidden="true"></span>
      <article class="entry-card"><div class="entry-top"><time class="effective-date" datetime="{escape(iso)}">{escape(date)}</time></div>
      <h3 class="entry-title">{escape(title)}</h3><p class="department">{escape(department)}</p>{meta}</article></li>'''


def timeline(title, subtitle, employee, entries, empty=False):
    if empty:
        content = '''<div class="empty-state"><span class="empty-mark" aria-hidden="true">—</span>
          <h3>No job-history records</h3><p>No job-history information is available for this employee.</p></div>'''
    else:
        content = '<ol class="timeline" aria-label="Job history, newest to oldest">' + "".join(entries) + "</ol>"
    return f'''<section class="panel timeline-panel" aria-labelledby="timeline-title"><header class="timeline-header">
      <div><h2 id="timeline-title">{escape(title)}</h2><p>{escape(subtitle)}</p></div>
      {f'<span class="employee-chip">{escape(employee)}</span>' if employee else ''}</header>{content}</section>'''


def profile_card(name, employee_id, initial, admin=False, employee_status="Active", stamp=""):
    meta = ""
    if admin:
        meta = f'''<div class="detail-item"><dt>Employee status</dt><dd><span class="pill active"><span class="dot"></span>{escape(employee_status)}</span></dd></div>'''
    stamp_markup = f'<dl class="stamp-box"><dt>Latest Employee stamp</dt><dd>{escape(stamp)}</dd></dl>' if admin and stamp else ""
    buttons = '<div class="action-pair"><span class="button">Edit <span class="perm">E</span></span><span class="button danger">Deactivate <span class="perm">D</span></span></div>' if admin else ""
    employee_values = {
        "E-001": ("Female (F)", "1990-05-12", "2020-03-01"),
        "E-003": ("Female (F)", "1995-02-20", "2021-01-10"),
    }
    gender, birth_date, hire_date = employee_values.get(employee_id, ("Not shown in this preview", "Not shown in this preview", "Not shown in this preview"))
    fields = [('Employee ID', employee_id), ('Gender', gender), ('Birth date', birth_date), ('Hire date', hire_date), ('Separation date', 'Not recorded')]
    items = ''.join(f'<div class="detail-item"><dt>{escape(label)}</dt><dd>{escape(value)}</dd></div>' for label, value in fields)
    return f'''<section class="panel profile-card" aria-label="Employee profile summary"><header class="profile-head"><div class="profile-identity">
      <span class="profile-avatar" aria-hidden="true">{escape(initial)}</span><div><h2 class="profile-name">{escape(name)}</h2><p class="profile-id">Employee ID · {escape(employee_id)}</p></div></div>{buttons}</header>
      <dl class="detail-grid">{items}{meta}</dl>{stamp_markup}</section>'''


def employee_strip(name, employee_id, initial, provenance):
    return f'''<div class="employee-strip"><span class="employee-initial" aria-hidden="true">{escape(initial)}</span>
      <div><strong>{escape(name)} · {escape(employee_id)}</strong><small>{escape(provenance)}</small></div></div>'''


def annotation(text):
    safe_markup = re.sub(r"`([^`]+)`", r"<code>\1</code>", text)
    return f'<aside class="annotation"><strong>Design annotation</strong><br>{safe_markup}</aside>'


def shell(title, code, label, role, permission, content, note, page_title=None):
    who = {"Regular User": "U", "Admin": "A", "Superadmin": "S", "Admin / Superadmin": "A"}.get(role, "U")
    permission_class = "denied" if permission == "JOBHISTORY_VIEW not assigned" else ("neutral" if permission.startswith("Static") else "")
    side = '''<aside class="sidebar"><div class="brand"><span class="brand-mark">H</span>Hope, Inc. ERP</div><nav class="nav" aria-label="Main navigation">
      <div class="nav-item"><span class="nav-symbol">⌂</span>Dashboard</div><div class="nav-item on"><span class="nav-symbol">HR</span>Human Resources</div>
      <div class="hr-subnav"><div class="hr-subitem on">Employees</div><div class="hr-subitem">Departments</div><div class="hr-subitem">Jobs</div></div>
      <div class="nav-item"><span class="nav-symbol">CU</span>Customers</div><div class="nav-item"><span class="nav-symbol">PR</span>Products</div>
      <div class="nav-item"><span class="nav-symbol">SA</span>Sales</div><div class="nav-item"><span class="nav-symbol">RE</span>Reports</div>
      <div class="nav-item"><span class="nav-symbol">UM</span>User Management</div></nav>
      <div class="side-user"><span class="avatar">''' + escape(who) + '''</span><span class="who"><strong>''' + escape(role) + '''</strong><span>Hope ERP</span></span></div></aside>'''
    annotation_markup = annotation(note) if note else ""
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <meta name="color-scheme" content="light"><title>{escape(page_title or title)} | Hope, Inc. ERP</title><link rel="stylesheet" href="styles.css"></head><body>
      <div class="app">{side}<main class="main"><header class="topbar"><span class="topbar-title">Human Resources</span><span class="role-badge">{escape(role)}</span></header>
      <div class="content"><div class="content-inner"><div class="state-id">{escape(code)} · {escape(label)}</div><p class="crumb"><a href="index.html">S3-UIX-03</a> <span aria-hidden="true">›</span> Employee Management <span aria-hidden="true">›</span> Job History</p>
      <header class="page-heading"><div><h1>{escape(title)}</h1><p class="page-subtitle">Hope, Inc. ERP · Employee Profile</p></div><span class="permission-state {permission_class}">{escape(permission)}</span></header>
      {content}{annotation_markup}</div></div></main></div></body></html>'''


def write(filename, html):
    (HERE / filename).write_text(html, encoding="utf-8")


def main():
    (HERE / "styles.css").write_text(CSS, encoding="utf-8")
    actual = [
        entry("January 1, 2023", "2023-01-01", "Software Engineer", "Engineering"),
        entry("March 1, 2020", "2020-03-01", "Software Engineer", "Engineering"),
    ]
    write("job-timeline.html", shell(
        "Job History Timeline", "JT-01", "STANDALONE COMPONENT", "Regular User", "JOBHISTORY_VIEW effective",
        '<div class="standalone">' + employee_strip("Maria Santos", "E-001", "M", "Seeded Employee · source data") + timeline("Job History", "Effective date · newest first", "Maria Santos · E-001", actual) + '</div>',
        "This standalone preview uses the two active E-001 rows from the repository sample data. Both rows have the same job title and department. Entries are ordered by `JOBHISTORY.effective_date` descending; `stamp` is not used for chronology. Salary is omitted."
    ))
    write("employee-profile.html", shell(
        "Employee Profile", "JT-02", "PROFILE INTEGRATION", "Admin", "JOBHISTORY_VIEW effective",
        '<div class="profile-layout">' + profile_card("Maria Santos", "E-001", "M", True, "Active", "CREATED system 2026-01-15 10:00 AM") + timeline("Job History", "Effective date · newest first", "Maria Santos · E-001", actual) + '</div>',
        "This extends the Job History area reserved by S3-UIX-02 E16 and keeps its existing two-column profile layout. Employee-level status and stamp belong to EMPLOYEE; the timeline lists JOBHISTORY records. The Edit and Deactivate controls are carried over from E16 and remain outside this component scope. Employee profile read authorization remains unresolved in the source package."
    ))
    illustrative = [
        entry("August 1, 2025", "2025-08-01", "Sales Manager", "Sales"),
        entry("April 15, 2022", "2022-04-15", "HR Specialist", "Human Resources"),
        entry("March 1, 2020", "2020-03-01", "Software Engineer", "Engineering"),
    ]
    write("multiple-entries.html", shell(
        "Job History Timeline", "JT-03", "MULTIPLE ENTRIES · ILLUSTRATIVE", "Regular User", "JOBHISTORY_VIEW effective",
        '<div class="standalone">' + employee_strip("Illustrative employee", "E-900", "I", "Illustrative sample · not a seeded employee record") + timeline("Job History", "Effective date · newest first", "Illustrative sample", illustrative) + '</div>',
        "Illustrative records demonstrate varied titles, departments, and dates using names present in the seeded JOB and DEPARTMENT catalogues. This employee history is not present in the database. All entries are active for this Regular User view. Salary is omitted."
    ))
    write("empty-state.html", shell(
        "Employee Profile", "JT-04", "EMPTY JOB HISTORY", "Regular User", "JOBHISTORY_VIEW effective",
        '<div class="profile-layout">' + profile_card("Ana Cruz", "E-003", "A") + timeline("Job History", "Effective date · newest first", "Ana Cruz · E-003", [], empty=True) + '</div>',
        "E-003 is a seeded Employee with no JOBHISTORY rows in the repository sample data. The message describes a normal empty state and contains no fabricated timeline entries. Employee profile read authorization remains unresolved in the source package."
    ))
    restricted_content = '<div class="profile-layout">' + profile_card("Maria Santos", "E-001", "M") + '''<section class="panel timeline-panel" aria-labelledby="restricted-title"><header class="timeline-header"><div><h2 id="restricted-title">Job History</h2><p>Access is checked before any job-history details are displayed.</p></div></header>
      <div class="restricted-state" role="note" aria-label="Job History restricted"><span class="restricted-symbol" aria-hidden="true">!</span><div><h3>Job History is restricted</h3><p>Access to job assignments and related salary information requires <code>JOBHISTORY_VIEW</code>.</p></div></div></section></div>'''
    write("restricted-access.html", shell(
        "Employee Profile", "JT-05", "RESTRICTED ACCESS", "Regular User", "JOBHISTORY_VIEW not assigned", restricted_content,
        "No job-history dates, titles, departments, salary values, status details, or stamp details are included in this state. The permission message is shown without a hidden or blurred record preview."
    ))
    write("regular-user-view.html", shell(
        "Job History Timeline", "JT-06", "REGULAR USER · ACTIVE RECORDS", "Regular User", "JOBHISTORY_VIEW effective",
        '<div class="standalone">' + employee_strip("Maria Santos", "E-001", "M", "Seeded Employee · source data") + timeline("Job History", "Regular User view · active records only · newest first", "Maria Santos · E-001", actual) + '</div>',
        "The sample E-001 history contains two active job-history records; both appear here. Inactive JOBHISTORY records are not included in Regular User views. Employee status is a separate field and does not determine the status of a history row."
    ))
    admin_entries = [
        entry("August 1, 2025", "2025-08-01", "Sales Manager", "Sales", "Active", "CREATED admin 2025-08-01 9:00 AM"),
        entry("April 15, 2022", "2022-04-15", "HR Specialist", "Human Resources", "Inactive", "DELETED admin 2024-04-01 9:15 AM"),
        entry("March 1, 2020", "2020-03-01", "Software Engineer", "Engineering", "Active", "CREATED system 2020-03-01 9:00 AM"),
    ]
    write("admin-authorized-view.html", shell(
        "Job History Timeline", "JT-07", "ADMIN / SUPERADMIN · AUTHORIZED", "Admin / Superadmin", "JOBHISTORY_VIEW effective",
        '<div class="standalone">' + employee_strip("Illustrative employee", "E-900", "I", "Illustrative sample · Employee status: Active") + timeline("Job History", "Authorized administrative view · newest first", "Illustrative sample", admin_entries) + '</div>',
        "The rows are illustrative because the repository seed contains no inactive JOBHISTORY records. This view shows record status and stamp metadata for an authorized administrative view. Employee status (Active) is separate from the middle JOBHISTORY record status (Inactive). The same effective JOBHISTORY_VIEW gate applies to Admin and Superadmin; role alone does not reveal these details. No salary is shown."
    ))
    cards = [
        ("job-timeline.html", "Standalone timeline", "Reusable component using seeded E-001 history."),
        ("employee-profile.html", "Employee Profile integration", "The S3-UIX-02 E16 profile with the timeline integrated."),
        ("multiple-entries.html", "Multiple-entry state", "Illustrative progression across seeded title and department names."),
        ("empty-state.html", "Empty history", "Seeded E-003 with no job-history records."),
        ("restricted-access.html", "Restricted access", "No job-history details when JOBHISTORY_VIEW is unavailable."),
        ("regular-user-view.html", "Regular User view", "Active job-history records only."),
        ("admin-authorized-view.html", "Authorized Admin / Superadmin view", "Illustrative active and inactive records with status and stamp."),
    ]
    links = ''.join(f'<a class="index-card" href="{escape(href)}"><strong>{escape(label)}</strong><span>{escape(desc)}</span></a>' for href, label, desc in cards)
    index = shell("S3-UIX-03 Wireframe Index", "JT-00", "WIREFRAME INDEX", "Admin", "Static design package",
        f'<div class="index-grid">{links}</div>',
        "Open any state preview. HTML and CSS are the primary editable deliverables. No JavaScript is required for these static states.")
    write("index.html", index)


if __name__ == "__main__":
    main()
