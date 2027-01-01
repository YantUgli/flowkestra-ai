import { createContext, useContext } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api.js";

export type WorkspaceSessionData = {
  workspace: FunctionReturnType<typeof api.workspaces.get> | undefined;
  workspaces: FunctionReturnType<typeof api.workspaces.listMine> | undefined;
  supportAccess: FunctionReturnType<typeof api.saas.admin.getSupportAccess> | undefined;
};

export const WorkspaceSessionContext = createContext<WorkspaceSessionData | null>(null);

/** Reads the shared workspace session fetched by WorkspaceLayout (or null outside layout, e.g., tests). */
export function useOptionalWorkspaceSession(): WorkspaceSessionData | null {
  return useContext(WorkspaceSessionContext);
}
