import { expect, test, type APIRequestContext } from "@playwright/test";

async function expectPng(request: APIRequestContext, src: string, sizes: string) {
  const image = await request.get(src);
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toContain("image/png");
  const png = await image.body();
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
}

test("生产 manifest 分别提供通用和 Android 可裁切图标", async ({ request }) => {
  const response = await request.get("./manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const { icons }: { icons: { src: string; sizes: string; type: string; purpose: string }[] } =
    await response.json();
  for (const sizes of ["192x192", "512x512"]) {
    const regular = icons.find((icon) => icon.sizes === sizes && icon.purpose === "any");
    const maskable = icons.find((icon) => icon.sizes === sizes && icon.purpose === "maskable");
    expect(regular).toBeDefined();
    expect(maskable).toBeDefined();
    expect(maskable?.src).not.toBe(regular?.src);
  }
  for (const icon of icons) {
    expect(icon.type).toBe("image/png");
    await expectPng(request, icon.src, icon.sizes);
  }
});

test("iOS 主屏幕使用独立的 180×180 图标", async ({ page, request }) => {
  await page.goto("./");
  const icon = page.locator('link[rel="apple-touch-icon"]');
  const src = "/smart-cooking/apple-touch-icon.png";
  await expect(icon).toHaveAttribute("sizes", "180x180");
  await expect(icon).toHaveAttribute("href", src);
  await expectPng(request, src, "180x180");
});
