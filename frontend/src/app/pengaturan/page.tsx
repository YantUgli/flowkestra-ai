import type { Metadata } from "next";
import { PengaturanView } from "@/fitur/pengaturan/PengaturanView";

export const metadata: Metadata = {
  title: "Pengaturan",
};

export default function PengaturanPage() {
  return <PengaturanView />;
}
