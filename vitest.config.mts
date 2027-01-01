import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        exclude: [...configDefaults.exclude, "e2e/**"],
    },
    resolve: {
        alias: {
            "@": fileURLToPath(new URL(".", import.meta.url)),
            // pdf.js needs the legacy build when running in Node (tests).
            "pdfjs-dist": fileURLToPath(
                new URL("node_modules/pdfjs-dist/legacy/build/pdf.mjs", import.meta.url),
            ),
        },
    },
});
