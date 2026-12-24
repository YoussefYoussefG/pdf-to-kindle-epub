import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Folio — Private PDF to Kindle EPUB Converter",
  description:
    "Convert PDFs into clean, reflowable, Kindle-ready EPUB 3 files 100% locally in your browser. Zero uploads, zero ads, zero accounts.",
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('folio-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script
          data-name="BMC-Widget"
          data-cfasync="false"
          src="https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js"
          data-id="focuswithyoussef"
          data-description="Support me on Buy me a coffee!"
          data-message="Thank you For you Support! Really Appreciated !"
          data-color="#5F7FFF"
          data-position="Right"
          data-x_margin="18"
          data-y_margin="18"
          defer
        />
      </head>
      <body className="min-h-screen bg-[#FAF7F2] text-[#1C1917] transition-colors duration-200 dark:bg-[#141210] dark:text-[#F5F0E8]">
        {children}
      </body>
    </html>
  );
}
