export type EmployeeMutationInput = {
  employee_number: string;
  first_name: string | null;
  last_name: string | null;
  gender: "M" | "F" | null;
  birthdate: string | null;
  hire_date: string;
  sep_date: string | null;
};

export type EmployeeFieldErrors = Partial<
  Record<keyof EmployeeMutationInput, string>
>;

type ExistingEmployee = EmployeeMutationInput;

type ParseResult =
  | { input: EmployeeMutationInput; fieldErrors: EmployeeFieldErrors }
  | { input: null; fieldErrors: EmployeeFieldErrors; invalidRequest?: true };

const FIELD_NAMES = [
  "employee_number",
  "first_name",
  "last_name",
  "gender",
  "birthdate",
  "hire_date",
  "sep_date",
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function characterLength(value: string) {
  return Array.from(value).length;
}

function isValidDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31,
    leapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1];
  return day <= daysInMonth;
}

export function parseEmployeeMutation(
  value: unknown,
  existing?: ExistingEmployee
): ParseResult {
  if (
    !isRecord(value) ||
    Object.keys(value).some(
      (field) => !FIELD_NAMES.includes(field as (typeof FIELD_NAMES)[number])
    ) ||
    (existing !== undefined && Object.keys(value).length === 0)
  ) {
    return { input: null, fieldErrors: {}, invalidRequest: true };
  }

  const errors: EmployeeFieldErrors = {};
  const fields = {} as EmployeeMutationInput;
  const supplied = (field: keyof EmployeeMutationInput) =>
    Object.hasOwn(value, field) ? value[field] : existing?.[field];

const employeeNumber = supplied("employee_number");

if (
  existing !== undefined &&
  Object.hasOwn(value, "employee_number") &&
  employeeNumber !== existing.employee_number
) {
  errors.employee_number = "Employee Number cannot be changed.";
} else if (typeof employeeNumber !== "string" || !employeeNumber.trim()) {
  errors.employee_number = "Employee Number is required.";
} else {
  const text = employeeNumber.trim();

  if (
    characterLength(text) > 5 ||
    /[\u0000-\u001f\u007f]/.test(text)
  ) {
    errors.employee_number =
      "Employee Number must be 5 characters or fewer.";
  } else {
    fields.employee_number = text;
  }
}

  function optionalText(
    field: "first_name" | "last_name",
    label: string
  ): string | null {
    const raw = supplied(field);
    if (raw === undefined || raw === null) return null;
    if (typeof raw !== "string") {
      errors[field] = `${label} must be text.`;
      return null;
    }
    const text = raw.trim();
    if (/[\u0000-\u001f\u007f]/.test(text)) {
      errors[field] = `${label} contains an invalid character.`;
      return null;
    }
    if (characterLength(text) > 15) {
      errors[field] = `${label} must be 15 characters or fewer.`;
      return null;
    }
    return text || null;
  }

  fields.first_name = optionalText("first_name", "First Name");
  fields.last_name = optionalText("last_name", "Last Name");

  const gender = supplied("gender");
  if (gender === undefined || gender === null || gender === "") {
    fields.gender = null;
  } else if (gender === "M" || gender === "F") {
    fields.gender = gender;
  } else {
    errors.gender = "Select a valid gender.";
    fields.gender = null;
  }

  function optionalDate(
    field: "birthdate" | "sep_date",
    label: string
  ): string | null {
    const raw = supplied(field);
    if (raw === undefined || raw === null || raw === "") return null;
    if (typeof raw !== "string" || !isValidDate(raw)) {
      errors[field] = `Enter a valid ${label}.`;
      return null;
    }
    return raw;
  }

  fields.birthdate = optionalDate("birthdate", "Birth Date");

  const hireDate = supplied("hire_date");
  if (typeof hireDate !== "string" || !isValidDate(hireDate)) {
    errors.hire_date = "Hire Date is required and must be a valid date.";
  } else {
    fields.hire_date = hireDate;
  }

  fields.sep_date = optionalDate("sep_date", "Separation Date");
  if (
    fields.sep_date &&
    fields.hire_date &&
    fields.sep_date < fields.hire_date
  ) {
    errors.sep_date = "Separation Date cannot be earlier than Hire Date.";
  }

  return Object.keys(errors).length > 0
    ? { input: null, fieldErrors: errors }
    : { input: fields, fieldErrors: errors };
}
