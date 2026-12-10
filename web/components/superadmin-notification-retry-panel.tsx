"use client";

import { useEffect, useState } from "react";

type RegistrationNotification = {
  eventId: string;
  eventType: "registration_approved" | "registration_rejected";
  firstName: string;
  email: string;
  status: "pending" | "retryable" | "sending" | "sent";
  attempts: number;
  canRetry: boolean;
};

function isNotificationList(
  value: unknown
): value is { notifications: RegistrationNotification[] } {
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
        "eventType" in notification &&
        (notification.eventType === "registration_approved" ||
          notification.eventType === "registration_rejected") &&
        "firstName" in notification &&
        typeof notification.firstName === "string" &&
        "email" in notification &&
        typeof notification.email === "string" &&
        "status" in notification &&
        typeof notification.status === "string" &&
        ["pending", "retryable", "sending", "sent"].includes(
          notification.status
        ) &&
        "attempts" in notification &&
        typeof notification.attempts === "number" &&
        Number.isInteger(notification.attempts) &&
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

function isRetryResponse(
  value: unknown
): value is { status: "sent" | "retryable" | "pending" } {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    (value.status === "sent" ||
      value.status === "retryable" ||
      value.status === "pending")
  );
}

function getRetryReason(notification: RegistrationNotification) {
  if (notification.status === "sent") return "Setup link expired";
  if (notification.status === "sending") return "Previous send needs retry";
  return "Email delivery needs retry";
}

export function SuperadminNotificationRetryPanel() {
  const [notifications, setNotifications] = useState<RegistrationNotification[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [retryingId, setRetryingId] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadNotifications() {
      setLoading(true);
      setLoadingError("");
      try {
        const response = await fetch("/api/admin/approvals/notifications");
        const result: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setLoadingError(
            isErrorResponse(result)
              ? result.error
              : "Unable to load setup-email retries."
          );
          setNotifications([]);
        } else if (!isNotificationList(result)) {
          setLoadingError("The setup-email retry response was invalid.");
          setNotifications([]);
        } else {
          setNotifications(result.notifications);
        }
      } catch {
        if (!cancelled) {
          setLoadingError(
            "Unable to load setup-email retries. Check your connection and try again."
          );
          setNotifications([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadNotifications();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function retry(notification: RegistrationNotification) {
    if (!window.confirm(
      `Retry the password setup email to ${notification.email}? If the link has expired, a new link will replace it. The mail provider may deliver a duplicate message.`
    )) return;

    setRetryingId(notification.eventId);
    setActionError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/approvals/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: notification.eventId }),
      });
      const result: unknown = await response.json();
      if (
        response.status === 202 &&
        isRetryResponse(result) &&
        result.status !== "sent"
      ) {
        setNotice(
          "The email could not be resent immediately. It remains queued for automatic retry."
        );
      } else if (response.ok && isRetryResponse(result) && result.status === "sent") {
        setNotice(
          `The setup email was accepted for delivery to ${notification.email}.`
        );
      } else {
        setActionError(
          isErrorResponse(result)
            ? result.error
            : "Unable to resend the setup email. Please try again."
        );
        return;
      }

      setRefreshKey((value) => value + 1);
    } catch {
      setActionError("Unable to resend the setup email. Check your connection and try again.");
    } finally {
      setRetryingId("");
    }
  }

  const retryableApprovals = notifications.filter(
    (notification) =>
      notification.eventType === "registration_approved" &&
      notification.canRetry
  );

  return (
    <section
      className="um-approvals"
      aria-labelledby="um-notification-retries-title"
    >
      <header className="um-approval-heading">
        <div>
          <h2 id="um-notification-retries-title">Password setup email retries</h2>
          <p className="sub">
            Resend expired setup links or retry approved-account email delivery.
          </p>
        </div>
        <button
          className="um-approval-button"
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
          type="button"
        >
          Refresh
        </button>
      </header>

      {notice && <p className="um-notice" role="status">{notice}</p>}
      {loadingError && <p className="msg" role="alert">{loadingError}</p>}
      {actionError && <p className="msg" role="alert">{actionError}</p>}

      {loading ? (
        <p className="um-approval-state" role="status">Loading setup-email retries…</p>
      ) : loadingError ? (
        <p className="um-approval-state">Setup-email retries are unavailable.</p>
      ) : retryableApprovals.length === 0 ? (
        <p className="um-approval-state">No approved setup emails currently need a retry.</p>
      ) : (
        <div className="um-table-wrap">
          <table className="um-table um-approval-table">
            <thead>
              <tr>
                <th scope="col">Account</th>
                <th scope="col">Email</th>
                <th scope="col">Reason</th>
                <th scope="col">Attempts</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {retryableApprovals.map((notification) => (
                <tr key={notification.eventId}>
                  <td>{notification.firstName || "Approved account"}</td>
                  <td>{notification.email}</td>
                  <td>{getRetryReason(notification)}</td>
                  <td>{notification.attempts}</td>
                  <td className="um-approval-actions">
                    <button
                      className="um-approval-button um-approve"
                      aria-label={`Resend setup link to ${notification.email}`}
                      disabled={retryingId === notification.eventId}
                      onClick={() => void retry(notification)}
                      type="button"
                    >
                      {retryingId === notification.eventId
                        ? "Sending…"
                        : "Resend setup link"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
