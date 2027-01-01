import { IntegrationIcon } from "@/components/integration-icon.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import type { ChannelDef } from "../../_lib/channel-catalog.ts";

type Props = {
  channel: ChannelDef | null;
  connected: boolean;
  onToggle: (slug: string) => void;
  onClose: () => void;
};

export default function ChannelDialog({ channel, connected, onToggle, onClose }: Props) {
  return (
    <Dialog open={channel !== null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        {channel && (
          <>
            <DialogHeader>
              <div className="flex items-center gap-2.5">
                <IntegrationIcon slug={channel.slug} className="size-7" />
                <DialogTitle>{channel.name}</DialogTitle>
              </div>
              <DialogDescription>{channel.description}</DialogDescription>
            </DialogHeader>
            <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
              Enable {channel.name} on this agent. Connect your company&apos;s {channel.name} credentials in{" "}
              <span className="font-medium text-foreground">Settings → Connections &amp; Defaults</span>.
            </p>
            <DialogFooter>
              <Button variant="ghost" onClick={onClose} className="cursor-pointer">
                Close
              </Button>
              <Button
                variant={connected ? "destructive" : "default"}
                onClick={() => {
                  onToggle(channel.slug);
                  onClose();
                }}
                className="cursor-pointer"
              >
                {connected ? "Disconnect" : `Connect ${channel.name}`}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
