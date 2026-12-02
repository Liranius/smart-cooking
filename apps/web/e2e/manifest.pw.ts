import { expect, test } from "@playwright/test";

test("生产 manifest 中的安装图标可下载，尺寸符合声明", async ({ request }) => {
  const response = await request.get("./manifest.webmanifest");
  expect(response.ok()).toBe(true);
  const manifest: { icons: { src: string; sizes: string; type: string }[] } = await response.json();
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
    expect.arrayContaining(["192x192", "512x512"]),
  );
  for (const icon of manifest.icons) {
    const image = await request.get(icon.src);
    expect(image.ok()).toBe(true);
    expect(image.headers()["content-type"]).toContain("image/png");
    const png = await image.body();
    expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
  }
});
