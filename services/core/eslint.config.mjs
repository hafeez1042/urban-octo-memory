import { serviceConfig } from "@repo/eslint-config/backend";

export default [
  ...serviceConfig,
  {
    files: ["**/*.cjs", ".sequelizerc"],
    languageOptions: {
      globals: { module: "readonly", require: "readonly", process: "readonly", __dirname: "readonly" },
    },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
];
