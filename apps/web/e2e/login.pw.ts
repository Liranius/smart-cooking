import { expect, test } from "@playwright/test";

test("未登录时从应用首页进入登录表单", async ({ page }) => {
  await page.route("**/smart-cooking/api/auth/me", (route) =>
    route.fulfill({ status: 401, json: { code: "UNAUTHORIZED", message: "请登录" } }),
  );
  await page.goto("./");
  await expect(page).toHaveURL(/\/smart-cooking\/login$/);
  await expect(page.getByLabel("用户名")).toBeVisible();
  await expect(page.getByLabel("密码")).toBeVisible();
  await expect(page.getByRole("button", { name: "登录" })).toBeEnabled();
});
