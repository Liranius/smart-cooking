import { expect, test } from "@playwright/test";

test("登录后能访问受保护接口，刷新后仍能读回食材", async ({ page }) => {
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
});
