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

test("普通构建中的演示参数不改变登录要求", async ({ page }) => {
  await page.goto("./today?demo=1&mode=demo");
  await expect(page.getByLabel("用户名")).toBeVisible();
  await expect(page.getByText("演示模式")).toHaveCount(0);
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

test("离线重启保留目标页，重新联网验证会话后再显示本地数据", async ({ page, context }) => {
  await page.goto("./resources");
  await page.getByLabel("用户名").fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
  await page.getByRole("button", { name: "使用默认配置" }).click();
  const stove = page.getByText("燃气灶", { exact: true }).first();
  await expect(stove).toBeVisible();
  await page.evaluate("navigator.serviceWorker.ready.then(()=>true)");
  await page.reload();
  await expect(stove).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "暂时无法确认登录状态" })).toBeVisible();
    await expect(page).toHaveURL(/\/resources$/);
    await expect(page.getByLabel("用户名")).toHaveCount(0);
    await expect(stove).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
  await expect(stove).toBeVisible();
  await expect(page).toHaveURL(/\/resources$/);
});

test("验证服务暂时失败允许手动重试，明确拒绝才回登录页", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 401, body: "" }));
  await page.route(
    "**/api/auth/me",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.goto("./history");
  await expect(page.getByRole("heading", { name: "暂时无法确认登录状态" })).toBeVisible();
  await page.getByRole("button", { name: "重新验证" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("用户名")).toBeVisible();
});
