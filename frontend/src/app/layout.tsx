import type { Metadata } from "next";
import "../index.css";

export const metadata: Metadata = {
  title: "Flowkestra",
  description: "AI Workforce, Growth CRM, Creative Studio & Back Office.",
  icons: { icon: "/brand/fk-logo-symbol-multicolor.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
