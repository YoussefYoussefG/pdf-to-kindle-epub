<div align="center">

# 📖 Folio

**Turn any PDF into a clean, reflowable, Kindle-ready EPUB 3 book — 100% privately in your browser.**

Zero server uploads · Zero ads · Zero accounts · Full **Arabic (RTL)** & **English** support

[![Live Demo](https://img.shields.io/badge/Live_Demo-pdf--to--kindle--epub.vercel.app-9A3412?style=for-the-badge)](https://pdf-to-kindle-epub.vercel.app)
[![Privacy](https://img.shields.io/badge/Privacy-100%25_Client--Side-15803D?style=for-the-badge)](#-why-folio)
[![Languages](https://img.shields.io/badge/Languages-Arabic_(RTL)_%2B_English-1C1917?style=for-the-badge)](#-arabic-rtl-support--no-garbled-text)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-focuswithyoussef-5F7FFF?style=for-the-badge&logo=buy-me-a-coffee&logoColor=white)](https://www.buymeacoffee.com/focuswithyoussef)

![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![PDF.js](https://img.shields.io/badge/PDF.js-Self--Hosted_Worker_%26_CMaps-B91C1C?style=flat-square)
![JSZip](https://img.shields.io/badge/JSZip-EPUB_3-F59E0B?style=flat-square)

</div>

---

Reading PDFs on a Kindle is painful — tiny text, awkward zooming, broken page numbers, and reversed Arabic words. Most online converters fix that by making you upload private books to a stranger's server, surrounded by ads and pop-ups.

**Folio does one thing exceptionally well:** it converts your PDFs into clean, Kindle-ready **EPUB 3** books directly inside your browser tab. Your files **never leave your device**.

👉 **Try it live:** [pdf-to-kindle-epub.vercel.app](https://pdf-to-kindle-epub.vercel.app)

---

## ✨ How to Use (30 Seconds)

1. **Drop your files** — Add 1 to 5 `.pdf` files, or a single `.zip` folder containing only valid `.pdf` files.
2. **Preview & tweak** — Edit the Book Title, Author, and Language (auto-detected for Arabic & English), optionally upload a custom cover, and flip any cleanup switch to see the **First-Chapter Preview** update live.
3. **Download** — Click **Download Kindle EPUB** for a single book, or **Download All Kindle EPUBs (N) as .zip** when converting 2–5 books (each card also has its own 1-click download icon).
4. **Send to Kindle** — Drag your downloaded `.epub` file into [amazon.com/sendtokindle](https://www.amazon.com/sendtokindle) and start reading on your Kindle!

---

## 💡 Why Folio?

### 🔒 100% Private by Design
- All PDF parsing, text cleanup, cover rendering, and EPUB 3 packaging happen locally in your browser via `pdfjs-dist` and `jszip`.
- Even the PDF.js **Web Worker**, **169 CMap files**, and **standard fonts** are self-hosted right inside the app — zero external CDNs for document processing and **zero outbound file uploads**.
- No accounts, no tracking cookies, no ads, and no file-size paywalls.

### 🌍 Arabic (RTL) Support — No Garbled Text
Arabic PDFs are notoriously tricky to convert because many tools reverse word order, break ligatures, or spit out gibberish. Folio was engineered to handle Arabic carefully:

- **Self-hosted CMaps & standard fonts** decode CID-keyed / `Identity-H` Arabic PDFs cleanly.
- **Run-aware BiDi reconstruction** keeps Arabic flowing smoothly right-to-left while keeping embedded English words and numbers (like `Next.js 2026` or `EPUB 3`) in the correct left-to-right order.
- **Diacritic & ligature care** normalizes legacy Arabic Presentation Forms (`ﻻ` → `لا`), preserves tashkeel/diacritics accurately (no stray spaces inside words like `أيضًا`), and repairs deterministic UTF-8 mojibake when possible.
- **True RTL Kindle EPUB 3 output** sets `dir="rtl"`, `xml:lang="ar"`, `<spine page-progression-direction="rtl">`, localized Arabic TOC (`فهرس المحتويات`), and generous Arabic reading line-height.
- **Bilingual UI (`EN` ↔ `العربية`)** lets you switch the entire interface between English (LTR) and Arabic (RTL) anytime.
- **Anti-hallucination guard** — Folio **never invents or guesses text**. If a PDF is a scanned image-only document (no text layer) or uses broken non-Unicode font encoding (missing `ToUnicode` CMap), Folio warns you clearly and blocks export instead of giving you unreadable gibberish.

> **Tip for scanned PDFs:** If Folio flags a file as unreadable or scanned, run it through an OCR tool that supports your language (Arabic/English) first, then convert the OCR'd PDF here.

### 📦 Batch Conversion (Up to 5 PDFs) & Strict `.zip` Safety
Convert up to **5 PDFs at once** (selected together or packed inside a `.zip` archive), watch per-file and overall progress bars, and download either individual `.epub` files or everything bundled into one clean `.zip`.

| Input | Accepted? | What Happens |
| --- | :---: | --- |
| Valid `.pdf` (real `%PDF-` header) | ✅ Yes | Added to the queue and converted locally |
| `.zip` containing **only** valid `.pdf` files | ✅ Yes | All PDFs inside are extracted into the queue (up to 5 total) |
| Uploading more than 5 valid PDFs | ⚠️ First 5 | First 5 are queued; extras are skipped with a clear warning |
| `.zip` containing **any** non-PDF file (`.txt`, `.docx`, images, `.rar`, etc.) | ❌ Refused | The **entire `.zip`** is refused with a warning naming the offending file(s) & format rules |
| Renamed fake `.pdf` (missing `%PDF-` header) | ❌ Refused | Refused with a warning explaining the required `%PDF-` format |
| Other extensions (`.docx`, `.epub`, `.rar`, `.png`, etc.) | ❌ Refused | Refused immediately with a clear format warning |

### 🧹 Smart Cleanup & Strict Kindle EPUB 3 Spec
All 4 cleanup toggles are **ON by default** and update the live preview instantly:

- **Strip headers, footers & page numbers** — Removes top/bottom 8% margins, repeated running lines, and standalone page numbers (including Eastern Arabic numerals like `١٢` and `صفحة ٢`).
- **Smart paragraph reflow** — Merges mid-sentence line wraps and de-hyphenates split Latin words (`exam-` + `ple` → `example`) while respecting both LTR and RTL paragraph breaks.
- **Auto chapters & TOC** — Detects headings larger than body text (including Arabic keywords like `الفصل`, `الباب`, `المقدمة`) as `<h1>`/`<h2>` and splits into chapters.
- **Extract Page 1 as Kindle Cover** — Renders Page 1 onto an offscreen `<canvas>` as a crisp JPEG cover, with an option to upload your own JPEG/PNG cover.

Every generated `.epub` strictly follows Amazon **Send to Kindle** and **KDP** standards:
- `mimetype` stored **first** and **uncompressed** (`STORE`, exact `application/epub+zip`).
- Illegal XML 1.0 control characters stripped and `&`, `<`, `>`, `"`, `'` strictly escaped.
- `<?xml version="1.0" encoding="UTF-8"?>` declaration on every XHTML, OPF, NCX, and XML file.
- Both **EPUB 3** (`OEBPS/nav.xhtml`) and **EPUB 2** (`OEBPS/toc.ncx`) tables of contents.
- Both **EPUB 3** (`properties="cover-image"`) and **EPUB 2** (`<meta name="cover" .../>`) cover declarations in `OEBPS/content.opf`.
- Reflowable `OEBPS/styles.css` with no fixed pixel widths or hardcoded colors — works with Kindle font scaling and dark mode.

---

## 🏗️ How It Works Under the Hood

```mermaid
flowchart LR
    A["PDF / PDF-only ZIP<br/>(up to 5 files)"] --> B["Magic-Header &<br/>ZIP Validator"]
    B --> C["PDF.js Worker<br/>+ Local CMaps"]
    C --> D["Text Quality Guard<br/>(Anti-Hallucination)"]
    D --> E["BiDi Reflow,<br/>Cleanup & Chapters"]
    E --> F["Live First-Chapter<br/>Preview (LTR/RTL)"]
    E --> G["JSZip EPUB 3<br/>(or Batch .zip)"]
    G --> H["Kindle / KDP<br/>Ready Download"]
```

Everything inside that diagram executes inside the user's own browser memory.

---

## 🗂️ Project Structure

```text
├── scripts/
│   └── copy-pdf-worker.mjs       # Auto-copies pdf.worker.min.mjs, cmaps/ & standard_fonts/ to public/
├── src/
│   ├── app/
│   │   ├── globals.css           # Warm paper light/dark theme & RTL Kindle preview typography
│   │   ├── layout.tsx            # Fonts (Inter, Newsreader, IBM Plex Arabic, Amiri) & BMC widget
│   │   └── page.tsx              # App entry point
│   ├── components/
│   │   ├── BatchQueue.tsx        # Up-to-5-PDF queue, progress bars & 1-click per-book downloads
│   │   ├── ChapterPreview.tsx    # Live reflowable LTR/RTL preview, TOC & unreadable-text banner
│   │   ├── DonationCard.tsx      # Shown only after conversion; triggers built-in BMC popup
│   │   ├── Header.tsx            # Wordmark, privacy badge, EN/العربية switch & dark mode toggle
│   │   ├── PdfDropzone.tsx       # Drag-and-drop PDF/ZIP upload + explicit format warning alerts
│   │   ├── PdfToEpubApp.tsx      # Main client-side conversion orchestrator
│   │   └── ToggleSwitch.tsx      # Accessible cleanup option switches
│   └── lib/
│       ├── config.ts             # MAX_BATCH_PDFS (5), languages, Send to Kindle & BMC URLs
│       ├── fileValidation.ts     # Strict %PDF- / ZIP validation & batch-limit warnings
│       ├── i18n.ts               # Full English & Arabic UI strings
│       └── pdfToKindleEpub.ts    # Extraction, BiDi normalization, quality guard & EPUB 3 builder
└── next.config.ts
```

---

## 🚀 Run Locally

### Prerequisites
- Node.js `18+` (developed on Node `24`)
- `npm`

### Setup & Development

```bash
git clone https://github.com/YoussefYoussefG/pdf-to-kindle-epub.git
cd pdf-to-kindle-epub
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> `scripts/copy-pdf-worker.mjs` runs automatically on `postinstall`, `predev`, and `prebuild` to copy the exact installed `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` from `node_modules/pdfjs-dist/` into `public/` (gitignored so the repo stays lightweight).

### Production Build & Checks

```bash
npx tsc --noEmit
npm run lint
npm run build
npm start
```

### Optional Environment Variable

The built-in **Buy Me a Coffee** widget (`focuswithyoussef`) is embedded in `src/app/layout.tsx`. You can override the fallback donation URL in the post-conversion card via `.env.local` (or Vercel Project Settings → Environment Variables):

```env
NEXT_PUBLIC_BUYMEACOFFEE_URL=https://www.buymeacoffee.com/focuswithyoussef
```

---

## ☕ Support

Folio is free, open source, and runs with zero ads or tracking. If it saved you time converting books for your Kindle, consider buying a coffee:

<a href="https://www.buymeacoffee.com/focuswithyoussef" target="_blank" rel="noopener noreferrer">
  <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-Support_Folio-5F7FFF?style=for-the-badge&logo=buy-me-a-coffee&logoColor=white" alt="Buy Me a Coffee" />
</a>

---

<div align="center">
  Built with care by <a href="https://youssef-gamal-cv.vercel.app"><strong>Youssef Gamal</strong></a> · Found a bug or an Arabic PDF edge case? Feel free to open an issue!
</div>
