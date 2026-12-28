import type { Metadata } from "next";
import { MeetingView } from "@/fitur/meeting/MeetingView";

export const metadata: Metadata = { title: "Meeting Tim (Usulan PRD)" };

export default function MeetingPage() {
  return <MeetingView />;
}
