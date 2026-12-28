import type { Metadata } from "next";
import { PenjualanView } from "@/fitur/penjualan/PenjualanView";

export const metadata: Metadata = { title: "Penjualan & WhatsApp" };

export default function PenjualanPage() {
  return <PenjualanView />;
}
