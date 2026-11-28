import type { Metadata } from "next";
import { Inter, Literata } from "next/font/google";
import "./globals.css";

// Inter for interface text, Literata (serif) for reading text — both cover Uzbek and Russian.
const inter = Inter({ subsets: ["latin", "latin-ext", "cyrillic"] });
const literata = Literata({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-literata" });

export const metadata: Metadata = {
  title: "MathText Interactive",
  description: "Bilingual Interactive Mathematics Textbook",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={literata.variable}>
      <body className={`${inter.className} antialiased`}>
        {children}
      </body>
    </html>
  );
}
