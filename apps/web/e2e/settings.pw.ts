import { expect, test } from "@playwright/test";

test("首次配置厨房后仍能保存和重新载入模型设置", async ({ page }) => {
  await page.goto("./resources");
  await page.getByLabel("用户名").fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
  const seed = page.getByRole("button", { name: "使用默认配置" });
  await seed.click();
  await expect(seed).toBeHidden();
  await expect(page.getByText("燃气灶", { exact: true }).first()).toBeVisible();
  await page.goto("./settings");
  const model = page.getByPlaceholder("deepseek-chat");
  await model.fill("local-test-model");
  await page.getByRole("button", { name: "保存 LLM 配置" }).click();
  await expect(page.getByText("LLM 配置已保存", { exact: true })).toBeVisible();
  await page.reload();
  await expect(model).toHaveValue("local-test-model");
});
