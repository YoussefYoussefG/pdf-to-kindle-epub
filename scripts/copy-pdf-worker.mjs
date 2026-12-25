import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const pdfjsDir = path.join(rootDir, "node_modules", "pdfjs-dist");
const buildDir = path.join(pdfjsDir, "build");
const publicDir = path.join(rootDir, "public");

fs.mkdirSync(publicDir, { recursive: true });

// 1. Worker script
const workerCandidates = ["pdf.worker.min.mjs", "pdf.worker.mjs"];
const workerSrc = workerCandidates
  .map((name) => path.join(buildDir, name))
  .find((candidate) => fs.existsSync(candidate));

if (workerSrc) {
  fs.copyFileSync(workerSrc, path.join(publicDir, "pdf.worker.min.mjs"));
  console.log(
    `[copy-pdf-worker] Copied ${path.basename(workerSrc)} -> public/pdf.worker.min.mjs`
  );
} else {
  console.warn(
    `[copy-pdf-worker] Could not find PDF.js worker in ${buildDir}. Skipping.`
  );
}

// 2. CMaps (essential for CID-keyed / Identity-H Arabic & CJK PDFs)
const cmapsSrc = path.join(pdfjsDir, "cmaps");
const cmapsDest = path.join(publicDir, "cmaps");
if (fs.existsSync(cmapsSrc)) {
  fs.cpSync(cmapsSrc, cmapsDest, { recursive: true, force: true });
  console.log("[copy-pdf-worker] Copied cmaps -> public/cmaps");
} else {
  console.warn(`[copy-pdf-worker] Could not find ${cmapsSrc}. Skipping.`);
}

// 3. Standard fonts
const fontsSrc = path.join(pdfjsDir, "standard_fonts");
const fontsDest = path.join(publicDir, "standard_fonts");
if (fs.existsSync(fontsSrc)) {
  fs.cpSync(fontsSrc, fontsDest, { recursive: true, force: true });
  console.log("[copy-pdf-worker] Copied standard_fonts -> public/standard_fonts");
} else {
  console.warn(`[copy-pdf-worker] Could not find ${fontsSrc}. Skipping.`);
}
