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

test("直接打开或刷新登录页时恢复会话状态", async ({ page }) => {
  await page.goto("./login");
  const username = page.getByLabel("用户名");
  await expect(username).toBeVisible();
  await page.reload();
  await username.fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/smart-cooking\/today$/);

  await page.goto("./login");
  await expect(page).toHaveURL(/\/smart-cooking\/today$/);
});
