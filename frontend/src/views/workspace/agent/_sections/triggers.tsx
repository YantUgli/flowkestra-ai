import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Plus, Zap } from "lucide-react";
import { toast } from "sonner";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { TRIGGERS_API } from "@/lib/milestone2-api.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { useAgentDraft } from "../_lib/use-agent-draft.ts";
import type { TriggerDef } from "../_lib/trigger-catalog.ts";
import TriggerCatalogDialog from "../_components/triggers/trigger-catalog-dialog.tsx";
import TriggerConnectStep, {
  type TriggerConnectState,
} from "../_components/triggers/trigger-connect-step.tsx";
import TriggerFormDialog, {
  type TriggerCreateInput,
} from "../_components/triggers/trigger-form-dialog.tsx";
import TriggerRow from "../_components/triggers/trigger-row.tsx";

type Step =
  | { name: "closed" }
  | { name: "catalog" }
  | { name: "form"; def: TriggerDef }
  | { name: "connect"; connect: TriggerConnectState };

export default function TriggersSection() {
  const { agent } = useAgentDraft();
  const agentId = agent._id as Id<"agents">;

  const triggers = useQuery(TRIGGERS_API.listByAgent, { agentId });
  const createTrigger = useMutation(TRIGGERS_API.create);
  const toggleTrigger = useMutation(TRIGGERS_API.toggle);
  const removeTrigger = useMutation(TRIGGERS_API.remove);
  const rotateSecret = useMutation(TRIGGERS_API.rotateWebhookSecret);
  const testFire = useMutation(TRIGGERS_API.testFire);

  const [step, setStep] = useState<Step>({ name: "closed" });
  const [saving, setSaving] = useState(false);

  const pick = (def: TriggerDef) => {
    setStep({ name: "form", def });
  };

  const create = async (values: TriggerCreateInput) => {
    if (step.name !== "form") return;
    const currentDef = step.def;
    setSaving(true);
    try {
      const result = await createTrigger({ agentId, ...values });
      const normalized =
        typeof result === "string"
          ? {
              triggerId: result as Id<"agentTriggers">,
              webhookUrl: null,
              webhookSecret: null,
              nextRunAt: null,
            }
          : result;

      toast.success(`Trigger "${values.name}" saved.`);
      setStep({
        name: "connect",
        connect: {
          triggerId: normalized.triggerId,
          def: currentDef,
          triggerName: values.name,
          webhookUrl: normalized.webhookUrl,
          webhookSecret: normalized.webhookSecret,
          scheduleSummary: values.summary,
          nextRunAt: normalized.nextRunAt ?? undefined,
        },
      });
      return normalized;
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not create trigger"));
      return undefined;
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (
    triggerId: Id<"agentTriggers">,
    enabled: boolean,
  ) => {
    try {
      await toggleTrigger({ triggerId, enabled });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update trigger"));
    }
  };

  const handleDelete = async (triggerId: Id<"agentTriggers">) => {
    try {
      await removeTrigger({ triggerId });
      toast.success("Trigger deleted.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not delete trigger"));
    }
  };

  const handleTestFire = async (triggerId: Id<"agentTriggers">) => {
    await testFire({ triggerId });
  };

  const handleRotateSecret = async (triggerId: Id<"agentTriggers">) => {
    return await rotateSecret({ triggerId });
  };

  const addButton = (
    <Button
      type="button"
      size="sm"
      onClick={() => setStep({ name: "catalog" })}
      className="cursor-pointer"
    >
      <Plus className="size-4" aria-hidden="true" /> Create trigger
    </Button>
  );

  const connectedSlugs = (triggers ?? []).map((t) => t.slug);

  return (
    <div className="space-y-4">
      {triggers === undefined ? (
        <Skeleton className="h-32 w-full" />
      ) : triggers.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Zap />
            </EmptyMedia>
            <EmptyTitle>No triggers yet</EmptyTitle>
            <EmptyDescription>
              Run this agent on a schedule, webhook, or app event.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{addButton}</EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="flex justify-end">{addButton}</div>
          <ul className="space-y-2.5">
            {triggers.map((t) => (
              <TriggerRow
                key={t._id}
                trigger={t}
                onToggle={(enabled) => void handleToggle(t._id, enabled)}
                onDelete={() => void handleDelete(t._id)}
                onTestFire={() => handleTestFire(t._id)}
                onRotateSecret={() => handleRotateSecret(t._id)}
              />
            ))}
          </ul>
        </>
      )}

      <TriggerCatalogDialog
        open={step.name === "catalog"}
        connectedSlugs={connectedSlugs}
        onPick={pick}
        onClose={() => setStep({ name: "closed" })}
      />
      <TriggerFormDialog
        def={step.name === "form" ? step.def : null}
        saving={saving}
        onBack={() => setStep({ name: "catalog" })}
        onClose={() => setStep({ name: "closed" })}
        onCreate={create}
      />
      <TriggerConnectStep
        state={step.name === "connect" ? step.connect : null}
        onClose={() => setStep({ name: "closed" })}
        onTestFire={handleTestFire}
      />
    </div>
  );
}
