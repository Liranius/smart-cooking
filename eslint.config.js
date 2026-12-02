import { defineConfig } from "eslint/config";
import { builtinModules } from "node:module";
import { base, reactPreset } from "@smart-cooking/eslint-config";

export default defineConfig(
  {
    ignores: [
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "**/.turbo/**",
      ".worktrees/**",
      ".superpowers/**",
      ".playwright-mcp/**",
      ".idea/**",
    ],
  },
  ...base,
  { files: ["**/*.cjs"], languageOptions: { sourceType: "commonjs" } },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    extends: [reactPreset],
    rules: { "react/prop-types": "off" },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: {
        project: ["./apps/web/tsconfig.json", "./apps/web/tsconfig.test.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    ignores: ["**/*.{spec,test}.{ts,tsx}"],
    rules: {
      "no-restricted-globals": ["error", "process", "Buffer", "require", "__dirname", "__filename"],
      "no-restricted-imports": ["error", { paths: builtinModules, patterns: ["node:*"] }],
    },
  },
  {
    files: ["apps/web/*.config.{js,ts}"],
    rules: { "no-restricted-globals": ["error", "document", "window", "localStorage"] },
  },
);
