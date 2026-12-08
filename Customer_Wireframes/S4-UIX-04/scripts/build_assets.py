#!/usr/bin/env python3
"""Build cover, compact screen index, and contact sheet from package assets."""
from pathlib import Path
from shutil import which
from subprocess import run
from html import escape

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
MAGICK = which("magick")
if not MAGICK:
    raise SystemExit("ImageMagick is required to build the PNG overview assets.")

palette = {"bg":"#fbfcfd","surface":"#ffffff","soft":"#f1f6f8","text":"#10222e","muted":"#5d7080","border":"#e1e8ed","accent":"#0e5a6b","sun":"#f2a541","sidebar":"#0f2430"}

def svg_start(width, height):
    return [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
            f'<rect width="100%" height="100%" fill="{palette["bg"]}"/>',
            '<style>text{font-family:Arial,"Segoe UI",sans-serif} .muted{fill:#5d7080} .title{fill:#10222e;font-weight:700} .label{fill:#0e5a6b;font-weight:700;letter-spacing:2px}</style>']

cover = svg_start(1440, 900)
cover += [f'<rect width="1440" height="130" fill="{palette["sidebar"]}"/>',
          f'<rect x="70" y="43" width="48" height="48" rx="13" fill="{palette["accent"]}"/>',
          '<text x="94" y="77" text-anchor="middle" fill="white" font-size="28" font-weight="700">H</text>',
          '<text x="135" y="68" fill="white" font-size="20" font-weight="700" letter-spacing="2">HOPE, INC.</text>',
          '<text x="135" y="91" fill="#b6c8d1" font-size="11" letter-spacing="2">SPRINT 4 DESIGN REFERENCE</text>',
          '<text x="70" y="235" class="label" font-size="15">S4-UIX-04 · ISSUE #171</text>',
          '<text x="70" y="315" class="title" font-size="53">High-Fidelity Mockups</text>',
          '<text x="70" y="382" class="title" font-size="53">and Developer Handoff</text>',
          '<text x="70" y="445" class="muted" font-size="22">Sales · Payments and balances · Seven reports · Audit Viewer</text>',
          f'<rect x="70" y="510" width="1300" height="220" rx="20" fill="{palette["surface"]}" stroke="{palette["border"]}"/>',
          '<text x="105" y="570" class="title" font-size="24">Static, editable design references</text>',
          '<text x="105" y="615" class="muted" font-size="18">90 rendered desktop, tablet, and mobile references</text>',
          '<text x="105" y="650" class="muted" font-size="18">Unresolved business rules remain labeled for review</text>',
          f'<rect x="70" y="785" width="1300" height="2" fill="{palette["border"]}"/>',
          '<text x="70" y="827" class="muted" font-size="16">Design review package · No production, database, or remote changes</text>',
          '</svg>']
(ASSETS / 'cover.svg').write_text('\n'.join(cover), encoding='utf-8')
run([MAGICK, str(ASSETS / 'cover.svg'), str(ASSETS / '00-cover.png')], check=True)

sections = [
    ('Sales Entry and Line Items', [f'SE-{n:02d}' for n in range(1,12)]),
    ('Payment and Customer Balance', [f'PM-{n:02d}' for n in range(1,12)]),
    ('Seven Reports', [f'RP-{n:02d}' for n in range(1,8)]),
    ('Audit Viewer', [f'AU-{n:02d}' for n in range(1,5)]),
]
idx = svg_start(1440, 1080)
idx += ['<text x="70" y="88" class="label" font-size="14">S4-UIX-04 · SCREEN INDEX</text>',
        '<text x="70" y="142" class="title" font-size="38">Screen groups and traceability IDs</text>',
        '<text x="70" y="182" class="muted" font-size="17">The full state, viewport, source, and asset mapping is in handoff/screen-index.csv.</text>']
coords = [(70,230),(750,230),(70,625),(750,625)]
for (heading, ids), (x,y) in zip(sections, coords):
    height = 335 if len(ids) > 7 else 335
    idx += [f'<rect x="{x}" y="{y}" width="620" height="{height}" rx="16" fill="{palette["surface"]}" stroke="{palette["border"]}"/>',
            f'<text x="{x+26}" y="{y+43}" class="title" font-size="21">{escape(heading)}</text>']
    for i, sid in enumerate(ids):
        source_num = int(sid.split('-')[1])
        if sid.startswith('SE-'):
            titles = ['New Sale — Initial','Header Selected','Add Line Item','One Line Item','Multiple Line Items','Edit Line Item','Remove Line Item','No Applicable Price','Validation States','Permission Restricted','Unresolved Scenarios']
            title = titles[source_num-1]
        elif sid.startswith('PM-'):
            titles = ['Payment Overview','Customer Balance List','Customer Balance Detail','Payment Entry — Initial','Payment Entry — Sale Selected','Validation States','Payment History','Transaction Breakdown','Customer Balance Summary','Payment States','Unresolved Scenarios']
            title = titles[source_num-1]
        elif sid.startswith('RP-'):
            titles = ['Product Master List','Active Employees','All Employees','Employee Job History','Top Customers','Top Products','Top Sales']
            title = titles[source_num-1]
        else:
            titles = ['Eligible Superadmin','Admin Restricted','Regular User Restricted','Ineligible Superadmin']
            title = titles[source_num-1]
        col = i // 7
        row = i % 7
        xx = x + 26 + col*290
        yy = y + 83 + row*34
        idx += [f'<text x="{xx}" y="{yy}" fill="{palette["accent"]}" font-size="13" font-weight="700">{sid}</text>',
                f'<text x="{xx+60}" y="{yy}" class="muted" font-size="13">{escape(title)}</text>']
idx += ['</svg>']
(ASSETS / 'screen-index.svg').write_text('\n'.join(idx), encoding='utf-8')
run([MAGICK, str(ASSETS / 'screen-index.svg'), str(ASSETS / '00-screen-index.png')], check=True)

desktop = sorted((ASSETS / 'desktop').glob('*.png'))
if not desktop:
    raise SystemExit('Desktop screenshots are missing; render them before building the contact sheet.')
args = [MAGICK, 'montage', '-set', 'label', '%t', *map(str, desktop), '-font', 'DejaVu-Sans', '-pointsize', '10',
        '-background', '#f1f6f8', '-fill', '#10222e', '-geometry', '300x188+8+8', '-tile', '4x',
        str(ASSETS / '00-contact-sheet.png')]
run(args, check=True)
print(f'Built cover, screen-index image, and contact sheet ({len(desktop)} desktop screens).')
