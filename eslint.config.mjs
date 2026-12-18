import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import hooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default defineConfig([
  { ignores: ["dist/**", "data/**", "coverage/**", "**/.*/**"] },
  js.configs.recommended,
  {
    files: ["**/*.{js,mjs,cjs}"],
    ignores: ["public/sw.js"],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["public/sw.js"],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ["**/*.{jsx,tsx}"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { "react-hooks": hooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    extends: [tsPlugin.configs["flat/recommended"]],
  },
  {
    files: ["src/client/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "zod",
              message:
                "Do not import zod in client code; use `import type` from shared/contracts.ts.",
            },
          ],
          patterns: [
            {
              regex: "(^|/)shared/contracts(\\.ts)?$",
              allowTypeImports: true,
              message:
                "Client code may only use `import type` from shared/contracts.ts so Zod is never bundled.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/client/**/*.{js,jsx,mjs}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "zod",
              message: "Do not import zod in client code.",
            },
          ],
          patterns: [
            {
              regex: "(^|/)shared/contracts(\\.ts)?$",
              message:
                "Do not runtime-import shared/contracts.ts in client JS.",
            },
          ],
        },
      ],
    },
  },
]);
