import { createClient } from "@supabase/supabase-js";
import { processDueRegistrationNotifications } from "../lib/approval-notifications.mjs";

const requiredVariables = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "APP_BASE_URL",
  "APPROVAL_SETUP_TOKEN_SECRET",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "SMTP_FROM",
];

const missingVariables = requiredVariables.filter((name) => {
  const value = name === "SUPABASE_SERVICE_ROLE_KEY"
    ? process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY
    : process.env[name];
  return typeof value !== "string" || value.length === 0;
});

if (missingVariables.length > 0) {
  console.error("Registration notification worker configuration is incomplete.", {
    missing: missingVariables,
  });
  process.exitCode = 1;
} else {
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
  const result = await processDueRegistrationNotifications(admin, { limit: 20 });

  if (result.status !== "ok") {
    console.error("Registration notification batch could not be loaded.", {
      code: result.code,
    });
    process.exitCode = 1;
  } else {
    console.log("Registration notification batch completed.", {
      scanned: result.scanned,
      attempted: result.attempted,
      sent: result.sent,
      pending: result.pending,
      retryable: result.retryable,
    });
  }
}
