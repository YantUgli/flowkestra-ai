import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import { AppProvider } from "@/komponen/AppContext";
import { AppShell } from "@/komponen/AppShell";
import "./globals.css";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B1020",
};

export const metadata: Metadata = {
  title: {
    default: "Flowkestra | Ruang Kerja Campaign",
    template: "%s | Flowkestra",
  },
  applicationName: "Flowkestra",
  description:
    "Ruang kerja campaign untuk satu perusahaan: profil bisnis, brief bersama AI, persetujuan Owner, tugas per peran, pemeriksaan aset, dan evaluasi.",
  icons: {
    icon: "/brand/fk-logo-symbol-multicolor.svg",
  },
  openGraph: {
    title: "Flowkestra",
    description:
      "Ruang kerja campaign terpadu untuk Tim Kreatif, Owner, Marketing, dan Sales.",
    type: "website",
    locale: "id_ID",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
