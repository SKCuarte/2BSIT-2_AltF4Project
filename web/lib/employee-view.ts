export type EmployeeRow = {
  employee_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  birthdate: string;
  hire_date: string;
  sep_date: string;
  status?: "Active" | "Inactive";
  stamp?: string;
  is_deleted?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function projectEmployee(
  value: unknown,
  includeAdministrativeFields: boolean
): EmployeeRow | null {
  if (
    !isRecord(value) ||
    typeof value.empno !== "string" ||
    (typeof value.firstname !== "string" && value.firstname !== null) ||
    (typeof value.lastname !== "string" && value.lastname !== null) ||
    (typeof value.gender !== "string" && value.gender !== null) ||
    (typeof value.birthdate !== "string" && value.birthdate !== null) ||
    (typeof value.hiredate !== "string" && value.hiredate !== null) ||
    (typeof value.sepdate !== "string" && value.sepdate !== null)
  ) {
    return null;
  }

  const employee: EmployeeRow = {
    employee_number: value.empno,
    first_name: value.firstname ?? "",
    last_name: value.lastname ?? "",
    gender: value.gender ?? "",
    birthdate: value.birthdate ?? "",
    hire_date: value.hiredate ?? "",
    sep_date: value.sepdate ?? "",
  };
  if (!includeAdministrativeFields) return employee;
  if (
    (value.status !== "Active" && value.status !== "Inactive") ||
    (typeof value.stamp !== "string" && value.stamp !== null) ||
    typeof value.is_deleted !== "boolean"
  ) {
    return null;
  }

  employee.status = value.status;
  employee.stamp = value.stamp ?? "";
  employee.is_deleted = value.is_deleted;
  return employee;
}
