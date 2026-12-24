import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const buildDir = path.join(rootDir, "node_modules", "pdfjs-dist", "build");
const publicDir = path.join(rootDir, "public");
const destPath = path.join(publicDir, "pdf.worker.min.mjs");

const candidates = ["pdf.worker.min.mjs", "pdf.worker.mjs"];
const srcPath = candidates
  .map((name) => path.join(buildDir, name))
  .find((candidate) => fs.existsSync(candidate));

if (!srcPath) {
  console.warn(
    `[copy-pdf-worker] Could not find PDF.js worker in ${buildDir}. Skipping.`
  );
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(srcPath, destPath);
console.log(
  `[copy-pdf-worker] Copied ${path.basename(srcPath)} -> public/pdf.worker.min.mjs`
);
