import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "public", "tesseract");
mkdirSync(target, { recursive: true });

const files = [
    ["tesseract.js", "dist/worker.min.js"],
    ["tesseract.js-core", "tesseract-core-simd-lstm.wasm.js"],
    ["tesseract.js-core", "tesseract-core-simd-lstm.wasm"],
    ["tesseract.js-core", "tesseract-core-lstm.wasm.js"],
    ["tesseract.js-core", "tesseract-core-lstm.wasm"],
];

for (const [pkg, file] of files) {
    const source = join(root, "node_modules", pkg, file);
    if (!existsSync(source)) {
        throw new Error(`Missing Tesseract asset: ${source}`);
    }
    copyFileSync(source, join(target, file.split("/").pop()));
}

console.log(`Copied ${files.length} Tesseract assets to public/tesseract`);
