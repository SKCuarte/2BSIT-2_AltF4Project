import { expect, test } from "@playwright/test";

test("unauthenticated requests are denied the User Management API", async ({
  page,
}) => {
  await page.goto("/login");

  const status = await page.evaluate(async () => {
    const response = await fetch("/api/admin/users");
    return response.status;
  });

  expect(status).toBe(401);
});

test("an approved standard User cannot access User Management", async ({
  page,
}) => {
  const email = process.env.SMOKE_TEST_EMAIL;
  const password = process.env.SMOKE_TEST_PASSWORD;

  if (!email || !password) {
    if (process.env.CI) {
      throw new Error(
        "SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD are required for the permission test."
      );
    }

    test.skip(
      true,
      "Set SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD for the permission test."
    );
    return;
  }

  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const loginResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/auth/login",
    { timeout: 10_000 }
  );
  await page.getByRole("button", { name: "Sign in" }).click();

  const loginResponse = await loginResponsePromise;
  expect(
    loginResponse.status(),
    "Sign-in API should accept the approved standard-User test account."
  ).toBe(200);
  await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 15_000 });

  const apiStatus = await page.evaluate(async () => {
    const response = await fetch("/api/admin/users");
    return response.status;
  });
  expect(apiStatus).toBe(403);

  await page.goto("/dashboard/users");
  await expect(page).toHaveURL(/\/no-access\/?$/, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "No access" })).toBeVisible({
    timeout: 15_000,
  });
});
