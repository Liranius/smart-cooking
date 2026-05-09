import { reactPreset } from "@smart-cooking/eslint-config";

export default [
  ...reactPreset,
  {
    rules: {
      // TypeScript handles prop validation
      "react/prop-types": "off",
    },
  },
  {
    ignores: ["dist", "node_modules"],
  },
];
