from pathlib import Path
from xml.sax.saxutils import escape
import subprocess
import shutil

ROOT=Path(__file__).parent
TOK={"bg":"#fbfcfd","surface":"#ffffff","soft":"#f1f6f8","text":"#10222e","muted":"#5d7080","border":"#e1e8ed","accent":"#0e5a6b","accent2":"#0a4653","pale":"#d9ecf0","success":"#18794e","successbg":"#e7f6ee","warn":"#8a5200","warnbg":"#fff3d6","danger":"#c0392b","dangerbg":"#fdecea","info":"#2458a6","infobg":"#eaf2ff","sidebar":"#0f2430","sideText":"#dbe7ee","sideMuted":"#8fa6b4","sideActive":"#16798d"}
FONT="Inter, 'Avenir Next', 'Segoe UI', sans-serif"

def esc(v): return escape(str(v))
def box(x,y,w,h,fill,rx=0,stroke=None,sw=1,opacity=None):
    a=f'x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}"'
    if stroke: a+=f' stroke="{stroke}" stroke-width="{sw}"'
    if opacity is not None: a+=f' opacity="{opacity}"'
    return f'<rect {a}/>'
def txt(x,y,s,size=13,color=None,weight=400,anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{color or TOK["text"]}" font-family="{FONT}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{esc(s)}</text>'
def rule(x1,y1,x2,y2,color=None,sw=1): return f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color or TOK["border"]}" stroke-width="{sw}"/>'
def button(x,y,label,kind="primary",w=None,h=38):
    w=w or max(76,len(label)*7+28)
    styles={"primary":(TOK["accent"],"#fff",None),"secondary":(TOK["surface"],TOK["text"],TOK["border"]),"danger":(TOK["danger"],"#fff",None),"disabled":(TOK["soft"],"#9aa9b2",TOK["border"]),"link":("none",TOK["accent"],None)}
    bg,fg,bd=styles[kind]
    return (box(x,y,w,h,bg,7,bd) if bg!="none" else "")+txt(x+w/2,y+h/2+5,label,12,fg,600,"middle")
def badge(x,y,label,kind="neutral",w=None):
    bg,fg={"active":(TOK["successbg"],TOK["success"]),"inactive":(TOK["warnbg"],TOK["warn"]),"info":(TOK["infobg"],TOK["info"]),"neutral":(TOK["soft"],TOK["muted"])}[kind]
    w=w or max(58,len(label)*7+20)
    return box(x,y,w,24,bg,12)+txt(x+w/2,y+16,label,10,fg,650,"middle")
def notice(x,y,w,title,body,kind="info",h=68):
    bg,fg,bar={"info":(TOK["infobg"],TOK["info"],TOK["info"]),"warning":(TOK["warnbg"],TOK["warn"],"#f2a541"),"danger":(TOK["dangerbg"],TOK["danger"],TOK["danger"]),"success":(TOK["successbg"],TOK["success"],TOK["success"])}[kind]
    return box(x,y,w,h,bg,8)+box(x,y,4,h,bar,2)+txt(x+17,y+23,title,11,fg,700)+txt(x+17,y+45,body,11,TOK["text"],400)
def ddata(mod):
    if mod=="Department":
        return ("Departments","Department","Department ID","Department Name","Add Department","Edit Department","Delete Department",[
          ("D-001","Engineering","Active","CREATED system 2026-01-01 9:00 AM"),("D-002","Sales","Active","CREATED system 2026-01-01 9:00 AM"),("D-003","Human Resources","Active","CREATED system 2026-01-01 9:00 AM"),("D-004","Finance","Inactive","DELETED user2 2026-10-13 1:01 PM")])
    return ("Jobs","Job","Job ID","Job Title","Add Job","Edit Job","Delete Job",[
      ("J-001","Software Engineer","Active","CREATED system 2026-01-01 9:00 AM"),("J-002","Sales Manager","Active","CREATED system 2026-01-01 9:00 AM"),("J-003","HR Specialist","Active","EDITED user1 2026-10-13 1:01 PM"),("J-004","Accountant","Inactive","DELETED user2 2026-10-13 1:01 PM")])
STATES=[
("01-active-list-user","Active list · regular User","list-user"),("02-admin-list","All statuses · Admin (explicit rights)","list-admin"),
("03-search-results","Search results","search"),("04-empty-list","Empty state","empty"),("05-no-search-results","No matching results","no-results"),
("06-create-form","Create form","create"),("07-required-validation","Required field validation","required"),("08-invalid-input","Invalid input feedback","invalid"),
("09-create-success","Create success feedback","create-success"),("10-edit-form","Pre-populated edit form","edit"),("11-edit-success","Edit success feedback","edit-success"),
("12-deactivate-confirm","Deactivate confirmation","deactivate-confirm"),("13-inactive-state","Resulting Inactive state","inactive"),
("14-restore-gated","Restore action gated","restore-gated"),("15-restore-confirm","Restore confirmation concept","restore-confirm"),("16-restored-success","Restored Active result concept","restored"),
("17-permission-restricted","Permission restricted","restricted"),("18-responsive","Responsive narrow layout","responsive"),
("19-superadmin-list","Superadmin list · inherited catalogue rights","superadmin-list")]
def shell(mod,viewer):
    active="Departments" if mod=="Department" else "Jobs"
    s=box(0,0,1440,1024,TOK["bg"])+box(0,0,250,1024,TOK["sidebar"])
    s+=box(22,22,38,38,TOK["accent"],10)+txt(41,48,"H",19,"#fff",700,"middle")+txt(72,39,"Hope, Inc.",16,TOK["sideText"],700)+txt(72,57,"ERP WORKSPACE",9,TOK["sideMuted"],600)
    s+=txt(26,112,"WORKSPACE",10,TOK["sideMuted"],700)
    for yy,label in [(150,"Dashboard"),(195,"Human Resources"),(240,"Customers"),(285,"Products"),(330,"Sales"),(375,"Reports")]:
        if label=="Human Resources": s+=box(12,yy-24,226,38,TOK["sideActive"],7)
        s+=txt(34,yy,label,13,TOK["sideText"] if label=="Human Resources" else TOK["sideMuted"],600 if label=="Human Resources" else 500)
    s+=txt(41,427,"›",19,TOK["sideText"],600)+txt(62,425,"Employees",12,TOK["sideText"],500)
    for yy,label in [(464,"Departments"),(501,"Jobs")]:
        s+=txt(41,yy,"›",19,TOK["sideText"],600)+txt(62,yy-2,label,12,TOK["sideText"] if label==active else TOK["sideMuted"],600 if label==active else 500)
    s+=rule(16,947,234,947,"#29404a")+box(28,966,34,34,"#2f5662",17)+txt(45,988,"U",13,"#fff",700,"middle")+txt(72,980,viewer,12,TOK["sideText"],600)+txt(72,997,"Human Resources",10,TOK["sideMuted"])
    s+=box(250,0,1190,72,TOK["surface"])+rule(250,72,1440,72)+txt(286,43,"☰",18,TOK["muted"])+txt(1320,42,"Help",12,TOK["muted"])+txt(1386,42,"●",11,TOK["accent"])
    s+=txt(286,105,f"Human Resources  /  {mod}",12,TOK["muted"])+txt(286,147,f"{mod} Management",24,TOK["text"],700)
    s+=txt(286,174,"Manage organization structure and job titles.",12,TOK["muted"])+badge(1227,113,viewer,"info",148)
    return s
def list_panel(mod,admin,mode,action_mode):
    plural,singular,idlabel,namelabel,addright,editright,delright,rows=ddata(mod)
    x,y,w=286,245,1118
    search={"search":"Eng" if mod=="Department" else "Engineer","no-results":"zz-not-found"}.get(mode,"")
    empty=mode=="empty"; nores=mode=="no-results"
    if mode=="inactive": rows=[(rows[0][0],rows[0][1],"Inactive","DELETED user2 2026-10-13 1:01 PM")]
    if mode=="restored-state": rows=[rows[0],rows[1],rows[2],(rows[-1][0],rows[-1][1],"Active","[restore stamp format unresolved]")]
    if mode=="restore-gated": rows=[rows[-1]]
    if mode=="restricted": rows=[rows[0]]
    if not admin: rows=[r for r in rows if r[2]=="Active"]
    if mode=="search": rows=[r for r in rows if search.lower() in r[0].lower() or search.lower() in r[1].lower()]
    if empty or nores: rows=[]
    s=box(x,y,w,630,TOK["surface"],12,TOK["border"])+txt(x+24,y+34,"Records",15,TOK["text"],700)
    s+=txt(x+24,y+57,"Active and inactive records" if admin else "Active records",11,TOK["muted"])
    s+=box(x+24,y+76,470,40,TOK["surface"],7,TOK["border"])+txt(x+42,y+102,"⌕",18,TOK["muted"])
    s+=txt(x+70,y+101,search or "Search by ID or name",12,TOK["text"] if search else TOK["muted"])
    if admin: s+=box(x+706,y+76,180,40,TOK["surface"],7,TOK["border"])+txt(x+724,y+101,"All statuses  ▾",12,TOK["text"],500)
    if "Add" in action_mode: s+=button(x+908,y+77,"+  Add "+singular,"primary",184)
    s+=box(x+1,y+133,w-2,43,TOK["soft"])
    cols=[(x+24,idlabel),(x+183,namelabel)]
    if admin: cols += [(x+588,"Status"),(x+716,"Latest action stamp")]
    cols += [(x+w-105,"Actions")]
    for xx,label in cols: s+=txt(xx,y+161,label,11,TOK["muted"],700)
    if empty or nores:
        s+=txt(x+w/2,y+274,"No active records yet" if empty else "No results found",18,TOK["text"],650,"middle")
        s+=txt(x+w/2,y+305,"Create the first record when Add access is granted." if empty else "Try another ID or name. Inactive records remain hidden from regular Users.",11,TOK["muted"],400,"middle")
        if empty and "Add" in action_mode: s+=button(x+w/2-75,y+330,"+ Add "+singular,"primary",150)
    else:
        yy=y+176
        for rid,name,status,stamp in rows:
            s+=rule(x+1,yy+56,x+w-1,yy+56)+txt(x+24,yy+33,rid,12,TOK["text"],600)+txt(x+183,yy+33,name,12,TOK["text"],500)
            if admin:
                s+=badge(x+588,yy+14,status,status.lower(),78)+txt(x+716,yy+29,stamp,10,TOK["muted"])
            if action_mode=="restricted": s+=button(x+w-104,yy+10,"Edit","disabled",72,34)
            elif action_mode=="none": s+=txt(x+w-92,yy+33,"—",13,TOK["muted"])
            elif status=="Inactive" and admin:
                s+=button(x+w-174,yy+10,"Edit","secondary",64,34)+button(x+w-99,yy+10,"Restore","disabled",86,34)
            else:
                s+=button(x+w-108,yy+10,"Edit","link",76,34)
                if admin and status=="Active": s+=button(x+w-202,yy+10,"Deactivate","link",100,34)
            yy+=57
        s+=rule(x+1,y+486,x+w-1,y+486)
    s+=rule(x+1,y+574,x+w-1,y+574)+txt(x+24,y+602,f"Showing {len(rows)} records",11,TOK["muted"])+txt(x+w-25,y+602,"Rows per page: 10   ‹   1   ›",11,TOK["muted"],400,"end")
    return s
def list_page(mod,mode):
    admin=mode in ("list-admin","inactive","restore-gated","restored-state","superadmin-list")
    viewer="Admin" if mode=="list-admin" else ("Superadmin" if mode=="superadmin-list" else ("Admin" if mode in ("inactive","restore-gated","restored-state") else "User"))
    if mode=="list-user" or mode in ("search","empty","no-results"): viewer="User"
    action="Add Edit Delete" if mode in ("list-admin","superadmin-list") else ("Edit" if mode in ("list-user","search") else ("none" if mode in ("empty","no-results") else ("restricted" if mode=="restricted" else "Add Edit Delete")))
    s=shell(mod,viewer)+list_panel(mod,admin,mode,action)
    y=900
    plural,singular,idlabel,namelabel,addr,editr,delr,rows=ddata(mod)
    msg={
      "list-user":("Visibility rule","Active only; this example grants Edit to illustrate the action. It defines no role preset. Status and stamp are hidden.","info"),
      "list-admin":("Admin visibility","Admins see both statuses and stamps; controls need explicit assigned rights. This example assumes Add, Edit and Delete are assigned.","info"),
      "superadmin-list":("Superadmin visibility","Superadmin receives existing catalogue rights implicitly. Admin rights are explicit; the effective permission source differs.","info"),
      "search":("Search behavior","Search matches ID or name/title. Regular Users receive Active matches only; inactive records stay hidden.","info"),
      "empty":("Empty state","Shown when no visible Active records exist. Add appears only when the canonical Add right is granted.","info"),
      "no-results":("Search state","No visible match. Search must not reveal hidden inactive records to a regular User.","info"),
      "inactive":("Inactive record","Status is Inactive. The record remains stored; related assignments / Job History references are retained.","warning"),
      "restored-state":("Restored · now Active","The record remains stored. Restore stamp format is unresolved; sample state only.","success"),
      "restore-gated":("UNRESOLVED — Confirm the existing permission mapping with the project team before implementation.","Delete does not grant Restore. Keep Restore unavailable until an authorized mapping is confirmed.","warning"),
      "restricted":("Permission-restricted example","This viewer lacks Edit access; the action is disabled/omitted. Effective rights determine controls.","warning")}
    title,body,kind=msg.get(mode,("Access rules","List/View permission is not in the canonical rights catalogue; authorization remains unresolved.","warning"))
    s+=notice(286,y,1118,title,body,kind,70)
    s+=txt(286,1001,f"Permission key: [A] {addr}  ·  [E] {editr}  ·  [D] {delr}",10,TOK["muted"],500)
    if mode in ("list-admin","superadmin-list"): s+=txt(286,1016,"Admin rights are explicit; Superadmin inherits catalogue rights. Stamp text is representative sample data.",9,TOK["muted"])
    return s
def field(x,y,label,value,hint,error="",required=False,w=482):
    s=txt(x,y,label+(" *" if required else ""),12,TOK["text"],600)+box(x,y+12,w,42,"#fffafa" if error else TOK["surface"],7,TOK["danger"] if error else TOK["border"],1.3)+txt(x+13,y+39,value or "",13,TOK["text"] if value else "#8b9aa3")
    s+=txt(x,y+73,error,10,TOK["danger"],500) if error else txt(x,y+73,hint,10,TOK["muted"])
    return s
def form_page(mod,mode):
    plural,singular,idlabel,namelabel,addright,editright,delright,rows=ddata(mod)
    editing=mode in ("edit","edit-success"); success=mode in ("create-success","edit-success")
    viewer="Admin" if editing else "User"
    s=shell(mod,viewer)+box(286,224,1118,672,TOK["surface"],12,TOK["border"])
    s+=txt(316,268,("Edit " if editing else "Create ")+singular,18,TOK["text"],700)
    s+=txt(316,292,"Fields marked * are required. ID is stored as entered; no prefix format is enforced.",11,TOK["muted"])+rule(316,314,1374,314)
    if success: s+=notice(316,332,1058,"Saved successfully",f"{singular} record saved. New records start Active; the application maintains the latest-action stamp.","success",64)
    top=443 if success else 365
    rid,name=("D-001","Engineering") if mod=="Department" else ("J-001","Software Engineer")
    if mode=="edit-success": name="Product Engineering" if mod=="Department" else "Senior Software Engineer"
    if mode=="create-success": rid="D-005" if mod=="Department" else "J-005"; name="Operations" if mod=="Department" else "Data Analyst"
    iderr="Enter an ID." if mode=="required" else ("ID already exists." if mode=="invalid" else "")
    nameerr="Maximum length is 20 characters." if mode=="invalid" else ""
    invalid_name="Department Name Longer Than Twenty" if mod=="Department" else "Senior Principal Software Engineer"
    idvalue="" if mode=="required" else (rid if editing or success or mode=="invalid" else "")
    namevalue=invalid_name if mode=="invalid" else (name if editing or success else "")
    s+=field(316,top,idlabel,idvalue,"Required · unique · max 5 characters",iderr,True)
    s+=field(840,top,namelabel,namevalue,"Optional in current schema · max 20 characters",nameerr)
    formtop=541 if success else 463
    if editing:
        s+=txt(316,formtop+26,"Status",12,TOK["text"],600)+box(316,formtop+38,482,42,TOK["soft"],7,TOK["border"])+txt(330,formtop+64,"Active  ·  managed by lifecycle action",11,TOK["muted"])
        s+=txt(840,formtop+26,"Latest action stamp",12,TOK["text"],600)+box(840,formtop+38,482,42,TOK["soft"],7,TOK["border"])+txt(854,formtop+64,"EDITED user1 2026-10-13 1:01 PM",10,TOK["muted"])
    if mode=="required": s+=notice(316,550,1006,"Validation","Save with blank ID is blocked. Show the inline error and announce it to assistive technology.","danger",66)
    elif mode=="invalid": s+=notice(316,550,1006,"Validation","Duplicate ID and overlength name are sample invalid values. Keep entered values and mark the affected fields.","danger",66)
    elif not success: s+=notice(316,550,1006,"Data behavior","Status starts Active and is not editable here. Name/title is nullable in schema; confirm whether the product requires it.","info",66)
    s+=rule(316,formtop+153,1374,formtop+153)+button(316,formtop+177,"Cancel","secondary",92)+button(1200,formtop+177,"Save Changes" if editing else "Save","primary",164)
    s+=txt(316,formtop+231,f"[{'E' if editing else 'A'}] {editright if editing else addright}",10,TOK["muted"],500)
    return s
def modal_page(mod,mode):
    plural,singular,*_=ddata(mod)
    base="restored-state" if mode=="restored" else "inactive"
    s=list_page(mod,base)+box(250,72,1190,952,"#0f2430",0,None,1,.36)
    specs={
      "deactivate-confirm":("Confirm action","Deactivate this "+singular.lower()+"?","It will become Inactive and remain stored. Related records are retained.","No assignment or Job History reference is physically deleted.","Deactivate","danger"),
      "inactive-state":("Action complete",singular+" deactivated","Status changed to Inactive. The record remains stored.","Related references are retained; no physical deletion or cascade is implied.","Done","primary"),
      "restore-confirm":("Review required","Restore this "+singular.lower()+"?","After authorization is resolved, the record would return to Active.","UNRESOLVED — Delete does not grant Restore. Confirm mapping first.","Restore (gated)","disabled"),
      "restored":("Review required",singular+" restored","The record is Active again and remains stored with related references.","Concept result only. Restore right and stamp format need confirmation.","Done","primary")}
    chip,title,body,detail,action,kind=specs[mode]
    s+=box(500,360,520,298,TOK["surface"],14,TOK["border"])+badge(532,386,chip,"info" if chip=="Confirm action" else "inactive",124)
    s+=txt(532,447,title,20,TOK["text"],700)+txt(532,481,body,12,TOK["muted"])
    s+=box(532,506,456,60,TOK["warnbg"] if mode in ("restore-confirm","restored") else TOK["soft"],8)+txt(548,530,detail,10,TOK["warn"] if mode in ("restore-confirm","restored") else TOK["text"],500)
    s+=button(744,588,"Cancel","secondary",88)+button(844,588,action,kind,144)
    return s
def responsive(mod):
    plural,singular,*_=ddata(mod); rows=ddata(mod)[-1]
    s=shell(mod,"Admin")+txt(286,222,"At ≤ 860 px, the existing sidebar starts closed and opens as an overlay.",12,TOK["muted"])+box(286,245,1080,630,TOK["soft"],12,TOK["border"])
    s+=box(574,260,504,585,"#10222e",30)+box(588,274,476,557,TOK["bg"],20)+box(588,274,476,58,TOK["surface"],18)
    s+=txt(614,310,"☰",18,TOK["muted"])+txt(655,310,"Hope, Inc.",14,TOK["text"],700)+txt(1036,310,"●",11,TOK["accent"])
    s+=txt(612,365,singular+" Management",18,TOK["text"],700)+txt(612,387,"Human Resources / "+singular,10,TOK["muted"])
    s+=box(612,402,428,37,TOK["surface"],7,TOK["border"])+txt(628,426,"Search ID or name…",10,TOK["muted"])+button(612,450,"+ Add "+singular,"primary",126,34)
    for i,r in enumerate(rows[:2]):
        yy=499+i*128
        s+=box(612,yy,428,113,TOK["surface"],9,TOK["border"])+txt(628,yy+24,r[0]+" · "+r[1],11,TOK["text"],650)+badge(628,yy+35,r[2],r[2].lower(),70)
        s+=txt(628,yy+78,"Latest action: "+r[3],8,TOK["muted"])+txt(1022,yy+94,"Edit · More",9,TOK["accent"],600,"end")
    for i,t in enumerate(["Mobile cards preserve key fields.","Admin status and stamp remain visible.","Regular User view omits status and stamp.","Forms stack to one column; dialogs fit viewport."]):
        s+=txt(320,300+i*30,"• "+t,11,TOK["muted"])
    return s
def draw(mod,state):
    key,label,mode=state
    if mode in ("list-user","list-admin","superadmin-list","search","empty","no-results","inactive","restore-gated","restricted"): s=list_page(mod,mode)
    elif mode in ("create","required","invalid","create-success","edit","edit-success"): s=form_page(mod,mode)
    elif mode in ("deactivate-confirm","restore-confirm"): s=modal_page(mod,mode)
    elif mode=="inactive-state": s=list_page(mod,"inactive")
    elif mode=="restored": s=list_page(mod,"restored-state")
    elif mode=="responsive": s=responsive(mod)
    else: s=list_page(mod,"list-user")
    s+=box(250,1008,1190,16,TOK["pale"])+txt(270,1020,label+" · Proposed wireframe; verify effective rights and unresolved rules before implementation.",9,TOK["accent2"],500)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1024" viewBox="0 0 1440 1024">{s}</svg>'
def feature_docs(folder,mod):
    plural,singular,idlabel,namelabel,addright,editright,delright,rows=ddata(mod)
    states="\n".join(f"| {i:02} | {key} | {label} |" for i,(key,label,mode) in enumerate(STATES,1))
    sample="\n".join(f"| {r[0]} | {r[1]} | {r[2]} | {r[3]} |" for r in rows)
    readme=f"""# {singular} Management — S3-UIX-01

Reviewer-ready, editable SVG wireframes and a PDF package for the Sprint 3 {singular} module. The screens follow Hope, Inc.'s existing Avenir/Segoe UI font stack, teal accent, dark Human Resources sidebar, semantic status colors, and established table/form styles.

## Package map

- wireframes/{singular.lower()}-management.pdf — ordered screen package.
- wireframes/svg/ — editable SVG source, one screen per state.
- wireframes/png/ — rendered screen previews.
- wireframes/contact-sheet.png — screen index.
- interaction-states.md — transitions, behavior and open questions.
- permissions.md — rights mapping and visible unresolved annotations.
- figma-status.md — Figma file and import status.

## How to review

Open the module PDF in order or use the contact sheet and numbered state names. Department is first in the parent package, then Job. Annotations marked UNRESOLVED need project confirmation before implementation. Status values are exactly Active and Inactive. Disabled controls communicate gated/unavailable actions, not an implied permission.

## State index

| # | State file | State |
|---|---|---|
{states}

## Representative sample data

These repository sample records and stamps are examples, not new transactions.

| ID | Name / title | Status | Latest action stamp |
|---|---|---|---|
{sample}

## Review decisions needed

1. Confirm whether the existing Delete {singular} right maps to soft deactivation.
2. Confirm who can view/list records; no {singular} View right exists in the canonical catalogue.
3. Define an authorized Restore mapping; Delete does not imply Restore.
4. Confirm whether name/title should remain optional; the current database schema permits NULL.
5. Confirm the stamp action format for restoration.

"""
    (folder/"README.md").write_text(readme,encoding="utf-8")
    (folder/"interaction-states.md").write_text(f"""# {singular} interaction states

## Navigation and flow

Human Resources → {singular} opens the list. Search filters by ID and {('department name' if mod=='Department' else 'job title')}. Create and Edit open the corresponding form states. Cancel returns to the list without saving. Save shows inline validation when invalid and success feedback when valid.

List → Deactivate → confirmation → set status to Inactive → Admin/Superadmin list shows the resulting Inactive badge and latest action stamp. This is logical deactivation only: the row stays in storage and related assignments or Job History references are retained.

Inactive row → Restore is intentionally gated. The mock confirmation and Active result are concept states for review only. Do not enable until project team confirms a Restore authorization mapping and stamp format.

## Numbered transition map

1. Open list: state 01 (regular User, Active only), state 02 (Admin with explicit grants), or state 19 (Superadmin with inherited catalogue rights).
2. Search: state 03 shows matching visible records; state 05 shows no match; state 04 covers a truly empty Active set.
3. Create: state 06 → state 07 for missing required ID or state 08 for invalid values → state 09 after valid Save. Cancel returns to the list.
4. Edit: state 10 → state 11 after Save Changes. Cancel returns without saving.
5. Deactivate: state 02 → state 12 confirmation → state 13 with the record shown Inactive. The latest stamp example is illustrative only.
6. Restore: state 14 shows the gated action → state 15 confirmation concept → state 16 shows the record Active after a hypothetical authorized restore. Do not wire this flow until the mapping is resolved.
7. Missing right: state 17 shows the restricted action treatment. State 18 documents the narrow layout.

## State coverage

Default active list, administrator list, search matches, empty list, no matches, create/edit forms, required/invalid/success feedback, deactivate confirmation/result, inactive visibility, gated restore, restricted action, and narrow viewport are included. Every transition is numbered in the state filenames and listed in the PDF.

## Data behavior

- {idlabel}: required, unique primary key, varchar(5); UI length is at most 5 and no input pattern is invented.
- {namelabel}: nullable varchar(20) in the current schema. Wireframe marks it optional pending product confirmation.
- Status values: Active and Inactive. New records start Active; edit form does not directly change lifecycle status.
- Stamp stores the latest action summary; list examples are sample data only.
- Deactivation changes status and retains the row. No physical deletion or automatic cascade is implied.
""",encoding="utf-8")
    (folder/"permissions.md").write_text(f"""# {singular} permissions

## Canonical rights in the repository

| Action | Existing right | Wireframe marker |
|---|---|---|
| Create | {addright} | [A] |
| Edit | {editright} | [E] |
| Soft deactivate | {delright} is a proposed mapping; confirm before implementation | [D] |
| View/list | No View right found | UNRESOLVED |
| Restore | No Restore right found | UNRESOLVED |

UNRESOLVED — Confirm the existing permission mapping with the project team before implementation.

The catalogue contains no View or Restore right. Do not create a new right, assume view access, or treat Delete permission as Restore permission. The UI keeps list structure usable while the authorization behavior is reviewed.

Controls appear only when the matching existing right is effective. Admin access is explicitly assigned. The current application rules grant Superadmin implicit catalogue rights; do not extend that rule to Admin. Restore is not rendered as an enabled action.

Regular Users see Active records only and do not see administrative status/stamp information. Admins see both statuses and latest stamps. List visibility authorization itself remains unresolved because there is no View right.

The sample Admin board assumes Add, Edit and Delete have been explicitly assigned to illustrate those controls; it does not prescribe role grants.
""",encoding="utf-8")
    (folder/"figma-status.md").write_text("""# Figma status

Figma file: https://www.figma.com/design/iNgdN1KqcAVP6Y2hNQsmr5

The file contains the Hope visual foundation and all 19 states for this module, captured as individual pages in Department-then-Job order. The web capture uses raw frames; the companion PDF and editable SVG sources are included in this feature folder.

The connected account exposed only its available team during this session. Access for the repository team could not be verified because the connected Figma tools do not expose file-sharing controls or the repository team's member list. Use the file link to review; share permissions may need to be set by a team owner.

The Department and Job state files in this package are the authoritative complete local handoff. Import or complete remaining Figma pages when the connected Figma edit quota is available.
""",encoding="utf-8")
    (folder/"wireframes"/"INDEX.md").write_text(f"""# {singular} wireframe navigation

1. Open {singular.lower()}-management.pdf for the ordered flow.
2. Source and image filenames use two-digit sequence numbers.
3. SVG files are editable source; PNG files are review previews.
4. Contact sheet summarizes states.
5. Rights and unresolved decisions are in ../permissions.md.
""",encoding="utf-8")
def build_feature(mod):
    folder=ROOT/(mod+"_Management"); svgdir=folder/"wireframes"/"svg"; pngdir=folder/"wireframes"/"png"; pdfdir=folder/"wireframes"/"pdf-pages"
    for p in (svgdir,pngdir,pdfdir): p.mkdir(parents=True,exist_ok=True)
    pages=[]
    for state in STATES:
        key,label,mode=state
        svg=svgdir/(key+".svg"); png=pngdir/(key+".png"); pdf=pdfdir/(key+".pdf")
        svg.write_text(draw(mod,state),encoding="utf-8")
        subprocess.run(["rsvg-convert","-o",str(png),str(svg)],check=True)
        subprocess.run(["rsvg-convert","-f","pdf","-o",str(pdf),str(svg)],check=True)
        pages.append(str(pdf))
    final=folder/"wireframes"/(mod.lower()+"-management.pdf")
    subprocess.run(["pdfunite",*pages,str(final)],check=True)
    shutil.rmtree(pdfdir)
    thumbs=[str(pngdir/(s[0]+".png")) for s in STATES]
    subprocess.run(["montage",*thumbs,"-thumbnail","360x256","-tile","4x","-geometry","+12+18","-background","#e7eef1",str(folder/"wireframes"/"contact-sheet.png")],check=True)
    feature_docs(folder,mod)
    return folder
if __name__=="__main__":
    for module in ("Department","Job"): print(build_feature(module))
