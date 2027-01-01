export type GraphNodeType =
  | "company"
  | "project"
  | "agent"
  | "contact"
  | "memory"
  | "sop";

export type GraphNode = {
  id: string;
  type: GraphNodeType;
  label: string;
  subtitle?: string;
  scope: "company" | "project" | "user" | "contact" | "agent";
  memoryKind?: "decision" | "client_fact" | "preference" | "constraint" | "procedure" | "open_question";
  supersededAt?: string;
  projectId?: string;
  rawTable?: "companyMemories" | "projectMemories" | "userMemories" | "agentMemories" | "contactProfiles";
  rawId?: string;
  meta?: Record<string, unknown>;
};
