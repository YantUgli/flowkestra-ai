import type { Metadata } from "next";
import { SubAgentView } from "@/fitur/subagent/SubAgentView";

export const metadata: Metadata = { title: "Sub-Agent (Usulan PRD)" };

export default function SubAgentPage() {
  return <SubAgentView />;
}
