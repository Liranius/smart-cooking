import { expect, test } from "@playwright/test";

test("无效凭据不会创建会话，登出后受保护接口重新拒绝访问", async ({ request }) => {
  const login = (password: string) =>
    request.post("./api/auth/login", { data: { username: "browser-test", password } });
  const me = () => request.get("./api/auth/me");
  expect((await login("incorrect-password")).status()).toBe(401);
  expect((await me()).status()).toBe(401);
  const session = await login("local-e2e-password");
  expect(session.status()).toBe(200);
  expect((await request.storageState()).cookies).toContainEqual(
    expect.objectContaining({ name: "sc_token", path: "/smart-cooking/api", httpOnly: true }),
  );
  expect((await me()).status()).toBe(200);
  expect((await request.post("./api/auth/logout")).status()).toBe(204);
  expect((await me()).status()).toBe(401);
});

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
