import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flowkestra",
  description: "Ruang kerja campaign untuk satu perusahaan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
