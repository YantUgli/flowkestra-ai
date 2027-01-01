import { useState } from "react";
import { useMutation } from "convex/react";
import { useParams } from "react-router-dom";
import { CheckCircle2, Layers, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import type { Id } from "@/convex/_generated/dataModel.d.ts";
import { VERTICAL_CARTRIDGES, type CartridgeId } from "@/convex/lib/cartridges.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Label } from "@/components/ui/label.tsx";
import { getErrorMessage } from "@/lib/errors.ts";

export default function CartridgesTab() {
  const { workspaceId } = useParams();
  const wsId = workspaceId as Id<"workspaces">;
  const installCartridge = useMutation(api.cartridges.installCartridge);
  const [installingId, setInstallingId] = useState<CartridgeId | null>(null);
  const [installedIds, setInstalledIds] = useState<Record<string, boolean>>({});
  const [applyCustomization, setApplyCustomization] = useState(true);

  const handleInstall = async (cartridgeId: CartridgeId) => {
    setInstallingId(cartridgeId);
    try {
      const res = await installCartridge({
        workspaceId: wsId,
        cartridgeId,
        applyCustomization,
      });
      setInstalledIds((prev) => ({ ...prev, [cartridgeId]: true }));
      const appliedExtras: string[] = [];
      if (res.appliedTabLabels) appliedExtras.push("tab names");
      if (res.appliedPipelineStages) appliedExtras.push("pipeline stages");
      const appliedSuffix =
        appliedExtras.length > 0 ? ` + applied ${appliedExtras.join(" & ")}` : "";
      toast.success(
        `Installed ${res.cartridgeName}: +${res.addedSops} SOPs, +${res.addedAgents} agent(s), +${res.addedForms} quote form, +${res.addedTemplates} WA template(s)${appliedSuffix}`,
      );
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not install starter pack"));
    } finally {
      setInstallingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-muted/20 p-4">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">
            Turnkey Vertical Starter Packs
          </h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Install a complete starter pack in 1 click (SOPs, Guided Discovery playbook, interactive Quote Calculator, Meta WhatsApp templates, and a specialist agent). Non-destructive — existing items are never overwritten.
        </p>
        <div className="mt-3 flex items-start gap-2.5 border-t border-border/60 pt-3">
          <Checkbox
            id="starter-pack-apply-customization"
            checked={applyCustomization}
            onCheckedChange={(checked) => setApplyCustomization(checked === true)}
            className="mt-0.5 cursor-pointer"
          />
          <div className="space-y-0.5">
            <Label
              htmlFor="starter-pack-apply-customization"
              className="cursor-pointer text-xs font-medium text-foreground"
            >
              Also apply recommended tab names &amp; pipeline stages (non-destructive)
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Fills in unset Sales &amp; Operations tab names and upgrades an untouched empty pipeline without overwriting existing work.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {VERTICAL_CARTRIDGES.map((c) => {
          const isBusy = installingId === c.id;
          const isDone = Boolean(installedIds[c.id]);
          return (
            <Card key={c.id} className="flex flex-col justify-between">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{c.name}</CardTitle>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {c.badge}
                  </Badge>
                </div>
                <CardDescription className="text-xs">{c.tagline}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
                  <Badge variant="secondary" className="text-[10px]">
                    SOPs + Guided Discovery
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    Quote Calculator
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {c.waTemplates.length} WA Template(s)
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {c.agents.length} Specialist Agent
                  </Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={isDone ? "outline" : "default"}
                  disabled={isBusy}
                  onClick={() => void handleInstall(c.id)}
                  className="w-full cursor-pointer gap-1.5"
                >
                  {isBusy ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      Installing...
                    </>
                  ) : isDone ? (
                    <>
                      <CheckCircle2 className="size-3.5 text-emerald-500" />
                      Installed (Click to Sync Missing)
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5" />
                      1-Click Install Starter Pack
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
