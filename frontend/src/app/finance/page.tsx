import type { Metadata } from "next";
import { FinanceView } from "@/fitur/finance/FinanceView";

export const metadata: Metadata = { title: "Anggaran & Finance (Usulan PRD)" };

export default function FinancePage() {
  return <FinanceView />;
}
