import type { Metadata } from "next";
import { StrategiView } from "@/fitur/strategi/StrategiView";

export const metadata: Metadata = { title: "Strategi 4 Tahap" };

export default function StrategiPage() {
  return <StrategiView />;
}
