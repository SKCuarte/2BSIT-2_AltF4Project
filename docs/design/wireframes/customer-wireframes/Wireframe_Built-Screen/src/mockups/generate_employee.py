#!/usr/bin/env python3
"""Generate the static S3-UIX-02 Employee handoff screens."""

from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent

ICONS = {
    "dashboard": '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
    "customer": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5a3.5 3.5 0 0 1 0 6.5M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    "product": '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    "hr": '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
    "sales": '<path d="M3 3v18h18"/><path d="M7 14l4-4 4 3 5-7"/>',
    "reports": '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    "users": '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    "search": '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    "menu": '<path d="M4 6h16M4 12h16M4 18h16"/>',
    "people": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16.5 8h5M19 5.5v5"/>',
}

NAV = [
    ("dashboard", "Dashboard"), ("customer", "Customer"), ("product", "Product"),
    ("hr", "Human Resources"), ("sales", "Sales"), ("reports", "Reports"),
    ("users", "User Management"),
]

EMPLOYEES = [
    {"id": "E-001", "first": "Maria", "last": "Santos", "gender": "Female (F)", "birth": "1990-05-12", "hire": "2020-03-01", "sep": "—", "status": "Active", "stamp": "CREATED system 2026-01-15 10:00 AM"},
    {"id": "E-002", "first": "Juan", "last": "Reyes", "gender": "Male (M)", "birth": "1988-11-03", "hire": "2019-07-15", "sep": "—", "status": "Active", "stamp": "EDITED user1 2026-10-13 1:01 PM"},
    {"id": "E-003", "first": "Ana", "last": "Cruz", "gender": "Female (F)", "birth": "1995-02-20", "hire": "2021-01-10", "sep": "—", "status": "Active", "stamp": "CREATED system 2026-02-01 9:00 AM"},
    {"id": "E-004", "first": "Pedro", "last": "Garcia", "gender": "Male (M)", "birth": "1985-08-30", "hire": "2018-05-01", "sep": "2025-12-31", "status": "Inactive", "stamp": "DELETED user2 2026-10-13 1:01 PM"},
]


def icon(name):
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS.get(name, "") + "</svg>"


def html_page(title, body):
    return '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>''' + escape(title) + ''' | Hope, Inc. ERP</title>
<link rel="stylesheet" href="mockup.css">
<link rel="stylesheet" href="employee.css">
</head>
<body>
''' + body + '''
</body>
</html>
'''


def sidebar(role):
    nav = [
        '<div class="nav-item">' + icon("dashboard") + "Dashboard</div>",
        '<div class="nav-item on">' + icon("hr") + "Human Resources</div>",
        '<div class="hr-subnav"><div class="hr-subitem on">› Employees</div><div class="hr-subitem">› Departments</div><div class="hr-subitem">› Jobs</div></div>',
        '<div class="nav-item">' + icon("customer") + "Customers</div>",
        '<div class="nav-item">' + icon("product") + "Products</div>",
        '<div class="nav-item">' + icon("sales") + "Sales</div>",
        '<div class="nav-item">' + icon("reports") + "Reports</div>",
        '<div class="nav-item">' + icon("users") + "User Management</div>",
    ]
    nav = "\n".join(nav)
    initials = "S" if role == "Superadmin" else ("A" if role == "Admin" else "U")
    return '''<aside class="sidebar">
  <div class="brand"><span class="brand-mark">H</span>Hope, Inc. ERP</div>
  <nav class="nav">''' + nav + '''</nav>
  <div class="side-user"><span class="avatar">''' + initials + '''</span><span class="who"><b>''' + escape(role) + '''</b><span>Hope ERP</span></span><span class="logout">Log out</span></div>
</aside>'''


def topbar(role):
    badge = {"User": "Regular User", "Admin": "Admin", "Superadmin": "Superadmin"}.get(role, role)
    return '''<div class="topbar"><div class="topbar-left"><span class="hamburger">''' + icon("menu") + '''</span><span class="top-title">Human Resources</span></div><span class="role-badge">''' + escape(badge) + '''</span></div>'''


def shell(role, content):
    return '<div class="app">' + sidebar(role) + '<div class="main">' + topbar(role) + '<div class="content"><div class="content-inner">' + content + '</div></div></div></div>'


def state_id(code, label):
    return '<div class="state-id">' + escape(code) + " · " + escape(label) + "</div>"


def note(text, style=""):
    return '<div class="screen-note ' + style + '">' + text + "</div>"


def status_pill(value):
    klass = "active" if value == "Active" else "inactive"
    return '<span class="pill ' + klass + '"><span class="dot"></span>' + escape(value) + "</span>"


def employee_table(rows, show_status=False, show_stamp=False, actions="restricted"):
    if show_stamp:
        cols = [("Employee ID", "9%"), ("Employee name", "13%"), ("Gender", "9%"),
                ("Hire date", "10%"), ("Separation date", "11%"), ("Record status", "10%"),
                ("Latest stamp", "24%"), ("Actions", "14%")]
    else:
        cols = [("Employee ID", "10%"), ("Employee name", "18%"), ("Gender", "11%"),
                ("Hire date", "13%"), ("Separation date", "14%")]
        if show_status:
            cols.append(("Record status", "12%"))
        cols.append(("Actions", "22%" if actions == "manage" else "18%"))
    header = "".join('<th style="width:' + width + '">' + label + "</th>" for label, width in cols)
    body = []
    for emp in rows:
        cells = [
            '<td class="id mono">' + escape(emp["id"]) + "</td>",
            '<td><span class="emp-name">' + escape(emp["first"] + " " + emp["last"]) + "</span></td>",
            '<td>' + escape(emp["gender"]) + "</td>",
            '<td class="mono">' + escape(emp["hire"]) + "</td>",
            '<td class="mono">' + escape(emp["sep"]) + "</td>",
        ]
        if show_status:
            cells.append("<td>" + status_pill(emp["status"]) + "</td>")
        if show_stamp:
            cells.append('<td class="mono stamp-cell">' + escape(emp["stamp"]) + "</td>")
        if actions == "manage":
            action_markup = '<div class="action-stack"><button class="btn btn-outline btn-sm">Edit <span class="perm">E</span></button><button class="btn btn-danger btn-sm">Deactivate <span class="perm">D</span></button></div>'
        elif actions == "inactive":
            action_markup = '<div class="gated-restore"><button class="btn btn-outline btn-sm" disabled>Restore</button><small>Authorization unresolved</small></div>'
        else:
            action_markup = '<span class="action-unavailable">Profile unavailable<br>read policy unresolved</span>'
        cells.append('<td>' + action_markup + "</td>")
        body.append("<tr>" + "".join(cells) + "</tr>")
    return '<div class="table-card"><table class="emp-table"><thead><tr>' + header + '</tr></thead><tbody>' + "".join(body) + "</tbody></table></div>"


def search_toolbar(value="", status=None, add=False, clear=False):
    status_control = ""
    if status is not None:
        options = ["Active", "All statuses", "Inactive"]
        status_control = '<select class="select" aria-label="Record status filter">' + "".join(
            '<option' + (" selected" if option == status else "") + ">" + option + "</option>" for option in options
        ) + "</select>"
    clear_control = '<button class="btn btn-outline">Clear filters</button>' if clear else ""
    add_control = '<button class="btn btn-primary">Add Employee <span class="perm">A</span></button>' if add else ""
    return '''<div class="toolbar"><div class="search-wrap">''' + icon("search") + '<input class="input" aria-label="Search Employee ID or name" value="' + escape(value) + '" placeholder="Search Employee ID or name">' + "</div>" + status_control + clear_control + add_control + "</div>"


def list_screen(code, label, rows, role="User", search="", status=None, show_status=False, show_stamp=False, actions="restricted", add=False, clear=False, count=None, sub="Active Employee records.", annotation=""):
    content = state_id(code, label) + '<h1 class="view-title">Employee Management</h1><p class="view-sub">' + escape(sub) + "</p>"
    content += search_toolbar(search, status=status, add=add, clear=clear)
    if rows:
        content += employee_table(rows, show_status=show_status, show_stamp=show_stamp, actions=actions)
        if count:
            content += '<p class="result-note">' + escape(count) + "</p>"
    else:
        title, copy, action = ("No Employees yet", "Employee records appear here after they are created.", "Add Employee") if label == "EMPTY LIST" else ("No matching Employees", "Try another Employee ID or name, or clear the active status filter.", "Clear filters")
        content += '<div class="empty-state compact"><span class="empty-icon">' + icon("people") + '</span><h3>' + title + '</h3><p>' + copy + '</p>'
        if label == "EMPTY LIST" and add:
            content += '<button class="btn btn-primary">' + action + ' <span class="perm">A</span></button>'
        elif label != "EMPTY LIST":
            content += '<button class="btn btn-outline">' + action + "</button>"
        content += "</div>"
    if annotation:
        content += note(annotation)
    return html_page("Employee Management — " + label, shell(role, content))


def form_field(label, value="", input_type="text", required=False, help_text="", error="", select_options=None, readonly=False):
    klass = "field has-error" if error else "field"
    required_mark = ' <span class="req">*</span>' if required else ""
    if select_options is not None:
        choices = []
        for opt_value, opt_label, selected in select_options:
            choices.append('<option value="' + escape(opt_value) + '"' + (" selected" if selected else "") + ">" + escape(opt_label) + "</option>")
        control = '<select class="select"' + (" disabled" if readonly else "") + ">" + "".join(choices) + "</select>"
    elif readonly:
        control = '<div class="readonly-value">' + escape(value) + "</div>"
    else:
        control = '<input class="input" type="' + input_type + '" value="' + escape(value) + '"' + (" required" if required else "") + ">"
    tail = '<span class="error-msg">' + escape(error) + "</span>" if error else ('<span class="field-help">' + help_text + "</span>" if help_text else "")
    return '<div class="' + klass + '"><label>' + escape(label) + required_mark + "</label>" + control + tail + "</div>"


def form_actions(primary):
    return '<div class="form-actions"><button class="btn btn-primary">' + escape(primary) + '</button><button class="btn btn-outline">Cancel</button></div>'


def status_block(value="Active", create=False):
    body = "New Employee records start Active. Separation Date does not change this record state." if create else "Record status is separate from Separation Date and changes only through a permitted status action."
    return '<div class="record-state-block"><div><strong>Record Status</strong><small>' + body + '</small></div>' + status_pill(value) + '</div><p class="record-state-meta">Latest stamp is system-maintained action summary; it is not an editable form field.</p>'


def employee_form(edit=False, invalid=False, success=False):
    emp = EMPLOYEES[0]
    id_value = emp["id"] if edit else ""
    first = emp["first"] if edit else ""
    last = emp["last"] if edit else ""
    gender = emp["gender"] if edit else ""
    birth = emp["birth"] if edit else ""
    hire = emp["hire"] if edit else ""
    sep = ("2020-02-29" if invalid and edit else (emp["sep"] if edit else ""))
    id_error = "" if edit or not invalid else "Employee ID is required."
    hire_error = "" if edit or not invalid else "Hire Date is required."
    sep_error = "Must be on or after Hire Date." if invalid and edit else ""
    if edit and invalid:
        code, label = "E12", "EDIT VALIDATION"
    elif edit and success:
        code, label = "E13", "EDIT SUCCESS"
    elif edit:
        code, label = "E10", "EDIT FORM"
    elif invalid:
        code, label = "E08", "CREATE VALIDATION"
    elif success:
        code, label = "E09", "CREATE SUCCESS"
    else:
        code, label = "E06", "CREATE FORM"
    content = state_id(code, label)
    content += '<h1 class="view-title">' + ("Edit Employee" if edit else "Create Employee") + "</h1>"
    description = "Update the Employee record. Only fields supported by the EMPLOYEE schema are shown." if edit else "Add an Employee record. Employee ID and Hire Date are required by the database."
    if invalid:
        description += " Validation example only; invalid values are not persisted data."
    content += '<p class="view-sub">' + description + "</p>"
    if success:
        content += '<div class="toast"><span class="check">✓</span><span>Employee ' + ("changes saved" if edit else "record created") + ' successfully.</span></div>'
    content += '<section class="panel form-panel"><div class="form-head"><div><h2>Employee information</h2><p>Fields marked * are required by the current database constraints.</p></div><span class="permission-state allowed">' + ("EMPLOYEE_EDIT" if edit else "EMPLOYEE_ADD") + " assigned</span></div>"
    content += '<div class="form-grid">'
    content += form_field("Employee ID", id_value, required=True, help_text="Primary identifier · up to 5 characters · unique.", error=id_error, readonly=edit)
    content += form_field("First Name", first, help_text="VARCHAR(15) · nullable in the current schema.")
    content += form_field("Last Name", last, help_text="VARCHAR(15) · nullable in the current schema.")
    gender_options = [("", "Select gender", not gender), ("M", "Male (M)", gender.startswith("Male")), ("F", "Female (F)", gender.startswith("Female"))]
    content += form_field("Gender", gender, help_text="Supported values: M or F; optional in the current schema.", select_options=gender_options)
    content += form_field("Birth Date", birth, input_type="date", help_text="Optional date of birth.")
    content += form_field("Hire Date", hire, input_type="date", required=True, help_text="Required by the current schema." if not invalid else "Required by the current schema.", error=hire_error)
    content += form_field("Separation Date", sep if sep != "—" else "", input_type="date", help_text="Optional · must be on or after Hire Date.", error=sep_error)
    content += '</div><div class="divider"></div>' + status_block("Active", create=not edit)
    content += form_actions("Save changes" if edit else "Create Employee") + '</section>'
    return content


def restricted_screen(action, right, code):
    content = state_id(code, "PERMISSION RESTRICTED") + '<h1 class="view-title">' + escape(action) + "</h1>"
    content += '<p class="view-sub">This state shows the experience when the signed-in account does not hold the required Employee action right.</p>'
    content += '<section class="panel" style="max-width:780px;margin-top:20px"><div class="state-banner warning"><span class="state-symbol">!</span><div><b>' + escape(action) + ' is unavailable</b>Your account does not have <code>' + escape(right) + '</code>. Ask an administrator to assign the matching active right. No Employee fields are shown in this restricted state.</div></div>'
    content += '<div class="form-actions"><button class="btn btn-outline" disabled>' + escape(action) + '</button><button class="btn btn-outline">Cancel</button></div></section>'
    content += note("The authorization matrix says Admin and User rights are assignment-controlled; Superadmin receives catalog rights implicitly. No Employee screen/API is present in the current application to confirm runtime behavior.", "warn")
    return html_page(action + " — Permission Restricted", shell("User", content))


def profile_page(restricted_history=False):
    emp = EMPLOYEES[0]
    role = "User" if restricted_history else "Admin"
    code = "E17" if restricted_history else "E16"
    label = "RESTRICTED JOB HISTORY" if restricted_history else "PROFILE · HISTORY RESERVED"
    content = state_id(code, label) + '<p class="crumb">Human Resources <span>›</span> Employee Management <span>›</span> <b>' + emp["id"] + "</b></p>"
    content += '<div class="detail-head" style="margin:0 0 14px"><h1 class="view-title">Employee Profile</h1><span class="permission-state ' + ("pending" if restricted_history else "allowed") + '">' + ("JOBHISTORY_VIEW not assigned" if restricted_history else "Illustrative Admin view · read policy pending") + "</span></div>"
    content += '<div class="profile-layout"><section class="detail-card profile-card"><div class="detail-head"><div class="profile-hero"><span class="profile-avatar">M</span><div class="profile-heading"><h2>Maria Santos</h2><p>Employee ID · ' + emp["id"] + "</p></div></div>"
    if not restricted_history:
        content += '<div class="row-actions"><button class="btn btn-outline btn-sm">Edit <span class="perm">E</span></button><button class="btn btn-danger btn-sm">Deactivate <span class="perm">D</span></button></div>'
    content += '</div><dl class="detail-grid">'
    for title, value in [("Employee ID", emp["id"]), ("Gender", emp["gender"]), ("Birth Date", emp["birth"]), ("Hire Date", emp["hire"]), ("Separation Date", "Not recorded")]:
        content += '<div class="detail-item"><dt>' + title + '</dt><dd>' + escape(value) + "</dd></div>"
    if not restricted_history:
        content += '<div class="detail-item"><dt>Record Status · Admin/Superadmin only</dt><dd>' + status_pill("Active") + "</dd></div>"
    content += '</dl>'
    if not restricted_history:
        content += '<dl class="stamp-box"><dt>Latest stamp · Admin/Superadmin only</dt><dd>' + escape(emp["stamp"]) + "</dd></dl>"
    content += '</section><section class="history-reserved"><h3>Job History</h3><p>Reserved for the S3-UIX-03 timeline component. This screen defines the section boundary and access message only.</p>'
    if restricted_history:
        content += '<div class="state-banner warning" style="margin-top:14px"><span class="state-symbol">!</span><div><b>Job History is unavailable</b>View job assignments and related salary information requires <code>JOBHISTORY_VIEW</code>. No job-history or salary details are shown here.</div></div>'
    else:
        content += '<div class="history-placeholder"><div><strong>Job assignment details appear in this reserved area</strong><small>Timeline entries, ordering, empty state, and timeline interactions are owned by S3-UIX-03. Salary is protected by JOBHISTORY_VIEW and does not appear elsewhere on this profile.</small></div></div>'
    content += '</section></div>'
    access_note = "Profile fields shown here illustrate the target layout only. Employee View access remains unresolved; this wireframe does not grant profile access." if restricted_history else "Target profile layout uses seeded Employee E-001. Employee View permission is absent; this profile is illustrative pending an approved read policy. Admin status/stamp visibility follows Issue #163 / Student Guide convention."
    content += note(access_note, "warn" if not restricted_history else "info")
    return html_page("Employee Profile — " + label, shell(role, content))


def permission_page():
    content = state_id("E18", "PERMISSION AND INTERACTION ANNOTATIONS") + '<h1 class="view-title">Permissions &amp; interaction rules</h1><p class="view-sub">Wireframe target states based on the canonical rights catalogue, Issue #163/#164/#165, and the current Employee schema.</p>'
    content += '<section class="panel" style="max-width:none;padding:17px;margin-top:16px"><h2 style="font-size:15px;margin-bottom:10px">Role visibility</h2><div class="table-card"><table class="matrix"><thead><tr><th>Data / area</th><th>Regular User</th><th>Admin</th><th>Superadmin</th></tr></thead><tbody>'
    rows = [
        ("Employee ID, name, gender, birth/hire/separation dates", "Active records only per guide convention, if list/profile read access is approved", "Read policy unresolved; expected active/inactive visibility per Issue #163", "Read policy unresolved; no Employee View right exists"),
        ("Inactive Employee / status / stamp", "Hidden", "Permitted by guide convention when authorized; show status/stamp", "Permitted by guide convention; show status/stamp"),
        ("Job History details and salary", "Only with JOBHISTORY_VIEW", "Only with JOBHISTORY_VIEW", "Implicit catalog grant includes JOBHISTORY_VIEW; still no Employee read route verified"),
        ("Add / Edit / Deactivate", "Only with matching active right", "Assignment-controlled per right", "Implicit catalog rights"),
        ("Restore", "No action shown", "No action shown", "No action shown"),
    ]
    for row in rows:
        content += "<tr>" + "".join("<td>" + escape(cell) + "</td>" for cell in row) + "</tr>"
    content += '</tbody></table></div></section>'
    content += '<div class="permission-grid" style="margin-top:12px">'
    cards = [
        ("Employee actions", '<p><code>EMPLOYEE_ADD</code> · Create Employee</p><p><code>EMPLOYEE_EDIT</code> · Edit Employee</p><p><code>EMPLOYEE_DELETE</code> · Deactivate to Inactive (soft-delete)</p>'),
        ("Job History &amp; salary", '<p><code>JOBHISTORY_VIEW</code> gates all job-history details, including salary. No salary appears in the unrestricted profile.</p><p>Detailed timeline belongs to S3-UIX-03.</p>'),
        ("Unresolved read / restore", '<p>No <code>EMPLOYEE_VIEW</code> or Employee restore right exists in the rights catalogue. Do not infer either from Delete.</p><p>Current main has no Employee route or HR endpoint to verify runtime authorization.</p>'),
        ("Search / filters", '<p>Search Employee ID or first/last name, following the schema and adjacent ID/name search convention.</p><p>Only status filtering is shown for Admin/Superadmin. No gender/date filters are introduced without a source requirement.</p>'),
    ]
    for heading, body in cards:
        content += '<section class="permission-card"><h3>' + heading + "</h3>" + body + "</section>"
    content += '</div>'
    content += note("Student Guide source file is not checked into this repository. db/migrations/002_hope_sample_data.sql says its sample rows were transcribed from the October 2026 Student Guide; Issues #163 and #165 restate the relevant visibility rules. The hi-fi preview uses different Employee names and an “On leave” status, while EMPLOYEE schema uses Active/Inactive and JOBHISTORY for assignments.", "warn")
    return html_page("Employee Permissions & Interaction Annotations", shell("Admin", content))


def cover_page():
    body = '''<main class="board cover"><div class="cover-top"><span class="brand-mark">H</span>Hope, Inc. ERP <span class="pill current">Sprint 3 · UI/UX</span></div>
<div class="cover-main"><div><span class="eyebrow">S3-UIX-02 · Issue #164</span><h1>Employee Management &amp; Profile</h1><p class="lead">Reviewer-ready screen wireframes for the Employee list, create/edit flows, status visibility, and Employee profile. The Job History area is reserved for the separate S3-UIX-03 timeline design.</p>
<dl class="cover-meta"><div><dt>Repository</dt><dd>SKCuarte/2BSIT-2_AltF4Project</dd></div><div><dt>Handoff target</dt><dd>Sprint 3 Developer work</dd></div><div><dt>Screen set</dt><dd>18 screen states · desktop 1440 × 900</dd></div><div><dt>Sample data</dt><dd>Seeded Employee rows E-001–E-004 only</dd></div></dl></div>
<div><div class="swatch-grid"><div class="swatch" style="background:#0f2430;color:#fff"><b>Hope sidebar</b><code>#0f2430</code></div><div class="swatch" style="background:#0e5a6b;color:#fff"><b>Primary accent</b><code>#0e5a6b</code></div><div class="swatch" style="background:#f1f6f8;color:#10222e"><b>Soft surface</b><code>#f1f6f8</code></div></div><div class="type-card"><div class="t1">Employee profile</div><div class="t2">Avenir Next · Segoe UI · system-ui</div><div class="t3">Design tokens, table treatment, navigation and action controls follow the Hope ERP design system and existing S2 handoff.</div></div></div></div>
<div class="cover-foot"><span>Design package · Employee Management</span><span>Read the annotation page before implementation.</span></div></main>'''
    return html_page("S3-UIX-02 Employee Wireframes — Cover", body)


def index_page():
    items = [
        ("E01", "Employee list — regular user active-only view"),
        ("E02–E05", "Search result, filtered result, no matches, empty list"),
        ("E06–E09", "Create form, permission restricted, validation, success"),
        ("E10–E13", "Edit form, permission restricted, validation, success"),
        ("E14–E15", "Inactive record visibility and deactivate confirmation"),
        ("E16", "Employee profile with reserved Job History area"),
        ("E17", "Profile with restricted Job History / salary state"),
        ("E18", "Role visibility, rights, and unresolved policy annotations"),
    ]
    listing = "".join('<div><b>' + code + '</b><span>' + text + "</span></div>" for code, text in items)
    body = '<main class="board legend"><span class="eyebrow">S3-UIX-02 · Screen index</span><h1>Review route</h1><p class="lead">The deck separates default behavior, permission-gated states, and open decisions so the implementation handoff can be reviewed screen by screen.</p><div class="index-list">' + listing + '</div><div class="index-note"><b>Read before implementation:</b> Employee View and Restore are unresolved because neither right exists in the canonical catalogue, and no Employee authorization route exists in the current application. The screens show expected policy states without assigning missing rights. <br><br><b>Task boundary:</b> Job History is an empty reserved section only. Timeline content, entry layout, ordering, and timeline interactions belong to S3-UIX-03.</div></main>'
    return html_page("S3-UIX-02 Employee Wireframes — Index", body)


def make_screens():
    screens = {}
    active = EMPLOYEES[:3]
    inactive = EMPLOYEES[3:]
    screens["e01-employee-list"] = list_screen("E01", "DEFAULT LIST", active, role="User", count="3 active Employee records shown. Status and stamp are not exposed in this user view.", sub="Active Employee records. Search by Employee ID or name.", annotation="Expected regular-user view per the Student Guide convention. Read access itself remains unresolved because the catalogue has no EMPLOYEE_VIEW right. Profile access is unavailable until that policy is approved.")
    screens["e02-employee-search-results"] = list_screen("E02", "SEARCH RESULTS", [EMPLOYEES[0]], role="User", search="Maria", count='1 result for “Maria”. Search matches Employee ID, first name, or last name.', sub="Search results · active records only.", annotation="Search fields are grounded in the Employee schema. Exact Student Guide query matching is not present in the checked-in source, so prefix/substring behavior remains a developer decision.")
    screens["e03-employee-filtered-results"] = list_screen("E03", "FILTERED RESULTS", [EMPLOYEES[2]], role="Admin", status="Active", show_status=True, show_stamp=True, actions="manage", add=True, clear=True, count="1 Employee matches Record Status = Active.", sub="Admin view · status filter is visible to permitted administrative roles.", annotation="Status and latest stamp follow the Admin/Superadmin visibility convention. Admin rights are assignment-controlled; controls shown here assume the pictured account holds the required active rights.")
    screens["e04-employee-no-matches"] = list_screen("E04", "NO MATCHES", [], role="User", search="E-999", status=None, clear=True, count=None, sub="No matching Employee records.", annotation="No-match state is distinct from the empty Employee list. Clear resets the search; inactive records remain hidden from the regular-user view.")
    screens["e05-employee-empty-list"] = list_screen("E05", "EMPTY LIST", [], role="Admin", add=True, count=None, sub="Employee Management · no records have been created yet.", annotation="Empty-state Add Employee is shown only for a viewer with EMPLOYEE_ADD. The Employee list read policy still requires a project decision.")
    screens["e06-employee-create"] = html_page("Create Employee", shell("Admin", employee_form(edit=False)))
    screens["e07-employee-create-restricted"] = restricted_screen("Create Employee", "EMPLOYEE_ADD", "E07")
    screens["e08-employee-create-validation"] = html_page("Create Employee — Validation", shell("Admin", employee_form(edit=False, invalid=True)))
    screens["e09-employee-create-success"] = html_page("Create Employee — Success", shell("Admin", employee_form(edit=False, success=True)))
    screens["e10-employee-edit"] = html_page("Edit Employee", shell("Admin", employee_form(edit=True)))
    screens["e11-employee-edit-restricted"] = restricted_screen("Edit Employee", "EMPLOYEE_EDIT", "E11")
    screens["e12-employee-edit-validation"] = html_page("Edit Employee — Validation", shell("Admin", employee_form(edit=True, invalid=True)))
    screens["e13-employee-edit-success"] = html_page("Edit Employee — Success", shell("Admin", employee_form(edit=True, success=True)))
    inactive_body = state_id("E14", "INACTIVE RECORDS AND STATUS") + '<h1 class="view-title">Employee Management</h1><p class="view-sub">Inactive Employee records · Admin/Superadmin view</p>' + search_toolbar(status="Inactive", add=True, clear=True) + employee_table(inactive, show_status=True, show_stamp=True, actions="inactive")
    inactive_body += '<p class="result-note">1 inactive Employee record. Inactive means logically deactivated; this row remains stored.</p>'
    inactive_body += '<div class="restore-pending" style="margin-top:13px"><div><b>Restore remains gated</b><p>The disabled row control is an unavailable state only. The catalogue has no Employee Restore right, so no restore confirmation or status change is designed.</p></div><span class="permission-state pending">Policy unresolved</span></div>'
    inactive_body += note("Seeded E-004 contains both a Separation Date and Inactive status. The schema explicitly separates these concepts; the sample does not define a rule linking them. The DELETED stamp text is stored action summary, not a physical-delete claim.", "warn")
    screens["e14-employee-inactive-status"] = html_page("Employee Management — Inactive Records", shell("Admin", inactive_body))
    deact_content = state_id("E15", "DEACTIVATE CONFIRMATION · EMPLOYEE_DELETE") + '<h1 class="view-title">Employee Management</h1><p class="view-sub">Deactivate an active Employee record using EMPLOYEE_DELETE.</p>'
    deact_content += search_toolbar(status="Active", add=True) + employee_table([EMPLOYEES[0]], show_status=True, actions="manage")
    deact_content += '<div class="backdrop"></div><section class="dialog small"><div class="dialog-head"><span class="dialog-icon danger">!</span><div><h2>Deactivate Employee record?</h2><p class="sub">Maria Santos · E-001</p></div></div><div class="dialog-body">The record will be marked <b>Inactive</b> and leave the active-only list. It remains stored with its related Job History. Separation Date is not changed by this action.</div><div class="dialog-actions"><button class="btn btn-outline">Cancel</button><button class="btn btn-danger">Deactivate record <span class="perm">D</span></button></div></section>'
    deact_content += note("This confirmation is available only with EMPLOYEE_DELETE. No Restore button is implied. Deactivation changes status and preserves the record and relationships.", "danger")
    screens["e15-employee-deactivate-confirm"] = html_page("Employee — Deactivate Confirmation", '<div class="stage">' + shell("Admin", deact_content) + "</div>")
    screens["e16-employee-profile"] = profile_page(False)
    screens["e17-profile-restricted-job-history"] = profile_page(True)
    screens["e18-permission-annotations"] = permission_page()
    return screens


def main():
    generated = {
        "00-employee-cover": cover_page(),
        "00-employee-index": index_page(),
    }
    generated.update(make_screens())
    for name, document in generated.items():
        (HERE / (name + ".html")).write_text(document, encoding="utf-8")
    print("Generated " + str(len(generated)) + " Employee wireframe HTML boards.")


if __name__ == "__main__":
    main()
