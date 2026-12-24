import { baseConfig, noDefaultExport } from "./base.js";

const sequelize = ["sequelize", "sequelize/*", "**/config/database"];
const layer = (files, group, message) => ({
  files: [`src/${files}/**/*.ts`],
  rules: {
    "no-restricted-imports": ["error", { patterns: [{ group: [...group, "@repo/*/src/**"], message }] }],
  },
});

/** @type {import("eslint").Linter.Config[]} */
export const backendConfig = [
  ...baseConfig,
  {
    files: ["src/**/*.ts"],
    ignores: ["src/config/env.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        noDefaultExport,
        {
          selector: "CallExpression[callee.property.name='sync'][callee.object.name='sequelize']",
          message: "Use a migration instead of sequelize.sync().",
        },
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: "Read environment variables through src/config/env.ts.",
        },
        {
          selector: "CallExpression[callee.property.name='literal']",
          message: "sequelize.literal() is raw SQL. Use operators or bound replacements.",
        },
      ],
    },
  },
  layer("controllers", ["**/models/**", "**/repositories/**", ...sequelize], "Controllers call services only."),
  layer("services", ["**/models/**", "**/controllers/**", ...sequelize], "Services call repositories only."),
  layer(
    "routes",
    ["**/models/**", "**/repositories/**", "**/services/**", ...sequelize],
    "Routes import controllers, middleware and contracts only.",
  ),
  layer("models", ["**/repositories/**", "**/services/**", "**/controllers/**"], "Models never call up the stack."),
];
