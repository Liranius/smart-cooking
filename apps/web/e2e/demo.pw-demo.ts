import { expect, test } from "@playwright/test";

test("无需服务器即可排程、烹饪和查看历史，刷新恢复空白历史", async ({ page, context }) => {
  const requests: string[] = [];
  context.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith("/demo/") || path.includes("/api/")) requests.push(path);
  });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("./");
  await expect(button("查看 3 道菜谱")).toBeVisible();
  await expect(page.getByText("演示模式")).toBeVisible();
  await expect(page.getByRole("link", { name: "设置" })).toHaveCount(0);
  await expect(page.getByLabel("菜名 1")).toHaveCount(0);
  await button("查看 3 道菜谱").click();
  await expect(button("重生成")).toHaveCount(0);
  await button("生成烹饪工序").click();
  const steps = page.getByRole("list", { name: "烹饪步骤清单" }).getByRole("listitem");
  await expect(steps).toHaveCount(11);
  await expect(page.getByText("总耗时 30分0秒")).toBeVisible();
  await expect(steps.filter({ hasText: "拍黄瓜切蒜" })).toContainText("8:00 - 11:00");
  await expect(steps.filter({ hasText: "切番茄打蛋" })).toContainText("11:00 - 15:00");
  await button("开始烹饪").click();
  await steps.first().getByRole("button", { name: "完成" }).click();
  await expect(button("完成")).toHaveCount(10);
  await button("烹饪完成").click();
  await expect(button("新建今日计划")).toBeVisible();
  await page.getByRole("link", { name: "历史" }).click();
  await expect(page.getByText("30分钟 · 3 道菜")).toBeVisible();
  await expect(button("查看详情")).toBeEnabled();
  await page.reload();
  await expect(page.getByText("暂无烹饪记录。")).toBeVisible();
  await button("重新体验").click();
  await expect(button("查看 3 道菜谱")).toBeVisible();
  expect(await context.cookies()).toEqual([]);
  expect(context.serviceWorkers()).toEqual([]);
  expect(
    await page.evaluate(`(async () => {
      const root = await navigator.storage.getDirectory();
      const files = [];
      for await (const name of root.keys()) files.push(name);
      return { files, databases: await indexedDB.databases() };
    })()`),
  ).toEqual({ files: [], databases: [] });
  expect(requests).toEqual([]);
});

test("窄屏可改选菜谱，演示不显示模型或备份设置", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("./settings");
  await expect(page).toHaveURL(/\/demo\/today$/);
  await expect(page.getByText("导入数据库")).toHaveCount(0);
  const dish = page.getByRole("button", { name: /玉米胡萝卜汤/ });
  await dish.click();
  await expect(dish).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "查看 2 道菜谱" }).click();
  await page.getByRole("button", { name: "重新选菜" }).click();
  await expect(dish).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "查看 2 道菜谱" }).click();
  await page.getByRole("button", { name: "生成烹饪工序" }).click();
  await expect(page.getByRole("list", { name: "烹饪步骤清单" }).getByRole("listitem")).toHaveCount(
    7,
  );
  await expect(page.getByText("切玉米和胡萝卜")).toHaveCount(0);
});
