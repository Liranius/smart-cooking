export default {
  extends: ["stylelint-config-standard"],
  ignoreFiles: ["**/{dist,build,coverage,node_modules,playwright-report,test-results}/**"],
  rules: {
    "at-rule-no-unknown": [true, { ignoreAtRules: ["tailwind", "apply"] }],
    "at-rule-prelude-no-invalid": [true, { ignoreAtRules: ["apply"] }],
  },
};
