import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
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

// The project runs Node 24, while its browser test TS config uses Node 20 declarations.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): { all(): Record<string, unknown>[] };
    close(): void;
  };
};

async function exportPlan(page: Page, path: string) {
  await page.getByRole("link", { name: "设置" }).click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出数据库" }).click();
  await (await downloading).saveAs(path);
}

async function importPlan(page: Page, path: string) {
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(page.getByText("数据已导入，请刷新页面查看")).toBeVisible();
}

async function generatePlan(page: Page, name: string) {
  await page.route("**/api/recipes/parse", async (route) => {
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    await route.fulfill({ json: recipe(input, 1) });
  });
  await page.getByRole("textbox", { name: "菜名 1" }).fill(name);
  await page.getByRole("button", { name: "生成菜谱", exact: true }).click();
  await page.getByRole("button", { name: "生成烹饪工序" }).click();
  await expect(page.getByRole("button", { name: "开始烹饪" })).toBeVisible();
}

test("临时菜谱排程后可备份恢复，无需写入菜谱库", async ({ page }, info) => {
  await openKitchen(page);
  await generatePlan(page, "南瓜");
  const path = info.outputPath("plan.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(db.prepare("SELECT id FROM recipe").all()).toEqual([]);
    expect(db.prepare("SELECT source_recipe_id FROM cooking_session_recipe").all()).toEqual([
      { source_recipe_id: null },
    ]);
  } finally {
    db.close();
  }
  await importPlan(page, path);
  await page.goto("./today");
  await expect(page.getByText("煮南瓜", { exact: true }).last()).toBeVisible();
  await expect(page.getByRole("button", { name: "开始烹饪" })).toBeVisible();
  await page.goto("./history");
  await expect(page.getByText(/1分钟 · 1 道菜/)).toBeVisible();
});

test("显式删除当前记录后清除时间线和缓存，仍可新建计划", async ({ page }, info) => {
  await openKitchen(page);
  await generatePlan(page, "南瓜");
  await page.getByRole("link", { name: "历史" }).click();
  await page.getByRole("button", { name: "查看详情" }).click();
  await page.getByRole("button", { name: "删除", exact: true }).click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByText("暂无烹饪记录。")).toBeVisible();
  await page.getByRole("link", { name: "今日烹饪" }).click();
  await expect(page.getByRole("textbox", { name: "菜名 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: "开始烹饪" })).toHaveCount(0);
  const path = info.outputPath("deleted.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    expect(db.prepare("SELECT id FROM scheduled_step").all()).toEqual([]);
    expect(db.prepare("SELECT recipe_id FROM cooking_session_recipe").all()).toEqual([]);
  } finally {
    db.close();
  }
});

test("备份步骤与快照不符时回滚导入，保留原记录", async ({ page }, info) => {
  await openKitchen(page);
  await generatePlan(page, "南瓜");
  const path = info.outputPath("broken.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    db.exec("UPDATE cooking_session SET status='done'; UPDATE scheduled_step SET step_id='s999'");
  } finally {
    db.close();
  }
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(page.getByText("导入失败", { exact: true })).toBeVisible();
  await page.goto("./today");
  await expect(page.getByRole("button", { name: "开始烹饪" })).toBeVisible();
  await expect(page.getByRole("list", { name: "烹饪步骤清单" })).toContainText("煮南瓜");
});

test("另存时引用缺失资源，整份菜谱和新增食材一起回滚", async ({ page }, info) => {
  await openKitchen(page);
  await page.route("**/api/recipes/parse", async (route) => {
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    const draft = recipe(input, 1);
    draft.steps[0].resources = [{ resourceId: "removed-stove", count: 1 }];
    await route.fulfill({ json: draft });
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "菜名 1" }).fill("南瓜");
  await button("生成菜谱").click();
  await button("另存").click();
  await button("保存到菜谱库").click();
  await expect(page.getByRole("alert")).toContainText("保存失败");
  await button("取消").click();
  const path = info.outputPath("rollback.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    for (const table of ["cooking_session", "recipe", "step", "ingredient"]) {
      expect(db.prepare(`SELECT id FROM ${table}`).all()).toEqual([]);
    }
  } finally {
    db.close();
  }
});

test("旧备份中的临时步骤保留时间，缺少快照时不猜测菜谱", async ({ page }, info) => {
  const path = info.outputPath("v2.sqlite");
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA foreign_keys=OFF");
    for (const file of ["v1__init", "v2__tight_dependency"]) {
      db.exec(
        readFileSync(
          new URL(`../../../packages/sqlite-schema/src/migrations/${file}.sql`, import.meta.url),
          "utf8",
        ),
      );
    }
    db.exec(`UPDATE _meta SET value='2' WHERE key='schema_version';
      INSERT INTO cooking_session VALUES('old','2021-01-01','done',NULL,0,'{"devices":[],"resources":[]}',60,1,1);
      INSERT INTO scheduled_step VALUES('a','old','s1','南瓜',0,60);`);
  } finally {
    db.close();
  }
  await openKitchen(page);
  await page.goto("./settings");
  await importPlan(page, path);
  await page.goto("./history");
  await expect(page.getByText(/1分钟 · 1 道菜/)).toBeVisible();
  await expect(page.getByTitle("复制为今日计划")).toBeDisabled();
  await page.getByRole("button", { name: "查看详情" }).click();
  await expect(page.getByText("旧记录缺少菜谱详情")).toBeVisible();
  await expect(page.getByText("s1", { exact: true })).toBeVisible();
});

test("保存并重新载入菜谱后，紧邻步骤仍按依赖顺序调度", async ({ page }, info) => {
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
  const path = info.outputPath("saved.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    expect(
      db
        .prepare(
          "SELECT 1 AS linked FROM cooking_session_recipe c JOIN recipe r ON r.id=c.source_recipe_id",
        )
        .all(),
    ).toEqual([{ linked: 1 }]);
    db.exec("PRAGMA foreign_keys=ON; DELETE FROM recipe");
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    db.close();
  }
  await importPlan(page, path);
  await page.goto("./today");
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

test.describe("按本地日期管理计划", () => {
  test.use({ timezoneId: "Asia/Shanghai" });
  test("跨日后拒绝旧状态写入，复制实际用量并重置进度", async ({ page }, info) => {
    await page.clock.setFixedTime(new Date("2026-12-13T00:05:00+08:00"));
    await openKitchen(page);
    await page.route("**/api/recipes/parse", async (route) => {
      const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
      await route.fulfill({ json: recipe(input, 1) });
    });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.getByRole("textbox", { name: "菜名 1" }).fill("南瓜");
    await button("生成菜谱").click();
    await page.getByTitle("编辑用量").click();
    await page.getByRole("spinbutton").fill("345");
    await page.getByRole("spinbutton").press("Enter");
    await button("生成烹饪工序").click();
    await button("开始烹饪").click();
    await button("完成").click();
    await page.clock.setFixedTime(new Date("2026-12-14T00:02:00+08:00"));
    // No focus/timer notification: the data layer must guard a stale button too.
    await button("烹饪完成").click();
    await expect(page.getByRole("textbox", { name: "菜名 1" })).toBeVisible();
    await page.getByRole("link", { name: "历史" }).click();
    await expect(page.getByText("2026-12-13")).toBeVisible();
    await expect(page.getByText("只读", { exact: true })).toBeVisible();
    await expect(page.getByText("烹饪中", { exact: true })).toBeVisible();
    await page.getByTitle("复制为今日计划").click();
    await expect(button("水 345毫升")).toBeVisible();
    await expect(button("烹饪完成")).toHaveCount(0);
    await button("生成烹饪工序").click();
    await button("开始烹饪").click();
    await expect(button("完成")).toBeVisible();
    await button("烹饪完成").click();
    await expect(button("新建今日计划")).toBeVisible();
    await page.getByRole("link", { name: "历史" }).click();
    await expect(page.getByText("2026-12-14")).toBeVisible();
    page.once("dialog", (dialog) => dialog.dismiss());
    await page.getByTitle("复制为今日计划").click();
    await expect(page).toHaveURL(/\/history$/);
    const path = info.outputPath("copied.sqlite");
    await exportPlan(page, path);
    const db = new DatabaseSync(path);
    try {
      expect(
        db.prepare("SELECT date,status,immutable FROM cooking_session ORDER BY date").all(),
      ).toEqual([
        { date: "2026-12-13", status: "cooking", immutable: 1 },
        { date: "2026-12-14", status: "done", immutable: 0 },
      ]);
      expect(
        db.prepare("SELECT DISTINCT recipe_id FROM cooking_session_recipe").all(),
      ).toHaveLength(2);
    } finally {
      db.close();
    }
  });

  test("重新聚焦后切换日期，重载仍显示旧记录只读", async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-12-13T23:59:59+08:00"));
    await openKitchen(page);
    await generatePlan(page, "玉米");
    await page.clock.setFixedTime(new Date("2026-12-14T00:01:00+08:00"));
    await page.evaluate("window.dispatchEvent(new Event('focus'))");
    await expect(page.getByRole("textbox", { name: "菜名 1" })).toBeVisible();
    await page.goto("./history");
    await expect(page.getByText("只读", { exact: true })).toBeVisible();
  });
});

test("互斥设备的微波和烘烤依次执行，并保存本次排程的设备配置", async ({ page }, info) => {
  await page.route("**/api/recipes/parse", async (route) => {
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    const draft = recipe(input, 1);
    const type = input.dishName === "玉米" ? "microwave" : "oven";
    const resource = input.availableResources.find((r) => r.type === type);
    if (!resource) throw new Error("缺少互斥资源");
    draft.steps[0].resources = [{ resourceId: resource.resourceId, count: 1 }];
    draft.steps[0].durationSec = type === "microwave" ? 120 : 60;
    await route.fulfill({ json: draft });
  });
  await openKitchen(page);
  await page.getByRole("link", { name: "资源" }).click();
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByText(/^设备 \(/).click();
  await button("添加设备").click();
  await page.getByLabel("名称").fill("微烤一体机");
  await page.getByLabel("互斥设备").check();
  await button("保存").click();
  await expect(page.getByText("互斥", { exact: true })).toBeVisible();
  await page.getByText(/^资源 \(/).click();
  for (const [type, label] of [
    ["oven", "烘烤功能"],
    ["microwave", "微波功能"],
  ]) {
    await button("添加资源").click();
    await page.getByLabel("名称").fill(label);
    await page.getByLabel("类型").selectOption(type);
    await page.getByLabel("关联设备").selectOption({ label: "微烤一体机 (互斥)" });
    await button("保存").click();
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await page.getByRole("link", { name: "今日烹饪" }).click();
  await page.getByRole("textbox", { name: "菜名 1" }).fill("玉米");
  await button("添加菜名").click();
  await page.getByRole("textbox", { name: "菜名 2" }).fill("南瓜");
  await button("生成菜谱").click();
  await button("生成烹饪工序").click();
  await expect(page.getByText("总耗时 3分0秒")).toBeVisible();
  const path = info.outputPath("devices.sqlite");
  await exportPlan(page, path);
  const db = new DatabaseSync(path);
  try {
    const [first, second] = db
      .prepare("SELECT start_sec,end_sec FROM scheduled_step ORDER BY start_sec")
      .all();
    expect(first.end_sec).toBe(second.start_sec);
    const [plan] = db.prepare("SELECT resources_snapshot FROM cooking_session").all();
    const snapshot = JSON.parse(String(plan.resources_snapshot));
    expect(snapshot.devices).toMatchObject([{ name: "微烤一体机", exclusive: true }]);
    for (const type of ["microwave", "oven"]) {
      expect(snapshot.resources).toContainEqual(
        expect.objectContaining({ type, deviceId: snapshot.devices[0].id }),
      );
    }
  } finally {
    db.close();
  }
});

test("已登录时断网可读取已存菜谱、排程、完成并持久化", async ({ page, context }) => {
  await openKitchen(page);
  let calls = 0;
  await page.route("**/api/recipes/parse", async (route) => {
    calls++;
    const input = ParseRecipeInput.parse(route.request().postDataJSON().input);
    await route.fulfill({ json: recipe(input, 1) });
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.getByRole("textbox", { name: "菜名 1" }).fill("南瓜");
  await button("生成菜谱").click();
  await button("另存").click();
  await button("保存到菜谱库").click();
  await expect(page.getByRole("status").filter({ hasText: "已保存到菜谱库" })).toBeVisible();
  await page.reload();
  await expect(button("南瓜")).toBeVisible();
  await context.setOffline(true);
  try {
    await expect.poll(() => page.evaluate("navigator.onLine")).toBe(false);
    await page.getByRole("textbox", { name: "菜名 1" }).fill("玉米");
    await button("生成菜谱").click();
    await expect(page.getByRole("alert")).toContainText("生成新菜谱需要联网");
    await page.getByRole("textbox", { name: "菜名 1" }).clear();
    await button("南瓜").click();
    await button("生成菜谱").click();
    await button("生成烹饪工序").click();
    await button("开始烹饪").click();
    await button("烹饪完成").click();
    await expect(button("新建今日计划")).toBeVisible();
    await page.getByRole("link", { name: "历史" }).click();
    await expect(page.getByText("已完成", { exact: true })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await expect(page.getByText(/1分钟 · 1 道菜/)).toBeVisible();
  expect(calls).toBe(1);
});
