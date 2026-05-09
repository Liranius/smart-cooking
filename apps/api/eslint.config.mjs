import { base } from "@smart-cooking/eslint-config";

export default [
  ...base,
  {
    ignores: ["dist", "node_modules", "**/*.cjs"],
  },
];
