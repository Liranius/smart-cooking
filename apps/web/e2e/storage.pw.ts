import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test as base, type Page } from "@playwright/test";

const test = base.extend<{ profile: string }>({
  // The per-test output path can exceed WebKit's Windows path limit for IndexedDB.
  profile: async ({ browserName }, use) => {
    const directory = await mkdtemp(join(tmpdir(), `sc-${browserName}-`));
    try {
      await use(directory);
    } finally {
      await rm(directory, { recursive: true, force: true, maxRetries: 3 });
    }
  },
});

test.use({ serviceWorkers: "block" });

const openSnapshot = `new Promise((resolve, reject) => {
  const request = indexedDB.open("smart-cooking-sqlite", 1);
  request.onupgradeneeded = () => request.result.createObjectStore("snapshots");
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
})`;

const ingredientsRoute = "**/smart-cooking/ingredients";

async function withoutIsolation(page: Page) {
  // Reproduce a missing proxy VFS without mocking SQLite or the filesystem.
  await page.route(ingredientsRoute, async (route) => {
    const response = await route.fetch();
    const headers = response.headers();
    delete headers["cross-origin-embedder-policy"];
    delete headers["cross-origin-opener-policy"];
    await route.fulfill({ response, headers });
  });
}

async function login(page: Page) {
  await page.goto("./ingredients");
  await page.getByLabel("用户名").fill("browser-test");
  await page.getByLabel("密码").fill("local-e2e-password");
  await page.getByRole("button", { name: "登录" }).click();
}

async function addIngredient(page: Page) {
  await login(page);
  await expect(
    page.getByRole("button", { name: "添加食材" }).or(page.getByRole("alert")),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("alert"), "SQLite 必须能打开持久化存储").toHaveCount(0);
  await page.getByRole("button", { name: "添加食材" }).click();
  await page.getByLabel("名称").fill("本地存储检查");
  await page.getByRole("button", { name: "添加", exact: true }).click();
  await expect(page.getByText("本地存储检查", { exact: true })).toBeVisible();
}

test(
  "刷新和关闭浏览器后都能从同一配置读回食材",
  { tag: "@opfs" },
  async ({ playwright, browserName, baseURL, profile }) => {
    const launch = () =>
      playwright[browserName].launchPersistentContext(profile, {
        baseURL,
        serviceWorkers: "block",
      });
    const context = await launch();
    try {
      const page = await context.newPage();
      await addIngredient(page);
      await page.reload();
      expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(true);
      await expect(page.getByText("本地存储检查", { exact: true })).toBeVisible({ timeout: 15000 });
    } finally {
      await context.close();
    }
    const reopened = await launch();
    try {
      const page = await reopened.newPage();
      await page.goto("./ingredients");
      const ingredient = page.getByText("本地存储检查", { exact: true });
      const username = page.getByLabel("用户名");
      await expect(ingredient.or(username)).toBeVisible({ timeout: 15000 });
      if (await username.isVisible()) await login(page);
      await expect(ingredient).toBeVisible();
    } finally {
      await reopened.close();
    }
  },
);

test(
  "旧版零字节文件不遮住快照，并发打开和快照损坏时拒绝写入",
  { tag: "@opfs" },
  async ({ playwright, browserName, baseURL }) => {
    const context = await playwright[browserName].launchPersistentContext("", {
      baseURL,
      serviceWorkers: "block",
    });
    try {
      const page = await context.newPage();
      await page.goto("./login");
      // Reproduce an interrupted first open with an empty OPFS file and snapshot store.
      await page.evaluate(`(async () => {
        const root = await navigator.storage.getDirectory();
        await root.getFileHandle("smart-cooking.sqlite", { create: true });
        (await ${openSnapshot}).close();
      })()`);
      await addIngredient(page);
      const other = await context.newPage();
      await other.goto("./ingredients");
      await expect(other.getByRole("alert")).toContainText("无法打开本地数据库");
      await expect(other.getByRole("button", { name: "添加食材" })).toHaveCount(0);
      await other.close();
      await page.reload();
      await expect(page.getByText("本地存储检查", { exact: true })).toBeVisible();

      await page.evaluate(`(async () => {
        const db = await ${openSnapshot};
        const tx = db.transaction("snapshots", "readwrite");
        tx.objectStore("snapshots").put(new Uint8Array([1, 2, 3]), "main");
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve;
          tx.onabort = () => reject(tx.error);
        });
        db.close();
      })()`);
      await page.reload();
      await expect(page.getByRole("alert")).toContainText("无法打开本地数据库");
      await expect(page.getByRole("button", { name: "添加食材" })).toHaveCount(0);
      expect(
        await page.evaluate(`(async () => {
        const db = await ${openSnapshot};
        const read = db.transaction("snapshots").objectStore("snapshots").get("main");
        return new Promise((resolve, reject) => {
          read.onsuccess = () => resolve(Array.from(read.result));
          read.onerror = () => reject(read.error);
        });
      })()`),
      ).toEqual([1, 2, 3]);
    } finally {
      await context.close();
    }
  },
);

test("无跨源隔离时通过 SAH 池持久化，恢复隔离后仍读取同一份数据", async ({ page }) => {
  await withoutIsolation(page);
  await addIngredient(page);
  expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(false);
  await page.unrouteAll();
  const other = await page.context().newPage();
  await other.goto("./ingredients");
  await expect(other.getByRole("alert")).toContainText("无法打开本地数据库");
  await other.close();
  await page.reload();
  expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(true);
  await expect(page.getByText("本地存储检查", { exact: true })).toBeVisible({ timeout: 15000 });
});

test("原有 OPFS 数据库不可用时阻止写入，恢复后原数据仍在", async ({ page }) => {
  await withoutIsolation(page);
  // The last route runs first. Keep isolation on the initial visit only.
  await page.route(ingredientsRoute, (route) => route.continue(), { times: 1 });
  await addIngredient(page);
  expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(true);
  await page.reload();
  expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(false);
  await expect(page.getByRole("alert")).toContainText("无法打开本地数据库");
  await expect(page.getByRole("button", { name: "添加食材" })).toHaveCount(0);
  await page.unrouteAll();
  await page.getByRole("button", { name: "重新加载" }).click();
  await expect(page.getByText("本地存储检查", { exact: true })).toBeVisible();
  expect(await page.evaluate<boolean>("crossOriginIsolated")).toBe(true);
});
