import { defineConfig, type PreviewServer, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// Vite's static middleware can send a 304 before applying server.headers.
// WebKit checks COEP again when it revalidates a cached worker script.
function setIsolationHeaders(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((_request, response, next) => {
    response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    response.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
    next();
  });
}

export default defineConfig(({ mode }) => {
  const demo = mode === "demo";
  return {
    base: demo ? "/demo/" : "/smart-cooking/",
    build: { outDir: demo ? "build/demo" : "dist" },
    preview: demo ? { host: "127.0.0.1", port: 4180, strictPort: true } : undefined,
    plugins: [
      react(),
      {
        name: "cross-origin-isolation",
        configureServer: setIsolationHeaders,
        configurePreviewServer: setIsolationHeaders,
      },
      !demo &&
        VitePWA({
          registerType: "autoUpdate",
          scope: "/smart-cooking/",
          workbox: {
            globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,wasm}"],
          },
          manifest: {
            name: "Smart Cooking",
            short_name: "烹饪",
            description: "智能烹饪规划 PWA",
            theme_color: "#0f172a",
            background_color: "#ffffff",
            display: "standalone",
            scope: "/smart-cooking/",
            start_url: "/smart-cooking/",
            icons: [
              {
                src: "/smart-cooking/icon-192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "/smart-cooking/icon-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "any",
              },
              {
                src: "/smart-cooking/icon-maskable-192.png",
                sizes: "192x192",
                type: "image/png",
                purpose: "maskable",
              },
              {
                src: "/smart-cooking/icon-maskable-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
              },
            ],
          },
        }),
    ],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "src"),
      },
    },
    assetsInclude: ["**/*.sql", "**/*.wasm"],
    optimizeDeps: {
      exclude: ["@sqlite.org/sqlite-wasm"],
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: demo
        ? undefined
        : {
            "/smart-cooking/api": {
              target:
                process.env.SMART_COOKING_API_ORIGIN ??
                `http://127.0.0.1:${process.env.PORT ?? "3001"}`,
              changeOrigin: true,
              rewrite: (p) => p.replace(/^\/smart-cooking\/api/, ""),
            },
          },
    },
  };
});
