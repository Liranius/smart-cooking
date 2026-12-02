import { expect, test } from "@playwright/test";

test("登录后能访问受保护接口，刷新及跨会话恢复后仍能读回食材", async ({
  page,
  browser,
}, testInfo) => {
  const me = "./api/auth/me";
  expect((await page.request.get(me)).status()).toBe(401);
  await page.goto("./ingredients");
  await page.getByLabel("用户名").fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
  await expect(page).toHaveURL(/\/ingredients$/);
  const session = await page.request.get(me);
  expect(session.status()).toBe(200);
  expect(await session.json()).toEqual({ username: "browser-test" });

  await page.getByRole("button", { name: "添加食材" }).click();
  await page.getByLabel("名称").fill("持久化验收食材");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  const ingredient = page.getByText("持久化验收食材", { exact: true });
  await expect(ingredient).toBeVisible();
  await page.reload();
  await expect(ingredient).toBeVisible();

  await page.goto("./settings");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出数据库" }).click();
  const backup = testInfo.outputPath("ingredients.sqlite");
  await (await downloading).saveAs(backup);

  const restored = await browser.newContext({
    baseURL: testInfo.project.use.baseURL,
    storageState: { cookies: await page.context().cookies(), origins: [] },
  });
  try {
    const fresh = await restored.newPage();
    await fresh.goto("./ingredients");
    await expect(fresh.getByRole("button", { name: "添加食材" })).toBeVisible();
    await expect(fresh.getByText("持久化验收食材", { exact: true })).toHaveCount(0);
    await fresh.goto("./settings");
    fresh.on("dialog", (dialog) => dialog.accept());
    await fresh.locator('input[type="file"]').setInputFiles(backup);
    await expect(fresh.getByText("数据已导入，请刷新页面查看")).toBeVisible();
    await fresh.locator('input[type="file"]').setInputFiles({
      name: "invalid.sqlite",
      mimeType: "application/x-sqlite3",
      buffer: Buffer.from("not a database"),
    });
    await expect(fresh.getByText("导入失败", { exact: true })).toBeVisible();
    await fresh.goto("./ingredients");
    await expect(fresh.getByText("持久化验收食材", { exact: true })).toBeVisible();
  } finally {
    await restored.close();
  }
});
