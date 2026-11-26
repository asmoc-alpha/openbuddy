import path from "node:path";

import { defineConfig } from "vitest/config";

const fromRoot = (relativePath: string): string =>
  path.resolve(process.cwd(), relativePath);

export default defineConfig({
  test: {
    // The packages' logic, and the app's own pure modules (a test there must
    // not import anything that needs a server to exist).
    include: [
      "packages/**/tests/**/*.test.ts",
      "apps/web/src/**/*.test.ts",
    ],
    environment: "node",
  },
  resolve: {
    alias: [
      {
        find: /^@openbuddy\/core\/node$/,
        replacement: fromRoot("packages/core/src/node/index.ts"),
      },
      {
        find: /^@openbuddy\/core\/setup$/,
        replacement: fromRoot("packages/core/src/setup/index.ts"),
      },
      {
        find: /^@openbuddy\/core$/,
        replacement: fromRoot("packages/core/src/index.ts"),
      },
      {
        find: /^@openbuddy\/widgets\/manifests$/,
        replacement: fromRoot("packages/widgets/src/manifests/index.ts"),
      },
      {
        find: /^@openbuddy\/widgets$/,
        replacement: fromRoot("packages/widgets/src/index.ts"),
      },
    ],
  },
});
