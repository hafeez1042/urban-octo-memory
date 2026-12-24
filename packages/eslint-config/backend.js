import { baseConfig, noDefaultExport } from "./base.js";

const forbid = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          ...patterns,
          { group: ["@repo/*/src/**"], message: "Import from lib, such as @repo/types/lib/errors." },
        ],
      },
    ],
  },
});

/** Every package that runs on the server. */
export const backendConfig = [
  ...baseConfig,
  forbid(["src/**/*.ts"], []),
  {
    files: ["src/**/*.ts"],
    ignores: ["src/config/env.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Read environment variables through src/config/env.ts.",
        },
      ],
      "no-restricted-syntax": [
        "error",
        noDefaultExport,
        {
          selector:
            "CallExpression[callee.property.name='sync']:matches([callee.object.name=/^(sequelize|database|[A-Z].*)$/], [callee.object.property.name=/^(sequelize|model)$/])",
          message: "Change tables with a migration, never with sync().",
        },
        {
          selector:
            "CallExpression[callee.property.name='literal'][callee.object.name!='z'], ImportSpecifier[imported.name='literal']",
          message: "sequelize.literal() is raw SQL. Use operators or bound replacements.",
        },
        {
          // A variable is refused too: it may have been built from strings.
          selector:
            "CallExpression[callee.property.name='query'][arguments.0.type!='Literal']:not([arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0])",
          message: "Write the SQL as one fixed text inside query(). Values go into replacements.",
        },
        {
          selector: "CallExpression[callee.property.name='destroy'] Property[key.name='force']",
          message: "Records are soft-deleted.",
        },
      ],
    },
  },
];

const database = ["sequelize", "sequelize/*", "**/config/database"];
const models = "**/models/**";
const repositories = "**/repositories/**";
const services = "**/services/**";
const controllers = "**/controllers/**";
const layer = (name, group, message) => forbid([`src/${name}/**/*.ts`], [{ group, message }]);

/** An API with the layers of rules/backend/layers.md. */
export const serviceConfig = [
  ...backendConfig,
  forbid(
    ["src/**/*.ts"],
    [
      {
        group: [models, repositories, ...database],
        message: "Only repositories use the database. Call a service.",
      },
    ],
    ["src/server.ts", "src/config/**"],
  ),
  layer("controllers", [models, repositories, ...database], "Controllers call services only."),
  layer("services", [models, controllers, "**/routes/**", ...database], "Services call repositories only."),
  layer("repositories", [services, controllers, "**/routes/**"], "Repositories never call up the stack."),
  layer(
    "routes",
    [models, repositories, services, ...database],
    "Routes import controllers, middleware and contracts only.",
  ),
  layer("models", [repositories, services, controllers], "Models never call up the stack."),
];
