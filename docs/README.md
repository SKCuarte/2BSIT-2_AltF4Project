# Project documentation

This directory separates project references by purpose. The application and
database source remain in `web/` and `db/`; `db/migrations/` is the schema
source of truth.

## Design

- [`design/system/`](design/system/) — Hope, Inc. design tokens and showcase.
- [`design/wireframes/`](design/wireframes/) — editable wireframe sources and
  handoffs; the customer wireframe collection keeps its original subfolders.
- [`design/mockups/`](design/mockups/) and
  [`design/prototypes/`](design/prototypes/) — historical visual mockups and
  static UI previews.
- [`design/reviews/`](design/reviews/) — usability reviews and implementation
  observations.
- [`design/specifications/`](design/specifications/) — feature design notes.
- [`design/landing-page/`](design/landing-page/) — landing-page references.

Design artifacts may describe proposals or historical states; they do not
override current application behavior, authorization rules, or database
migrations.

## Testing and sprint records

- [`testing/`](testing/) — quality plan, test cases, matrices, and reports,
  grouped by sprint where applicable.
- [`testing/QA-Test-Plan.md`](testing/QA-Test-Plan.md) — overarching QA plan;
  see the sprint folders for test cases and execution reports.
- [`sprints/`](sprints/) — sprint planning, progress, review, and retrospective
  records grouped by sprint.

## Requirements and references

- [`requirements/`](requirements/) — acceptance criteria and approved
  requirements.
- [`requirements/Acceptance-Criteria.md`](requirements/Acceptance-Criteria.md)
  — project acceptance criteria.
- [`requirements/Task-7-Rights-Management-Approval.md`](requirements/Task-7-Rights-Management-Approval.md)
  — approval status and safety boundaries for the rights-management work.
- [`database/references/`](database/references/) — legacy database documents;
  these are references, not executable migration sources.
- [`database/references/HopeDB_audit.sql.txt`](database/references/HopeDB_audit.sql.txt)
  — legacy audit reference; do not execute it as a migration or setup script.
- [`development/`](development/) — developer notes. The VS Code setup
  cheat-sheet is a preserved historical note for another repository; do not
  treat it as current project setup guidance.
