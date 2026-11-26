import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// One set of rules for the app and every package. The ignores are written to
// match from any directory: a package's own `lint` runs there, the root's here.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // There is no `pages/` directory: the app uses the App Router only.
  { rules: { "@next/next/no-html-link-for-pages": "off" } },
  globalIgnores([
    "**/node_modules/**",
    "**/.next/**",
    "**/out/**",
    "**/build/**",
    "**/dist/**",
    "**/coverage/**",
    "**/next-env.d.ts",
    ".openbuddy/**",
  ]),
]);
