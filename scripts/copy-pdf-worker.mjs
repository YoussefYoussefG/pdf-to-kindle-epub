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

// 4. WASM decoders (JBIG2, OpenJPEG, QCMS color management)
const wasmSrc = path.join(pdfjsDir, "wasm");
const wasmDest = path.join(publicDir, "wasm");
if (fs.existsSync(wasmSrc)) {
  fs.cpSync(wasmSrc, wasmDest, { recursive: true, force: true });
  console.log("[copy-pdf-worker] Copied wasm -> public/wasm");
} else {
  console.warn(`[copy-pdf-worker] Could not find ${wasmSrc}. Skipping.`);
}

// 5. ICC color profiles
const iccsSrc = path.join(pdfjsDir, "iccs");
const iccsDest = path.join(publicDir, "iccs");
if (fs.existsSync(iccsSrc)) {
  fs.cpSync(iccsSrc, iccsDest, { recursive: true, force: true });
  console.log("[copy-pdf-worker] Copied iccs -> public/iccs");
} else {
  console.warn(`[copy-pdf-worker] Could not find ${iccsSrc}. Skipping.`);
}
