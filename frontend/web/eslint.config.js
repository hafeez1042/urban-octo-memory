import { reactConfig } from "@repo/eslint-config/react";

const restrict = (files, ...patterns) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns }] },
});
const reactQuery = { group: ["@tanstack/*"], message: "Use hooks/useQuery and hooks/useMutation." };
const service = {
  group: ["@/services/**", "**/*.service", "**/lib/http"],
  message: "Use a query or mutation hook.",
};
const library = {
  group: [
    ...[
      "radix-ui",
      "@radix-ui/*",
      "@headlessui/*",
      "@mui/*",
      "@emotion/*",
      "styled-components",
      "@chakra-ui/*",
    ],
    ...[
      "@mantine/*",
      "@fluentui/*",
      "@heroui/*",
      "@nextui-org/*",
      "antd",
      "@ant-design/*",
      "primereact",
      "rsuite",
    ],
    ...["react-bootstrap", "bootstrap", "semantic-ui-react", "flowbite-react", "daisyui"],
  ],
  message: "Use @repo/ui. Add what is missing there, from shadcn.",
};
const icons = {
  group: [
    "react-icons",
    "react-icons/*",
    "@heroicons/*",
    "@fortawesome/*",
    "@tabler/icons-react",
    "@phosphor-icons/*",
  ],
  message: "One icon set: lucide-react.",
};
const outside = (...group) => ({ group, message: "Features do not import each other. Use @/ for the rest." });

export default [
  ...reactConfig,
  restrict(["src/**/*.{ts,tsx}"], library, icons, reactQuery, service),
  restrict(["src/{queries,mutations,services,lib}/**/*.ts"], library, icons, reactQuery),
  restrict(["src/hooks/**/*.ts", "src/App.tsx"], library, icons, service),
  restrict(
    ["src/features/*/*.{ts,tsx}"],
    library,
    icons,
    reactQuery,
    service,
    outside("@/features/**", "../**"),
  ),
  restrict(
    ["src/features/*/*/*.{ts,tsx}"],
    library,
    icons,
    reactQuery,
    service,
    outside("@/features/**", "../../**"),
  ),
  { files: ["src/lib/http.ts"], rules: { "no-restricted-globals": "off" } },
];
