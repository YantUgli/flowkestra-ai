"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveStreamEvent } from "./client.ts";
import { getErrorMessage } from "./forms.ts";

type Step = Extract<LiveStreamEvent, { event: "langkah" }>["data"];

/** Runs one request at a time and keeps its name, error and AI steps for the screen. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const run = useCallback(
    async (
      name: string,
      work: (onEvent: (event: LiveStreamEvent) => void, signal: AbortSignal) => Promise<void>,
    ): Promise<boolean> => {
      if (controllerRef.current) return false;
      const controller = new AbortController();
      controllerRef.current = controller;
      setBusy(name);
      setError(null);
      setSteps([]);
      try {
        await work((event) => {
          if (event.event === "langkah" && !controller.signal.aborted) {
            setSteps((current) => [...current, event.data]);
          }
        }, controller.signal);
        return !controller.signal.aborted;
      } catch (err) {
        if (!controller.signal.aborted) setError(getErrorMessage(err));
        return false;
      } finally {
        controllerRef.current = null;
        if (!controller.signal.aborted) setBusy(null);
      }
    },
    [],
  );

  return { busy, error, steps, run };
}
