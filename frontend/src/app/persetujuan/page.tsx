import type { Metadata } from "next";
import { PersetujuanView } from "@/fitur/persetujuan/PersetujuanView";

export const metadata: Metadata = { title: "Persetujuan Brief" };

export default function PersetujuanPage() {
  return <PersetujuanView />;
}
