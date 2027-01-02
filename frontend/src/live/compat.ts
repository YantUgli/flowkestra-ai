import { UNHANDLED } from "../compat/rpc-helpers.ts";
import { isLiveSession } from "./session.ts";

/** The demo room starts ready to use, so the workspace setup tour must not cover it. */
export function dispatchLiveQuery(rpcKey: string): unknown {
  if (rpcKey !== "onboarding:getState" || !isLiveSession()) return UNHANDLED;
  return {
    completed: true,
    dismissed: true,
    currentStep: 0,
    steps: [],
    tourActive: false,
    tourCompleted: true,
    tourSeq: 0,
    hasCompletedOnboarding: true,
    phase: "done",
    shouldAutoStart: false,
  };
}
