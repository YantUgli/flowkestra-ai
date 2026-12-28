import type { Metadata } from "next";
import { BerandaView } from "@/fitur/beranda/BerandaView";

export const metadata: Metadata = { title: "Beranda" };

export default function HomePage() {
  return <BerandaView />;
}
