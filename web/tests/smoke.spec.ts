import { expect, test } from "@playwright/test";

test("login page renders its sign-in controls", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("approved test account can sign in and reach the dashboard", async ({
  page,
}) => {
  const email = process.env.SMOKE_TEST_EMAIL;
  const password = process.env.SMOKE_TEST_PASSWORD;

  if (!email || !password) {
    if (process.env.CI) {
      throw new Error(
        "SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD are required for the authenticated CI smoke test."
      );
    }

    test.skip(
      true,
      "Set SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD for the authenticated smoke test."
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
    "Sign-in API should accept the supplied test account."
  ).toBe(200);
  await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true })
  ).toBeVisible({ timeout: 15_000 });

  await page.reload();

  await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true })
  ).toBeVisible({ timeout: 15_000 });
});
