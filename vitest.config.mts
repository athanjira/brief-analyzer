import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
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
