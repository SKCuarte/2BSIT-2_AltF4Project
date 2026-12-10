# Review Evidence

## Public entry page captures

- [UIX5-SHARED-REF-001 — desktop, 1440 × 900](shared/UIX5-SHARED-REF-001-login-entry-initial-render.png)
- [UIX5-SHARED-REF-002 — tablet, 768 × 1024](shared/UIX5-SHARED-REF-002-login-entry-tablet.png)
- [UIX5-SHARED-REF-003 — mobile, 390 × 844](shared/UIX5-SHARED-REF-003-login-entry-mobile.png)
- [UIX5-SHARED-003 — malformed copyright symbol](shared/UIX5-SHARED-003-copyright-encoding.png)

Firefox headless captured the public `/login` entry page before the client-side sign-in dialog appears. These genuine screenshots do not demonstrate authenticated modules or record data. No account was used for the captures and no form was submitted. The user reports a Superadmin session, but the local computer-use runtime repeatedly returned `runtime_unavailable` (“This terminal could not connect to Orca”), so that window could not be inspected. The local server became available after the initial source review. A `.env.local` file exists, but it was not read; the database target was not verified as disposable and no database query was made.

The source-observations document links findings to the exact route, component, schema, or project reference inspected. Source links are not proof of rendered behavior. Only the public entry page was rendered; module responsive behavior, keyboard use, contrast, assistive technology, and role-dependent presentation remain unreviewed.

The Next.js development indicator is visible at the lower-left in these captures. It is development tooling, not application chrome. Existing S3/S4 mockup screenshots are not copied here because they are design references, not screenshots of the running implementation.
