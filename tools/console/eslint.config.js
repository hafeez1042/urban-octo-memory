import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

const SCREENS = ["web/**/*.{ts,tsx}", "ui/**/*.{ts,tsx}"];

const noDefaultExport = { selector: "ExportDefaultDeclaration", message: "Use a named export." };
const COLOUR =
  "/(?:^|[\\s:!])(?:bg|text|border(?:-[trblxyse])?|ring|fill|stroke|from|to|via|divide|outline|shadow)-(?:(?:black|white)(?![\\w-])|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d+|\\[(?:#|rgb|hsl|oklch))/";
const colourMessage = "Use a colour from ui/styles/tokens.css, such as bg-primary.";

export default [
  { ignores: ["dist", "playwright-report", "test-results"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      // Small enough to review.
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 90, skipBlankLines: true, skipComments: true }],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
      complexity: ["error", 15],
      eqeqeq: "error",
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "no-console": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  {
    files: ["server/**", "shared/**", ...SCREENS],
    rules: { "no-restricted-syntax": ["error", noDefaultExport] },
  },
  { ...jsxA11y.flatConfigs.recommended, files: SCREENS },
  {
    files: SCREENS,
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: globals.browser },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-globals": ["error", { name: "fetch", message: "Go through web/src/api/client.ts." }],
      "no-restricted-syntax": [
        "error",
        noDefaultExport,
        { selector: `Literal[value=${COLOUR}]`, message: colourMessage },
        { selector: `TemplateElement[value.raw=${COLOUR}]`, message: colourMessage },
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: "Renders unescaped HTML." },
      ],
    },
  },
  { files: ["web/src/api/client.ts"], rules: { "no-restricted-globals": "off" } },
  {
    // Copied from shadcn/ui; the look is changed in ui/styles/tokens.css.
    files: ["ui/primitives/**"],
    rules: { "jsx-a11y/label-has-associated-control": "off", "no-restricted-syntax": "off" },
  },
  { files: ["**/tests/**", "e2e/**"], rules: { "max-lines-per-function": "off" } },
  {
    files: ["tests/helpers/*.mjs", "tests/helpers/bin/*"],
    languageOptions: { globals: globals.node },
    rules: { "no-console": "off" },
  },
  // Playwright reads the pattern to learn which fixtures are used, also when there are none.
  { files: ["e2e/**"], rules: { "no-empty-pattern": ["error", { allowObjectPatternsAsParameters: true }] } },
];
