import type { Metadata } from "next";
import { MasukView } from "@/fitur/masuk/MasukView";

export const metadata: Metadata = { title: "Masuk & Daftar Paket" };

export default function MasukPage() {
  return <MasukView />;
}
