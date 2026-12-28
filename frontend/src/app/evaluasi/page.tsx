import type { Metadata } from "next";
import { EvaluasiView } from "@/fitur/evaluasi/EvaluasiView";

export const metadata: Metadata = { title: "Tautan & Evaluasi" };

export default function EvaluasiPage() {
  return <EvaluasiView />;
}
