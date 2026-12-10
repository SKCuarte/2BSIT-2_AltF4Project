import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUDIT_LOG_PAGE_SIZE,
  normalizeAuditLogRows,
  paginateAuditLogRows,
  parseAuditLogQuery,
} from "./audit-log.mjs";

test("parses combined audit-log filters and a page number", () => {
  const parsed = parseAuditLogQuery(new URLSearchParams(
    "startDate=2026-12-01&endDate=2026-12-10&actor=admin%40example.com&table=app_user&action=EDIT&page=2"
  ));

  assert.deepEqual(parsed, {
    filters: {
      startDate: "2026-12-01",
      endDate: "2026-12-10",
      actor: "admin@example.com",
      tableName: "app_user",
      action: "EDIT",
    },
    page: 2,
  });
});

test("rejects invalid dates, reversed date ranges, unsafe filters and pages", () => {
  for (const query of [
    "startDate=2026-02-30",
    "startDate=2026-12-10&endDate=2026-12-01",
    `actor=${"x".repeat(321)}`,
    "table=%00",
    "page=0",
    "page=1.5",
  ]) {
    assert.ok("error" in parseAuditLogQuery(new URLSearchParams(query)), query);
  }
});

test("normalizes only the approved audit fields and rejects malformed rows", () => {
  const normalized = normalizeAuditLogRows([{
    audit_identifier: "42",
    occurred_at: "2026-12-10T02:00:00.000Z",
    table_name: "app_user",
    action: "EDIT",
    actor: "superadmin@example.invalid",
    record_key: "7",
    old_values: { password_hash: "do-not-return" },
    new_values: { access_token: "do-not-return" },
  }]);

  assert.deepEqual(normalized, [{
    audit_identifier: "42",
    occurred_at: "2026-12-10T02:00:00.000Z",
    table_name: "app_user",
    action: "EDIT",
    actor: "superadmin@example.invalid",
    record_key: "7",
  }]);
  assert.equal(normalizeAuditLogRows([{ ...normalized[0], audit_identifier: 0 }]), null);
});

test("paginates newest-first query results and handles empty results", () => {
  const rows = Array.from({ length: AUDIT_LOG_PAGE_SIZE + 1 }, (_, index) => ({
    audit_identifier: String(index + 1),
  }));
  const secondPage = paginateAuditLogRows(rows, 2);

  assert.equal(secondPage.total, AUDIT_LOG_PAGE_SIZE + 1);
  assert.equal(secondPage.totalPages, 2);
  assert.equal(secondPage.entries.length, 1);
  assert.equal(secondPage.entries[0].audit_identifier, "51");
  assert.equal(paginateAuditLogRows(rows, 99).page, 2);
  assert.deepEqual(paginateAuditLogRows([], 1), {
    entries: [],
    page: 1,
    pageSize: AUDIT_LOG_PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
});
