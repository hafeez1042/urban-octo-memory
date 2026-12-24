import { reactConfig } from "@repo/eslint-config/react";

const restrict = (files, patterns, ignores = []) => ({
  files,
  ignores,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});
const reactQuery = { group: ["@tanstack/*"], message: "Use hooks/useQuery and hooks/useMutation." };

export default [
  ...reactConfig,
  restrict(["src/**/*.{ts,tsx}"], [reactQuery], ["src/hooks/**", "src/App.tsx"]),
  restrict(
    ["src/features/**/*.{ts,tsx}"],
    [
      reactQuery,
      { group: ["**/services/**", "**/lib/http"], message: "Use a query or mutation hook." },
      { group: ["@/features/**"], message: "Features do not import each other." },
    ],
  ),
  { files: ["src/lib/http.ts"], rules: { "no-restricted-globals": "off" } },
];
