import type { Metadata } from "next";
import { BriefView } from "@/fitur/brief/BriefView";

export const metadata: Metadata = { title: "Brief & Chat Kreatif" };

export default function BriefPage() {
  return <BriefView />;
}
