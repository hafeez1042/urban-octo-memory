import { baseConfig } from "@repo/eslint-config/base";
import { reactConfig } from "@repo/eslint-config/react";

const web = reactConfig.map((config) => ({
  ...config,
  files: (config.files ?? ["**/*.{ts,tsx}"]).map((pattern) => `web/${pattern}`),
}));

export default [
  ...baseConfig,
  ...web.filter((config) => !config.ignores),
  {
    files: ["tests/helpers/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly", setTimeout: "readonly" } },
    rules: { "no-console": "off" },
  },
  { files: ["web/src/api/**"], rules: { "no-restricted-globals": "off" } },
  // Playwright reads the pattern to learn which fixtures are used, also when there are none.
  { files: ["e2e/**"], rules: { "no-empty-pattern": ["error", { allowObjectPatternsAsParameters: true }] } },
];
