# Folio

A minimalist, **100% client-side** web app that converts PDFs into clean, reflowable, Kindle-ready **EPUB 3** files for Amazon's **Send to Kindle** and **KDP**.

- **Zero uploads, zero accounts, zero ads** — everything runs locally in your browser using `pdfjs-dist` (with a self-hosted Web Worker) and `jszip`.
- **Smart Kindle cleanup** (all enabled by default):
  - Strip headers, footers, and standalone page numbers.
  - Smart paragraph reflow and mid-word de-hyphenation (`exam-` + `ple` → `example`).
  - Automatic heading detection (`<h1>`/`<h2>`), chapter splitting, and dual EPUB 3 (`nav.xhtml`) + EPUB 2 (`toc.ncx`) tables of contents.
  - Extract Page 1 as a JPEG Kindle cover (or upload a custom cover image) with both EPUB 3 and EPUB 2 cover declarations.
- **Strict EPUB 3 packaging** — uncompressed first `mimetype` entry (`application/epub+zip`), strict XML 1.0 escaping, UTF-8 declarations, and reflowable Kindle CSS with dark-mode support.

## Local Development

```bash
npm install
npm run dev
```

`scripts/copy-pdf-worker.mjs` runs automatically on `postinstall`, `predev`, and `prebuild` to copy the exact installed `pdf.worker.min.mjs` into `public/`.

## Configuration

The built-in **Buy Me a Coffee** widget (`focuswithyoussef`) is embedded in `src/app/layout.tsx`. You can override the fallback donation URL (shown in the post-conversion card) via:

```env
NEXT_PUBLIC_BUYMEACOFFEE_URL=https://www.buymeacoffee.com/focuswithyoussef
```

On Vercel, add `NEXT_PUBLIC_BUYMEACOFFEE_URL` under **Project Settings → Environment Variables** and redeploy.
