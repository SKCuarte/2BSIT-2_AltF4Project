# Responsive Behavior

## Reference viewports

| Layout | Capture size |
|---|---:|
| Desktop | 1440 × 900 |
| Tablet | 768 × 1024 |
| Mobile | 390 × 844 |

The source CSS remains the implementation reference. UIX-04 captures are generated from those responsive styles without scaling desktop screenshots.

## Shared shell

- Desktop uses the established dark Hope sidebar and top context bar.
- At the source breakpoints, navigation becomes a horizontal scrollable menu and the content uses the available width.
- Mobile keeps section navigation available, stacks page headings, filters, and actions, and avoids relying on color alone for status.
- Existing CSS provides focus-visible styling and standard control heights. A touch target larger than the source style may be a useful implementation recommendation, but is not an approved acceptance criterion in these UIX sources.

## Sales Entry and Line Items

- Header fields stack as width narrows.
- Sales line tables use horizontal scroll at intermediate widths and labeled product cards on mobile.
- Product identity, quantity, applicable price, line amount, and row actions remain identifiable in the small-screen layout.
- Sale summary and footer actions remain below the associated details. No action or value is introduced for mobile only.

## Payment and Customer Balance

- Summary cards reduce columns and stack on mobile.
- Entry controls stack; balance/history tables use horizontal scrolling or labeled cards according to source CSS.
- Sale, customer, payment date/amount, status, and calculated balance remain visible as distinct concepts.
- Unresolved and inactive-record notes remain text-labeled at every size.

## Reports

- Filter fields stack at phone width; report result tables become labeled cards.
- Print and Save as PDF stay visible in the interactive report header. Print CSS removes navigation and interactive controls and preserves the authorized result fields.
- Job History salary visibility remains subject to both rights at every viewport and in print/PDF output.

## Audit Viewer

- The audit table uses a generic "Audit record fields" placeholder; proposed filters remain disabled and visibly marked for DB Admin confirmation.
- Restricted access screens do not reveal audit fields or values at any size.
- Long field values may wrap; the source does not establish pagination or detail expansion.

## Verification

The screenshot index records every generated viewport and source state. The source module CSS is editable under `mockups/`; no production layout code was modified.
