import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { ChefHat } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const chef = renderToStaticMarkup(
  createElement(ChefHat, { size: "80%", strokeWidth: 1.7, color: "#38281c" }),
);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(`
    <style>
      body { margin: 0; height: 100vh; display: grid; place-items: center; background: #e5a938 }
    </style>
    ${chef}
  `);

  async function render(name, size) {
    await page.setViewportSize({ width: size, height: size });
    const path = fileURLToPath(new URL(`../public/${name}.png`, import.meta.url));
    await page.screenshot({ path });
  }

  await render("apple-touch-icon", 180);
  for (const size of [192, 512]) await render(`icon-${size}`, size);

  // Android 可裁切安全圆以外的部分（半径为边长的 40%），只缩小厨师帽，保留满版背景。
  await page.addStyleTag({ content: "svg { scale: 0.84 }" });
  for (const size of [192, 512]) await render(`icon-maskable-${size}`, size);
} finally {
  await browser.close();
}
