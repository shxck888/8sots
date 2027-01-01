import { expect, test } from "@playwright/test";
import { login, logout } from "./helpers";

const username = process.env.E2E_ADMIN_USERNAME;
const password = process.env.E2E_ADMIN_PASSWORD;

test.describe("administrator browser journey", () => {
  test.skip(!username || !password, "Set E2E_ADMIN_USERNAME and E2E_ADMIN_PASSWORD for authenticated coverage.");

  test("opens every critical administration workflow and notification center", async ({ page }) => {
    await login(page, username!, password!);
    const routes = [
      ["/admin/employees", "員工管理"],
      ["/admin/schedules", "週排班"],
      ["/admin/attendance", "出勤與打卡"],
      ["/admin/requests", "申請審核"],
      ["/admin/payroll", "薪資管理"],
      ["/admin/settings", "系統設定"],
      ["/admin/audit", "稽核紀錄"],
      ["/admin/account", "帳號安全"],
      ["/notifications", "通知中心"],
    ] as const;
    for (const [path, heading] of routes) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await logout(page);
  });

  test("payroll exposes versioned statutory, employee and leave settings", async ({ page }) => {
    await login(page, username!, password!);
    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { name: "法定扣款與加班計薪" })).toBeVisible();
    await page.goto("/admin/payroll");
    await expect(page.getByRole("heading", { name: "員工投保與扣繳版本" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "假別給薪比例" })).toBeVisible();
  });

  test("insurance date edits keep focus and unsaved salary while switching yearly rules", async ({ page }) => {
    await login(page, username!, password!);
    await page.goto("/admin/payroll");
    const form = page.locator(".insurance-form");
    await form.getByLabel("員工", { exact:true }).selectOption({ index:1 });
    const salary = form.getByRole("spinbutton", { name:/^每月薪資/ });
    await salary.fill("50600");
    await form.locator("summary").click();
    const date = form.getByLabel("生效日", { exact:true });
    await date.fill("2026-12-16");
    await expect(date).toBeFocused();
    await expect(date).toHaveValue("2026-12-16");
    await expect(salary).toHaveValue("50600");
    await expect(form.getByLabel("就保投保薪資（元）", { exact:true }).getByRole("option", { name:"50,600", exact:true })).toHaveCount(0);
    await date.fill("2027-01-01");
    await expect(date).toBeFocused();
    await expect(salary).toHaveValue("50600");
    await expect(form.getByLabel("就保投保薪資（元）", { exact:true }).getByRole("option", { name:"50,600", exact:true })).toHaveCount(1);
    await expect(form.getByRole("alert")).toHaveCount(0);
  });

  test("employee management exposes current, archived, and safe lifecycle controls", async ({ page }) => {
    await login(page, username!, password!);
    await page.goto("/admin/employees");
    await expect(page.getByRole("link", { name: "現有員工", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "已封存", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "全部", exact: true })).toBeVisible();
    const firstEdit = page.getByRole("link", { name: "編輯", exact: true }).first();
    await expect(firstEdit).toBeVisible();
    await firstEdit.click();
    await expect(page.getByRole("heading", { name: "封存員工資料", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "主管後台權限", exact: true })).toBeVisible();
  });
});
