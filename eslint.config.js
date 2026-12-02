import { defineConfig } from "eslint/config";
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
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [reactPreset],
    rules: { "react/prop-types": "off" },
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    languageOptions: {
      parserOptions: { project: "./apps/web/tsconfig.json", tsconfigRootDir: import.meta.dirname },
    },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
);
