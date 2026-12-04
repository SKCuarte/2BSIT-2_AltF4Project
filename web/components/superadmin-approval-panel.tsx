"use client";

import { useEffect, useState } from "react";

type PendingApproval = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  isBlocked: boolean;
  role: "User";
};

type ApprovalNotification = {
  eventId: string;
  appUserId: string;
  firstName: string;
  email: string;
  status: "pending" | "retryable" | "sent";
  attempts: number;
  nextAttemptAt: string;
  lastErrorCode: string | null;
  canRetry: boolean;
};

function isApprovalList(value: unknown): value is { approvals: PendingApproval[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "approvals" in value &&
    Array.isArray(value.approvals) &&
    value.approvals.every(
      (approval) =>
        typeof approval === "object" &&
        approval !== null &&
        "id" in approval &&
        typeof approval.id === "string" &&
        "firstName" in approval &&
        typeof approval.firstName === "string" &&
        "lastName" in approval &&
        typeof approval.lastName === "string" &&
        "email" in approval &&
        typeof approval.email === "string" &&
        "isBlocked" in approval &&
        typeof approval.isBlocked === "boolean" &&
        "role" in approval &&
        approval.role === "User"
    )
  );
}

function isNotificationList(
  value: unknown
): value is { notifications: ApprovalNotification[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "notifications" in value &&
    Array.isArray(value.notifications) &&
    value.notifications.every(
      (notification) =>
        typeof notification === "object" &&
        notification !== null &&
        "eventId" in notification &&
        typeof notification.eventId === "string" &&
        "appUserId" in notification &&
        typeof notification.appUserId === "string" &&
        "firstName" in notification &&
        typeof notification.firstName === "string" &&
        "email" in notification &&
        typeof notification.email === "string" &&
        "status" in notification &&
        (notification.status === "pending" ||
          notification.status === "retryable" ||
          notification.status === "sent") &&
        "attempts" in notification &&
        typeof notification.attempts === "number" &&
        "nextAttemptAt" in notification &&
        typeof notification.nextAttemptAt === "string" &&
        "lastErrorCode" in notification &&
        (typeof notification.lastErrorCode === "string" ||
          notification.lastErrorCode === null) &&
        "canRetry" in notification &&
        typeof notification.canRetry === "boolean"
    )
  );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  );
}

export function SuperadminApprovalPanel({ actorRole }: { actorRole: "Admin" | "Superadmin" }) {
  const canManageNotifications = actorRole === "Superadmin";
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [savingId, setSavingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [notifications, setNotifications] = useState<ApprovalNotification[]>([]);
  const [notificationError, setNotificationError] = useState("");
  const [retryingEventId, setRetryingEventId] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadApprovals() {
      setLoading(true);
      setErrorMessage("");
      try {
        const response = await fetch("/api/admin/approvals");
        const result: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setErrorMessage(
            isErrorResponse(result)
              ? result.error
              : "Unable to load pending registrations."
          );
          setApprovals([]);
        } else if (!isApprovalList(result)) {
          setErrorMessage("The pending registrations response was invalid.");
          setApprovals([]);
        } else {
          setApprovals(result.approvals);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage(
            "Unable to load pending registrations. Check your connection and try again."
          );
          setApprovals([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    async function loadNotifications() {
      setNotificationError("");
      try {
        const response = await fetch("/api/admin/approvals/notifications");
        const result: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok || !isNotificationList(result)) {
          setNotificationError(
            isErrorResponse(result)
              ? result.error
              : "Approval email delivery status is unavailable."
          );
          setNotifications([]);
        } else {
          setNotifications(result.notifications);
        }
      } catch {
        if (!cancelled) {
          setNotificationError("Approval email delivery status is unavailable.");
          setNotifications([]);
        }
      }
    }

    void loadApprovals();
    if (canManageNotifications) void loadNotifications();
    return () => {
      cancelled = true;
    };
  }, [refreshKey, canManageNotifications]);

  async function decide(approval: PendingApproval, action: "approve" | "reject") {
    const name = `${approval.firstName} ${approval.lastName}`.trim();
    const verb = action === "approve" ? "approve" : "reject";
    if (!window.confirm(`Are you sure you want to ${verb} ${name}?`)) return;

    setSavingId(approval.id);
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch(
        `/api/admin/approvals/${encodeURIComponent(approval.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : `Unable to ${verb} this registration. Please try again.`
        );
        return;
      }

      setNotice(
        action === "approve"
          ? approval.isBlocked
            ? `${name} approved, but the account remains blocked. Unblock it to allow sign-in.`
            : `${name} approved. The account can proceed as an active User.`
          : `${name} rejected. The account cannot access the system.`
      );
      if (
        action === "approve" &&
        typeof result === "object" &&
        result !== null &&
        "notificationStatus" in result &&
        result.notificationStatus !== "sent"
      ) {
        setNotice(
          `${name} was approved${approval.isBlocked ? " but remains blocked" : ""}, but the approval email is pending delivery. A Superadmin can retry it${canManageNotifications ? " below" : ""}.`
        );
      }
      setRefreshKey((value) => value + 1);
    } catch {
      setErrorMessage(`Unable to ${verb} this registration. Please try again.`);
    } finally {
      setSavingId("");
    }
  }

  async function retryNotification(notification: ApprovalNotification) {
    setRetryingEventId(notification.eventId);
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/approvals/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: notification.eventId }),
      });
      const result: unknown = await response.json();
      if (!response.ok && response.status !== 202) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : "Unable to retry the approval email."
        );
        return;
      }
      setNotice(
        typeof result === "object" &&
          result !== null &&
          "status" in result &&
          result.status === "sent"
          ? `Approval email sent to ${notification.email}.`
          : `Approval email for ${notification.email} remains pending.`
      );
      setRefreshKey((value) => value + 1);
    } catch {
      setErrorMessage("Unable to retry the approval email.");
    } finally {
      setRetryingEventId("");
    }
  }

  return (
    <section className="um-approvals" aria-labelledby="um-approvals-title">
      <header className="um-approval-heading">
        <div>
          <h2 id="um-approvals-title">Pending approvals</h2>
          <p className="sub">
            Review pending registrations before they can use the system.
          </p>
        </div>
        <span className="um-approval-count">
          {approvals.length} pending
        </span>
      </header>

      {notice && <p className="um-notice" role="status">{notice}</p>}
      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}

      {loading ? (
        <p className="um-approval-state" role="status">Loading pending registrations…</p>
      ) : errorMessage ? (
        <p className="um-approval-state">Pending registrations are unavailable.</p>
      ) : approvals.length === 0 ? (
        <p className="um-approval-state">There are no pending registrations.</p>
      ) : (
        <div className="um-table-wrap">
        <table className="um-table um-approval-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
          {approvals.map((approval) => {
            const name = `${approval.firstName} ${approval.lastName}`.trim();
            return (
              <tr key={approval.id}>
                <td>{name || "Unnamed account"}</td>
                <td>{approval.email}</td>
                <td>{approval.role}{approval.isBlocked ? " · Blocked" : ""}</td>
                <td className="um-approval-actions">
                  <button
                    className="um-approval-button um-approve"
                    disabled={savingId === approval.id}
                    onClick={() => void decide(approval, "approve")}
                    type="button"
                  >
                    {savingId === approval.id ? "Updating…" : "Approve"}
                  </button>
                  <button
                    className="um-approval-button um-reject"
                    disabled={savingId === approval.id}
                    onClick={() => void decide(approval, "reject")}
                    type="button"
                  >
                    Reject / Decline
                  </button>
                </td>
              </tr>
            );
          })}
          </tbody>
        </table>
        </div>
      )}

      {canManageNotifications && <div className="um-approval-notifications">
        <h3>Approval email delivery</h3>
        {notificationError ? (
          <p className="msg" role="alert">{notificationError}</p>
        ) : notifications.length === 0 ? (
          <p className="um-approval-state">No approval emails need retry.</p>
        ) : (
          <ul className="um-approval-list">
            {notifications.map((notification) => {
              const retryAt = Date.parse(notification.nextAttemptAt);
              const retryAvailable = notification.canRetry;
              return (
                <li className="um-approval-card" key={notification.eventId}>
                  <div className="um-approval-card-main">
                    <div>
                      <h4>{notification.firstName || "Applicant"}</h4>
                      <p>{notification.email}</p>
                    </div>
                    <span>
                      {notification.status} · {notification.attempts} attempt(s)
                      {notification.lastErrorCode
                        ? ` · ${notification.lastErrorCode}`
                        : ""}
                    </span>
                  </div>
                  {!retryAvailable && Number.isFinite(retryAt) && (
                    <p className="um-approval-state">
                      Retry available {new Date(retryAt).toLocaleString()}.
                    </p>
                  )}
                  <button
                    className="um-approval-button"
                    disabled={
                      !retryAvailable ||
                      retryingEventId === notification.eventId
                    }
                    onClick={() => void retryNotification(notification)}
                    type="button"
                  >
                    {retryingEventId === notification.eventId
                      ? "Retrying…" : "Retry email"}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>}
    </section>
  );
}
