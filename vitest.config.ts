import { defineConfig } from "vitest/config";

/**
 * This project is NodeNext ESM: source files import each other with explicit
 * `.js` specifiers that actually point at `.ts` files on disk. Vite/Vitest keeps
 * extensions verbatim, so we add a pre-resolver that redirects a relative `.js`
 * specifier to its `.ts` sibling when one exists (falling through otherwise).
 */
export default defineConfig({
  plugins: [
    {
      name: "resolve-ts-from-js-specifier",
      enforce: "pre",
      async resolveId(source, importer) {
        if (
          importer &&
          source.endsWith(".js") &&
          (source.startsWith("./") || source.startsWith("../"))
        ) {
          const resolved = await this.resolve(
            source.replace(/\.js$/, ".ts"),
            importer,
            { skipSelf: true },
          );
          if (resolved) return resolved;
        }
        return null;
      },
    },
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
