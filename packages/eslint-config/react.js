import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import { baseConfig, noDefaultExport } from "./base.js";
import { lookRules } from "./look.js";

const PALETTE =
  "/(?:^|[\\s:!])(?:bg|text|border(?:-[trblxyse])?|ring|fill|stroke|from|to|via|divide|outline|shadow|decoration|placeholder|accent|caret)-(?:(?:black|white)(?![\\w-])|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d+|\\[(?:#|rgb|hsl|oklch|color:))/";
const colourMessage = "Use a token (bg-primary, text-muted-foreground…), not a literal colour.";

/** @type {import("eslint").Linter.Config[]} */
export const reactConfig = [
  ...baseConfig,
  jsxA11y.flatConfigs.recommended,
  {
    plugins: { "react-hooks": reactHooks },
    languageOptions: { globals: globals.browser },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        noDefaultExport,
        { selector: `Literal[value=${PALETTE}]`, message: colourMessage },
        { selector: `TemplateElement[value.raw=${PALETTE}]`, message: colourMessage },
        {
          selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
          message: "Renders unescaped HTML (XSS).",
        },
        {
          selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]",
          message: "Renders unescaped HTML (XSS).",
        },
        {
          selector:
            "JSXAttribute[name.name='style'] Property[key.name=/color|background/i], JSXAttribute[name.name=/^(style|fill|stroke|stopColor)$/] Literal[value=/#[0-9a-f]{3,8}\\b|\\b(rgb|hsl|oklch)a?\\(/i]",
          message: colourMessage,
        },
        ...lookRules,
      ],
      "no-restricted-globals": [
        "error",
        {
          globals: [
            { name: "fetch", message: "Go through a service and a query hook." },
            { name: "XMLHttpRequest", message: "Go through a service and a query hook." },
            { name: "localStorage", message: "Do not keep tokens or API data in localStorage." },
          ],
          checkGlobalObject: true,
        },
      ],
    },
  },
  {
    // Vendored from shadcn/ui; edited only through tokens.
    files: ["src/primitives/**"],
    rules: {
      "max-lines": "off",
      "no-restricted-syntax": "off",
      "jsx-a11y/label-has-associated-control": "off",
      "jsx-a11y/no-noninteractive-tabindex": "off",
    },
  },
];
