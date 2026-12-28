import type { Metadata } from "next";
import { RiwayatView } from "@/fitur/riwayat/RiwayatView";

export const metadata: Metadata = { title: "Riwayat Aktivitas" };

export default function RiwayatPage() {
  return <RiwayatView />;
}
