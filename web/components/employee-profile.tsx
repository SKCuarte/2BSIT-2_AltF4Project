"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { JobHistoryList } from "@/components/job-history-list";

type EmployeeRole = "User" | "Admin" | "Superadmin";
type EmployeeProfileData = {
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

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isEmployeeProfileResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is { employee: EmployeeProfileData } {
  return isRecord(value) &&
    isRecord(value.employee) &&
    typeof value.employee.employee_number === "string" &&
    typeof value.employee.first_name === "string" &&
    typeof value.employee.last_name === "string" &&
    typeof value.employee.gender === "string" &&
    typeof value.employee.birthdate === "string" &&
    typeof value.employee.hire_date === "string" &&
    typeof value.employee.sep_date === "string" &&
    (includeAdministrativeFields
      ? (value.employee.status === "Active" ||
          value.employee.status === "Inactive") &&
        typeof value.employee.stamp === "string" &&
        typeof value.employee.is_deleted === "boolean"
      : !("status" in value.employee) &&
        !("stamp" in value.employee) &&
        !("is_deleted" in value.employee));
}

function isJobHistoryEmployee(employee: EmployeeProfileData) {
  return {
    employee_number: employee.employee_number,
    first_name: employee.first_name,
    last_name: employee.last_name,
    ...(employee.status ? { status: employee.status } : {}),
    ...(typeof employee.is_deleted === "boolean"
      ? { is_deleted: employee.is_deleted }
      : {}),
  };
}

export function EmployeeProfile({
  employeeNumber,
  role,
  canViewJobHistory,
}: {
  employeeNumber: string;
  role: EmployeeRole;
  canViewJobHistory: boolean;
}) {
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const [employee, setEmployee] = useState<EmployeeProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadEmployee() {
      setLoading(true);
      setErrorMessage("");
      setEmployee(null);
      try {
        const response = await fetch(
          `/api/employees/${encodeURIComponent(employeeNumber)}`,
          { cache: "no-store", signal: controller.signal }
        );
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setErrorMessage(
            isErrorResponse(result)
              ? result.error
              : "Unable to load this employee. Please try again."
          );
          return;
        }
        if (!isEmployeeProfileResponse(result, canViewAdministrativeFields)) {
          setErrorMessage(
            "The employee profile response was invalid. Please try again."
          );
          return;
        }
        setEmployee(result.employee);
      } catch {
        if (active && !controller.signal.aborted) {
          setErrorMessage(
            "Unable to load this employee. Please check your connection."
          );
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadEmployee();
    return () => {
      active = false;
      controller.abort();
    };
  }, [canViewAdministrativeFields, employeeNumber]);

  return (
    <section className="customer-list" aria-label="Employee profile">
      <Link className="um-customer-back" href="/dashboard/employees">
        <span aria-hidden="true">←</span>
        Back to Employees
      </Link>
      {loading ? (
        <div className="um-customer-empty" role="status">
          Loading employee profile...
        </div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="alert">
          <h2 id="employee-profile-heading">Employee profile unavailable</h2>
          <p>{errorMessage}</p>
        </div>
      ) : employee ? (
        <>
          <div className="um-directory-heading">
            <div>
              <h2 id="employee-profile-heading">Profile details</h2>
              <p className="sub">
                Employee ID: <code>{employee.employee_number}</code>
              </p>
            </div>
          </div>
          <dl className="employee-profile-details">
            <div>
              <dt>Name</dt>
              <dd>
                {[employee.first_name, employee.last_name]
                  .filter(Boolean)
                  .join(" ") || "—"}
              </dd>
            </div>
            <div>
              <dt>Gender</dt>
              <dd>{employee.gender || "—"}</dd>
            </div>
            <div>
              <dt>Birth Date</dt>
              <dd>{employee.birthdate || "—"}</dd>
            </div>
            <div>
              <dt>Hire Date</dt>
              <dd>{employee.hire_date || "—"}</dd>
            </div>
            <div>
              <dt>Separation Date</dt>
              <dd>{employee.sep_date || "—"}</dd>
            </div>
            {canViewAdministrativeFields && (
              <>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <span
                      className={`um-status um-status-${employee.status?.toLowerCase()}`}
                    >
                      {employee.status}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Stamp</dt>
                  <dd>{employee.stamp || "—"}</dd>
                </div>
              </>
            )}
          </dl>
          {canViewJobHistory ? (
            <JobHistoryList
              employee={isJobHistoryEmployee(employee)}
              role={role}
              canViewJobHistory
              canAddJobHistory={false}
              canEditJobHistory={false}
              canDeleteJobHistory={false}
              canRestoreJobHistory={false}
              readOnly
            />
          ) : (
            <div className="um-customer-empty">
              <h2>Job History is not visible</h2>
              <p>
                View Job History permission is required to see this timeline.
              </p>
            </div>
          )}
        </>
      ) : (
        <div className="um-customer-empty" role="alert">
          <h2 id="employee-profile-heading">Employee profile unavailable</h2>
          <p>Unable to load this employee. Please try again.</p>
        </div>
      )}
    </section>
  );
}
