import type { Metadata } from "next";
import { TugasView } from "@/fitur/tugas/TugasView";

export const metadata: Metadata = { title: "Tugas & Chat Peran" };

export default function TugasPage() {
  return <TugasView />;
}
