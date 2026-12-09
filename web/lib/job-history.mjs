/**
 * @template {{effdate: string, is_deleted: boolean}} T
 * @param {T[]} rows
 * @param {string} asOfDate
 * @returns {T|null}
 */
export function findCurrentJobHistory(rows, asOfDate) {
  return rows
    .filter((row) => !row.is_deleted && row.effdate <= asOfDate)
    .sort((left, right) =>
      right.effdate.localeCompare(left.effdate)
    )[0] ?? null;
}
