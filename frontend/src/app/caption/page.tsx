import type { Metadata } from "next";
import { CaptionView } from "@/fitur/caption/CaptionView";

export const metadata: Metadata = { title: "Caption Konten" };

export default function CaptionPage() {
  return <CaptionView />;
}
