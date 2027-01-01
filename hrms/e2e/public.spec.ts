import { expect, test } from "@playwright/test";

test("login page renders a usable account form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("region", { name: "海之星員工登入" })).toBeVisible();
  await expect(page.getByLabel("帳號")).toBeEditable();
  await expect(page.getByLabel("密碼")).toBeEditable();
  await expect(page.getByRole("button", { name: "登入", exact: true })).toBeEnabled();
});

test("protected employee and administrator routes redirect to login", async ({ page }) => {
  for (const path of ["/attendance", "/requests", "/payslips", "/notifications", "/admin/payroll"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("region", { name: "海之星員工登入" })).toBeVisible();
  }
});

test("health endpoint reports a healthy application", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  await expect(response.json()).resolves.toMatchObject({ status: "ok", service: "restaurant-ehr" });
});
