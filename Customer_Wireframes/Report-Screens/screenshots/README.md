# Screenshot Register

All images are screenshots of the rendered local HTML prototypes, captured with Firefox Headless 161.0. No screenshot is fabricated or copied from another project. The editable sources are wireframes/reports.html and wireframes/audit-viewer.html.

## Desktop — 1600 × 1300 px

### Report results

- desktop/01-product-master-list.png
- desktop/02-active-employees.png
- desktop/03-all-employees.png
- desktop/04-employee-job-history.png
- desktop/05-top-customers.png
- desktop/06-top-products.png
- desktop/07-top-sales.png

### Report empty states

- desktop/01-product-master-list-empty.png
- desktop/02-active-employees-empty.png
- desktop/03-all-employees-empty.png
- desktop/04-employee-job-history-empty.png
- desktop/05-top-customers-empty.png
- desktop/06-top-products-empty.png
- desktop/07-top-sales-empty.png

### Report access states

- desktop/01-product-master-list-access-denied.png
- desktop/02-active-employees-access-denied.png
- desktop/03-all-employees-access-denied.png
- desktop/04-job-history-report-only.png — report right is present; JOBHISTORY_VIEW is absent.
- desktop/04-job-history-no-report.png — report right is absent.
- desktop/05-top-customers-access-denied.png
- desktop/06-top-products-access-denied.png
- desktop/07-top-sales-access-denied.png

### Audit access states

- desktop/audit-01-eligible-superadmin.png
- desktop/audit-02-admin-denied.png
- desktop/audit-03-user-denied.png
- desktop/audit-04-ineligible-superadmin.png

The eligible Superadmin capture shows the generic "Audit record fields" placeholder with "Awaiting DB Admin confirmation". Candidate database field names are not presented as table columns, and the proposed filters remain disabled.

## Tablet — 900 × 1400 px

- tablet/01-product-master-list.png
- tablet/02-active-employees.png
- tablet/03-all-employees.png
- tablet/04-employee-job-history.png
- tablet/05-top-customers.png
- tablet/06-top-products.png
- tablet/07-top-sales.png
- tablet/audit-01-eligible-superadmin.png

The navigation moves above the content, filters wrap, and tables retain labeled columns with scrolling available when needed.

## Mobile — 390 × 2200 px

- mobile/01-product-master-list.png
- mobile/02-active-employees.png
- mobile/03-all-employees.png
- mobile/04-employee-job-history.png
- mobile/05-top-customers.png
- mobile/06-top-products.png
- mobile/07-top-sales.png
- mobile/audit-01-eligible-superadmin.png

Navigation scrolls horizontally, filters stack, and report rows become labeled cards. Mobile captures use a taller viewport so the example tables and access notes remain visible in one review image.

## PDF compilation

exports/S4-UIX-03-Wireframes.pdf contains the 26 desktop captures as image-based pages. It is a visual review export; the HTML files remain the editable source. The PDF does not replace the interactive state switching in the prototypes. The Audit Log pages use the generic provisional table heading and do not present candidate database fields as columns.
