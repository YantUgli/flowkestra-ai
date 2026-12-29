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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0e14" },
  ],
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

const COLOR_SCHEME_INIT_SCRIPT =
  'try{var m=localStorage.getItem("fk-color-scheme");if(m==="light"||m==="dark"){var e=document.querySelector(\'meta[name="color-scheme"]\');if(e)e.setAttribute("content",m);document.documentElement.setAttribute("data-theme",m);document.documentElement.style.colorScheme=m;}var mt=localStorage.getItem("fk-motion-mode");var sr=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;document.documentElement.setAttribute("data-motion",mt==="full"?"full":mt==="reduced"?"reduced":(sr?"reduced":"full"));}catch(t){}';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${spaceGrotesk.variable} ${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <script dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_INIT_SCRIPT }} />
      </head>
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
