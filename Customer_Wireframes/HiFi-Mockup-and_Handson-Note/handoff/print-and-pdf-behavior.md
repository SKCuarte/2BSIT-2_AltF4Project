# Print and Save as PDF Behavior

## Reports

All seven report prototypes have Print and Save as PDF controls. In the source UIX-03 prototype both invoke the browser print dialog; choose “Save as PDF” in the dialog to produce a browser export. The mockup does not query or generate report data.

For printed/PDF-ready output, the source CSS:

- Hides application navigation, screen switchers, buttons, and other interactive controls.
- Retains the report title, criteria/filter context, and read-only result table.
- Uses landscape A4 with margins and allows the result table to use page width.
- Preserves report permission and field visibility; output must not bypass access checks.
- Keeps salary absent unless both `REPORT_EMPLOYEE_JOB_HISTORY` and `JOBHISTORY_VIEW` are effective.

The exact page-break behavior, long-table pagination, date/time presentation, and output header/footer are not fully specified and remain open where listed in the ambiguity register.

## Sales and Payment

No print/export control is added to Sales or Payment/Balance because their source UIX packages do not establish one for these screens. The task package PDFs are static design-review compilations of rendered screenshots, not operational Sales or Payment exports.

## Audit Viewer

The Audit Viewer remains on-screen only. No print, PDF, CSV, or other export control is present. Audit output authorization and safe-field policy have not been approved.
