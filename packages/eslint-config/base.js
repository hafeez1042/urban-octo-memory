import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

const TEST_FILES = ["**/tests/**", "**/e2e/**", "**/*.test.*"];

/** Keeps files, functions and nesting small enough to review. */
const sizeRules = {
  "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
  "max-lines-per-function": ["error", { max: 90, skipBlankLines: true, skipComments: true }],
  "max-depth": ["error", 3],
  "max-params": ["error", 4],
  complexity: ["error", 15],
};

const securityRules = {
  eqeqeq: "error",
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-console": "error",
  "@typescript-eslint/no-explicit-any": "error",
};

export const noDefaultExport = {
  selector: "ExportDefaultDeclaration",
  message: "Use a named export.",
};

/** @type {import("eslint").Linter.Config[]} */
export const baseConfig = [
  { ignores: ["dist/**", "lib/**", "coverage/**", "playwright-report/**", "test-results/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    rules: {
      ...sizeRules,
      ...securityRules,
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
    },
  },
  { files: ["src/**"], rules: { "no-restricted-syntax": ["error", noDefaultExport] } },
  { files: TEST_FILES, rules: { "max-lines-per-function": "off" } },
];
