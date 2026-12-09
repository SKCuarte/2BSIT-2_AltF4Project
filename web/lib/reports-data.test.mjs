import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  formatEmployeeOption,
  formatReportDate,
  getEmployeeReportStatus,
  getLatestApplicablePrices,
  isActiveNotSeparated,
} from "./reports-data.mjs";

test("Product Master List price lookup uses the latest date on or before today", () => {
  const prices = getLatestApplicablePrices(
    [
      { prodcode: "ACTIVE", effdate: "2026-12-01", unitprice: "10.00" },
      { prodcode: "ACTIVE", effdate: "2026-12-09", unitprice: "12.00" },
      { prodcode: "ACTIVE", effdate: "2026-12-11", unitprice: "20.00" },
      {
        prodcode: "INACTIVE",
        effdate: "2026-12-08",
        unitprice: "7.50",
        is_deleted: true,
      },
      { prodcode: "UNPRICED", effdate: "2026-12-01", unitprice: null },
    ],
    "2026-12-10"
  );

  assert.equal(prices.get("ACTIVE"), "12.00");
  assert.equal(prices.get("INACTIVE"), "7.50");
  assert.equal(prices.get("UNPRICED"), null);
  assert.equal(prices.has("NO-PRICE"), false);
});

test("Active Employees require Active status, no soft deletion, and no separation date", () => {
  assert.equal(
    isActiveNotSeparated({
      status: "Active",
      is_deleted: false,
      sepdate: null,
    }),
    true
  );
  assert.equal(
    isActiveNotSeparated({
      status: "Active",
      is_deleted: false,
      sepdate: "2026-01-01",
    }),
    false
  );
  assert.equal(
    isActiveNotSeparated({
      status: "Inactive",
      is_deleted: false,
      sepdate: null,
    }),
    false
  );
  assert.equal(
    isActiveNotSeparated({
      status: "Active",
      is_deleted: true,
      sepdate: null,
    }),
    false
  );
});

test("Employee status and report date formatting preserve database values", () => {
  assert.equal(getEmployeeReportStatus("Active", false), "Active");
  assert.equal(getEmployeeReportStatus("Active", true), "Inactive");
  assert.equal(getEmployeeReportStatus("Inactive", false), "Inactive");
  assert.equal(formatReportDate("2026-12-10"), "12/10/2026");
  assert.equal(formatReportDate(null), "—");
  assert.equal(formatReportDate(""), "—");
});

test("Employee Job History options use actual employee number and available names", () => {
  assert.equal(
    formatEmployeeOption({
      empno: "E-001",
      firstname: "Maria",
      lastname: "Santos",
    }),
    "E-001 — Maria Santos"
  );
  assert.equal(
    formatEmployeeOption({
      empno: "E-002",
      firstname: null,
      lastname: null,
    }),
    "E-002"
  );
});

test("Print styles keep report title and rows while hiding navigation and actions", () => {
  const styles = readFileSync(
    new URL("../app/globals.css", import.meta.url),
    "utf8"
  );
  const printStyles = styles.slice(styles.lastIndexOf("@media print"));

  assert.match(printStyles, /\.um-sidebar/);
  assert.match(printStyles, /\.um-topbar/);
  assert.match(printStyles, /\.report-actions/);
  assert.match(printStyles, /\.report-heading h2/);
  assert.match(printStyles, /\.report-table/);
});
