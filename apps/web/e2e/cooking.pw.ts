import { expect, test, type Page } from "@playwright/test";
import { ParseRecipeInput, ParseRecipeOutput } from "@smart-cooking/recipe-schema";

async function openKitchen(page: Page) {
  await page.goto("./resources");
  await page.getByLabel("用户名").fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
  await page.getByRole("button", { name: "使用默认配置" }).click();
  await expect(page.getByText("燃气灶", { exact: true }).first()).toBeVisible();
  await page.getByRole("link", { name: "今日烹饪" }).click();
}

// Use the actual kitchen resource IDs. Both dishes deliberately reuse the local step ID.
function recipe(input: ParseRecipeInput, count: number) {
  const stove = input.availableResources.find((r) => r.type === "stove");
  if (!stove) throw new Error("菜谱请求中缺少默认燃气灶");
  return ParseRecipeOutput.parse({
    dishName: input.dishName,
    recipeName: input.dishName,
    servings: input.servings,
    ingredients: [{ name: "水", amount: 200, unit: "毫升", optional: false, category: "other" }],
    steps: [
      {
        tempId: "s1",
        description: `煮${input.dishName}`,
        durationSec: 60,
        needsAttention: false,
        resources: [{ resourceId: stove.resourceId, count }],
        dependsOn: [],
      },
    ],
  });
}

test.use({ serviceWorkers: "block" });

test("保存并重新载入菜谱后，紧邻步骤仍按依赖顺序调度", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/recipes/parse", async (route) => {
    requests++;
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    const draft = recipe(input, 1);
    draft.steps.push({
      ...draft.steps[0],
      tempId: "s2",
      description: "关火焖熟",
      dependsOn: [{ stepId: "s1", tight: true }],
    });
    await route.fulfill({ json: ParseRecipeOutput.parse(draft) });
  });
  await openKitchen(page);
  await page.getByRole("textbox", { name: "菜名 1" }).fill("南瓜");
  await page.getByRole("button", { name: "生成菜谱" }).click();
  await page.getByRole("button", { name: "另存", exact: true }).click();
  await page.getByRole("button", { name: "保存到菜谱库" }).click();
  await expect(page.getByRole("status").filter({ hasText: "已保存到菜谱库" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "南瓜", exact: true }).click();
  await page.getByRole("button", { name: "生成菜谱" }).click();
  await page.getByRole("button", { name: "生成烹饪工序" }).click();
  const steps = page.getByRole("list", { name: "烹饪步骤清单" }).getByRole("listitem");
  await expect(steps.filter({ hasText: "煮南瓜" })).toContainText("0:00 - 1:00");
  await expect(steps.filter({ hasText: "关火焖熟" })).toContainText("1:00 - 2:00");
  expect(requests).toBe(1);
});

test("两道菜共用灶台并行烹饪，分别完成后能在历史中查到结果", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/recipes/parse", async (route) => {
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    await route.fulfill({ json: recipe(input, 1) });
  });
  await openKitchen(page);
  const first = page.getByRole("textbox", { name: "菜名 1" });
  await first.fill("玉米");
  await first.press("Tab");
  const add = page.getByRole("button", { name: "添加菜名" });
  await expect(add).toBeFocused();
  await add.press("Enter");
  await page.getByRole("textbox", { name: "菜名 2" }).fill("鸡蛋");
  await page.getByRole("button", { name: "生成菜谱" }).click();
  await page.getByRole("button", { name: "生成烹饪工序" }).click();
  await expect(page.getByText("总耗时 1分0秒")).toBeVisible();
  const steps = page
    .getByRole("list", { name: "烹饪步骤清单" })
    .getByRole("listitem")
    .filter({ hasText: "0:00 - 1:00" });
  await expect(steps).toHaveCount(2);
  await page.getByRole("button", { name: "开始烹饪" }).click();
  for (const name of ["煮玉米", "煮鸡蛋"]) {
    const done = steps.filter({ hasText: name }).getByRole("button", { name: "完成", exact: true });
    await done.click();
    await expect(done).toHaveCount(0);
  }
  await page.getByRole("button", { name: "烹饪完成" }).click();
  await expect(page.getByRole("status").filter({ hasText: "烹饪完成！" })).toBeVisible();
  await page.getByRole("link", { name: "历史" }).click();
  await expect(page.getByText("已完成", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("已完成", { exact: true })).toBeVisible();
  await expect(page.getByText(/1分钟 ·/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("窄屏下保留失败输入，重试后提示灶台容量不足并允许重新生成", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/api/recipes/parse", async (route) => {
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    await route.fulfill({ json: recipe(input, 3) });
  });
  await page.route(
    "**/api/recipes/parse",
    (route) =>
      route.fulfill({
        status: 422,
        json: { code: "LLM_VALIDATION_FAILED", message: "模型返回的菜谱格式无效" },
      }),
    { times: 1 },
  );
  await page.route("**/api/recipes/refine", async (route) => {
    const { originalRecipe, availableResources } = route.request().postDataJSON().input;
    const input = ParseRecipeInput.parse({ ...originalRecipe, availableResources });
    await route.fulfill({ json: recipe(input, 1) });
  });
  await openKitchen(page);
  const input = page.getByRole("textbox", { name: "菜名 1" });
  await input.fill("玉米");
  const generate = page.getByRole("button", { name: "生成菜谱" });
  await generate.click();
  await expect(page.getByRole("alert")).toContainText("模型返回的菜谱格式无效");
  await expect(input).toHaveValue("玉米");
  const schedule = page.getByRole("button", { name: "生成烹饪工序" });
  await expect(schedule).toHaveCount(0);
  await generate.click();
  await schedule.click();
  await expect(
    page.getByRole("alert").filter({ hasText: "STEP_RESOURCE_EXCEEDS_CAPACITY" }),
  ).toBeVisible();
  const start = page.getByRole("button", { name: "开始烹饪" });
  await expect(start).toHaveCount(0);
  await page.getByRole("button", { name: "重生成" }).click();
  await expect(page.getByText("玉米 已重新生成")).toBeVisible();
  await schedule.click();
  await expect(start).toBeVisible();
  const main = page.getByRole("main");
  expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
