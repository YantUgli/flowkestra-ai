import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Star,
  Trash2,
  Unplug,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api.js";
import { ConfirmDeleteButton } from "@/components/confirm-delete.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { getErrorMessage } from "@/lib/errors.ts";
import { HistoryImportCard } from "./whatsapp-history-import-card.tsx";
import {
  CHANNEL_ROLE_OPTIONS,
  describeTransport,
  type ChannelDetail,
  type ChannelRole,
  type TransportMode,
  type WorkspaceChannelItem,
} from "./whatsapp-shared.ts";

type WhatsappConnectionPanelProps = {
  channel: WorkspaceChannelItem;
  detail: ChannelDetail | null | undefined;
  canManage: boolean;
  onDeleted: () => void;
};

export default function WhatsappConnectionPanel({
  channel,
  detail,
  canManage,
  onDeleted,
}: WhatsappConnectionPanelProps) {
  const updateConfig = useMutation(api.channels.updateChannelConfig);
  const promotePrimary = useMutation(api.channels.promotePrimaryChannel);
  const removeChannel = useMutation(api.channels.removeChannel);
  const recordChannelTestSend = useMutation(api.channels.recordChannelTestSend);
  const connectGateway = useAction(api.channels.connectGateway);
  const disconnectGateway = useAction(api.channels.disconnectGateway);
  const sendViaGateway = useAction(api.channels.sendViaGateway);
  const verifyMetaChannel = useAction(api.channels.verifyMetaChannel);
  const syncMetaTemplates = useAction(api.channels.syncMetaTemplates);

  const [label, setLabel] = useState(channel.label);
  const [role, setRole] = useState<ChannelRole>(channel.channelRole);
  const [department, setDepartment] = useState(channel.department ?? "");
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const [transportMode, setTransportMode] = useState<TransportMode>(
    channel.transportMode,
  );
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState(
    channel.metaPhoneNumberId ?? "",
  );
  const [metaWabaId, setMetaWabaId] = useState(channel.metaWabaId ?? "");
  const [metaAccessToken, setMetaAccessToken] = useState("");
  const [metaVerifyToken, setMetaVerifyToken] = useState(
    channel.metaVerifyToken ?? "",
  );
  const [savingTransport, setSavingTransport] = useState(false);
  const [verifyingMeta, setVerifyingMeta] = useState(false);
  const [syncingMetaTemplates, setSyncingMetaTemplates] = useState(false);

  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState(
    "Hello! This is a quick test message from Growth Agent.",
  );
  const [sendingTest, setSendingTest] = useState(false);

  const identityDirty =
    label.trim() !== channel.label.trim() ||
    role !== channel.channelRole ||
    department.trim() !== (channel.department ?? "").trim();

  const transportDirty =
    transportMode !== channel.transportMode ||
    metaPhoneNumberId.trim() !== (channel.metaPhoneNumberId ?? "").trim() ||
    metaWabaId.trim() !== (channel.metaWabaId ?? "").trim() ||
    metaVerifyToken.trim() !== (channel.metaVerifyToken ?? "").trim() ||
    metaAccessToken.trim().length > 0;

  const canPromote =
    !channel.isPrimary &&
    (channel.channelRole === "crm" || channel.channelRole === "backup");

  const saveBaseArgs = () => ({
    channelId: channel._id,
    autoReplyEnabled: channel.autoReplyEnabled,
    ignoreGroups:
      role === "internal"
        ? false
        : channel.channelRole === "internal"
          ? true
          : channel.ignoreGroups,
    dailyLimitEnabled: channel.dailyLimitEnabled,
    dailyLimitCount: channel.dailyLimitCount,
    scheduleEnabled: channel.scheduleEnabled,
    activeDays: channel.activeDays,
    startHour: channel.startHour,
    endHour: channel.endHour,
    timezoneOffsetMinutes: -new Date().getTimezoneOffset(),
  });

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !label.trim() || savingIdentity) return;
    setSavingIdentity(true);
    try {
      await updateConfig({
        ...saveBaseArgs(),
        label: label.trim(),
        channelRole: role,
        department: department.trim(),
      });
      toast.success("Line details saved");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save line details"));
    } finally {
      setSavingIdentity(false);
    }
  };

  const handlePromotePrimary = async () => {
    if (!canManage || promoting) return;
    setPromoting(true);
    try {
      await promotePrimary({ channelId: channel._id });
      setRole("crm");
      toast.success(`"${channel.label}" is now your Primary CRM line.`);
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not promote line"));
    } finally {
      setPromoting(false);
    }
  };

  const handleSaveTransport = async (): Promise<boolean> => {
    if (!canManage || savingTransport) return false;
    setSavingTransport(true);
    try {
      await updateConfig({
        ...saveBaseArgs(),
        ignoreGroups:
          channel.channelRole === "internal" ? false : channel.ignoreGroups,
        transportMode,
        metaPhoneNumberId: metaPhoneNumberId.trim() || undefined,
        metaWabaId: metaWabaId.trim() || undefined,
        ...(metaAccessToken.trim()
          ? { metaAccessToken: metaAccessToken.trim() }
          : {}),
        metaVerifyToken: metaVerifyToken.trim() || undefined,
      });
      setMetaAccessToken("");
      toast.success(`Connection mode saved (${describeTransport(transportMode)})`);
      return true;
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not save connection mode"));
      return false;
    } finally {
      setSavingTransport(false);
    }
  };

  const canVerifyMeta = Boolean(
    metaPhoneNumberId.trim() &&
      (channel.hasMetaAccessToken || metaAccessToken.trim().length > 0),
  );
  const canShowSyncMetaTemplates = Boolean(
    channel.metaWabaId && channel.hasMetaAccessToken,
  );

  const handleVerifyMeta = async () => {
    if (!canManage || verifyingMeta || !canVerifyMeta) return;
    setVerifyingMeta(true);
    try {
      if (transportDirty) {
        const saved = await handleSaveTransport();
        if (!saved) return;
      }
      const res = await verifyMetaChannel({ channelId: channel._id });
      if (!res.ok) {
        toast.error(res.error || "Could not verify Meta connection");
        return;
      }
      const summaryParts = [
        res.displayName,
        res.phoneNumber,
        res.qualityRating ? `Quality: ${res.qualityRating}` : null,
      ].filter(Boolean);
      toast.success(
        summaryParts.length > 0
          ? `Connected to Meta — ${summaryParts.join(" · ")}`
          : "Meta connection verified",
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not verify Meta connection"));
    } finally {
      setVerifyingMeta(false);
    }
  };

  const handleSyncMetaTemplates = async () => {
    if (!canManage || syncingMetaTemplates || !canShowSyncMetaTemplates) return;
    setSyncingMetaTemplates(true);
    try {
      if (transportDirty) {
        const saved = await handleSaveTransport();
        if (!saved) return;
      }
      const res = await syncMetaTemplates({
        workspaceId: channel.workspaceId,
        channelId: channel._id,
      });
      if (!res.ok) {
        toast.error(res.error || "Could not sync Meta templates");
        return;
      }
      const synced = res.syncedCount ?? 0;
      const approved = res.approvedCount ?? 0;
      toast.success(
        `Synced ${synced} template${synced === 1 ? "" : "s"} (${approved} approved)`,
      );
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not sync Meta templates"));
    } finally {
      setSyncingMetaTemplates(false);
    }
  };

  const handleConnect = async () => {
    if (!canManage || connecting) return;
    setConnecting(true);
    try {
      await connectGateway({ channelId: channel._id });
      toast.success("QR code ready — scan with WhatsApp on your phone.");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not start QR pairing"));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!canManage || disconnecting) return;
    setDisconnecting(true);
    try {
      await disconnectGateway({ channelId: channel._id });
      toast.success("WhatsApp disconnected");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not disconnect WhatsApp"));
    } finally {
      setDisconnecting(false);
    }
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim() || !testMessage.trim() || sendingTest) return;
    setSendingTest(true);
    try {
      const res = await sendViaGateway({
        channelId: channel._id,
        phone: testPhone.trim(),
        text: testMessage.trim(),
      });
      if (!res.ok) {
        throw new Error(res.error || "Could not send test message");
      }
      await recordChannelTestSend({
        channelId: channel._id,
        phone: testPhone.trim(),
        text: testMessage.trim(),
      });
      toast.success("Test message sent");
    } catch (error) {
      toast.error(getErrorMessage(error, "Could not send test message"));
    } finally {
      setSendingTest(false);
    }
  };

  const handleDelete = async () => {
    if (channel.status !== "disconnected") {
      await disconnectGateway({ channelId: channel._id }).catch(() => {});
    }
    await removeChannel({ channelId: channel._id });
    toast.success("WhatsApp line removed");
    onDeleted();
  };

  const liveQr = detail?.qrDataUrl ?? channel.qrDataUrl;
  const liveError = detail?.lastError ?? channel.lastError;
  const liveStatus = detail?.status ?? channel.status;
  const liveDisplayName = detail?.displayName ?? channel.displayName;
  const livePhone = detail?.phoneNumber ?? channel.phoneNumber;

  return (
    <div className="space-y-4">
      <HistoryImportCard channel={channel} canManage={canManage} mode="prompt" />

      {/* Connection Method & Pairing */}
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">Connection Method</h3>
            <p className="text-xs text-muted-foreground">
              Official Meta Cloud API and Coexistence keep your business number
              safe from bans at scale. QR / Linked Device is fastest for quick
              testing and internal team groups.
            </p>
          </div>
          <Select
            value={transportMode}
            disabled={!canManage}
            onValueChange={(v) => setTransportMode(v as TransportMode)}
          >
            <SelectTrigger className="h-9 w-full text-xs sm:w-72">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="meta_cloud">
                Official Meta Cloud API (Recommended for CRM)
              </SelectItem>
              <SelectItem value="meta_coexistence">
                WhatsApp Coexistence (Recommended for CRM)
              </SelectItem>
              <SelectItem value="qr">QR / Linked Device</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {transportMode === "qr" &&
          (role === "crm" || channel.channelRole === "crm") && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-xs text-muted-foreground">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                Best for quick testing and internal team groups. For high-volume
                customer messaging, Official Meta Cloud API or Coexistence is
                recommended to avoid number bans.
              </span>
            </div>
          )}

        {transportMode !== "qr" ? (
          <div className="space-y-3 border-t pt-4">
            {liveStatus === "connected" && (
              <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.05] px-3 py-2 text-xs">
                <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
                <span className="min-w-0 truncate font-medium text-foreground">
                  {liveDisplayName || "Meta Cloud Connected"}
                </span>
                {livePhone && (
                  <span className="shrink-0 text-muted-foreground">
                    · {livePhone}
                  </span>
                )}
              </div>
            )}
            {liveStatus === "error" && liveError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{liveError}</span>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 @[480px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wa-meta-phone" className="text-xs">
                  Meta Phone Number ID
                </Label>
                <Input
                  id="wa-meta-phone"
                  value={metaPhoneNumberId}
                  disabled={!canManage}
                  onChange={(e) => setMetaPhoneNumberId(e.target.value)}
                  placeholder="e.g. 104293847192837"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-meta-biz" className="text-xs">
                  WhatsApp Business Account ID
                </Label>
                <Input
                  id="wa-meta-biz"
                  value={metaWabaId}
                  disabled={!canManage}
                  onChange={(e) => setMetaWabaId(e.target.value)}
                  placeholder="e.g. 209384710293847"
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 @[480px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wa-meta-token" className="text-xs">
                  Access Token
                </Label>
                <Input
                  id="wa-meta-token"
                  type="password"
                  value={metaAccessToken}
                  disabled={!canManage}
                  onChange={(e) => setMetaAccessToken(e.target.value)}
                  placeholder={
                    channel.hasMetaAccessToken
                      ? "•••••••• (saved — type to replace)"
                      : "Paste token from Meta"
                  }
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wa-meta-verify" className="text-xs">
                  Webhook Verify Token
                </Label>
                <Input
                  id="wa-meta-verify"
                  value={metaVerifyToken}
                  disabled={!canManage}
                  onChange={(e) => setMetaVerifyToken(e.target.value)}
                  placeholder="e.g. my-company-verify-2026"
                  className="h-8 text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
              <span className="truncate text-muted-foreground">
                Callback URL:{" "}
                <code className="text-foreground">/webhooks/meta/whatsapp</code>
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 cursor-pointer gap-1 px-2 text-xs"
                onClick={() => {
                  const url = `${window.location.origin}/webhooks/meta/whatsapp`;
                  void navigator.clipboard.writeText(url);
                  toast.success("Callback URL copied");
                }}
              >
                <Copy className="size-3" />
                Copy
              </Button>
            </div>
            {canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canVerifyMeta || verifyingMeta || savingTransport}
                    title={
                      !canVerifyMeta
                        ? "Enter Phone Number ID and Access Token first"
                        : transportDirty
                          ? "Saves credentials and verifies connection with Meta"
                          : "Verify this number with Meta Cloud API"
                    }
                    onClick={() => void handleVerifyMeta()}
                    className="cursor-pointer gap-1.5 text-xs"
                  >
                    {verifyingMeta ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <CheckCircle2 className="size-3.5" />
                    )}
                    <span>
                      {verifyingMeta ? "Verifying..." : "Verify Connection"}
                    </span>
                  </Button>
                  {canShowSyncMetaTemplates && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={syncingMetaTemplates || savingTransport}
                      title={
                        transportDirty
                          ? "Saves credentials and syncs approved templates from Meta"
                          : "Pull approved message templates from Meta Business Manager"
                      }
                      onClick={() => void handleSyncMetaTemplates()}
                      className="cursor-pointer gap-1.5 text-xs"
                    >
                      {syncingMetaTemplates ? (
                        <Spinner className="size-3.5" />
                      ) : (
                        <RefreshCw className="size-3.5" />
                      )}
                      <span>
                        {syncingMetaTemplates
                          ? "Syncing..."
                          : "Sync Meta Templates"}
                      </span>
                    </Button>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={!transportDirty || savingTransport || verifyingMeta}
                  onClick={() => void handleSaveTransport()}
                  className="cursor-pointer gap-1.5"
                >
                  {savingTransport && <Spinner className="size-3.5" />}
                  <span>Save Connection Details</span>
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 border-t pt-4">
            {channel.transportMode !== "qr" && canManage && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                <span>Save to switch this line back to QR / Linked Device mode.</span>
                <Button
                  type="button"
                  size="sm"
                  disabled={savingTransport}
                  onClick={() => void handleSaveTransport()}
                  className="h-7 cursor-pointer text-xs"
                >
                  {savingTransport && <Spinner className="mr-1 size-3" />}
                  Save Mode
                </Button>
              </div>
            )}

            {liveStatus === "connected" ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Smartphone className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {liveDisplayName || "WhatsApp Connected"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {livePhone || "Linked device active"}
                    </p>
                  </div>
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disconnecting}
                    onClick={() => void handleDisconnect()}
                    className="cursor-pointer gap-1.5"
                  >
                    {disconnecting ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <Unplug className="size-3.5" />
                    )}
                    <span>Disconnect</span>
                  </Button>
                )}
              </div>
            ) : liveStatus === "qr_ready" && liveQr ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border bg-background/60 p-5 text-center">
                <div className="rounded-xl border bg-white p-3">
                  <img
                    src={liveQr}
                    alt="WhatsApp pairing QR code"
                    className="size-52"
                  />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Scan with WhatsApp on your phone
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Open WhatsApp &rarr; Settings &rarr; Linked Devices &rarr;
                    Link a Device
                  </p>
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={disconnecting}
                    onClick={() => void handleDisconnect()}
                    className="cursor-pointer text-xs text-muted-foreground"
                  >
                    Cancel pairing
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-background/60 p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">
                    {liveStatus === "error"
                      ? "Connection needs attention"
                      : "Not paired yet"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {liveStatus === "error" && liveError
                      ? liveError
                      : "Generate a QR code and link this number from WhatsApp on your phone."}
                  </p>
                </div>
                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    disabled={connecting}
                    onClick={() => void handleConnect()}
                    className="cursor-pointer gap-1.5"
                  >
                    {connecting ? (
                      <Spinner className="size-3.5" />
                    ) : (
                      <QrCode className="size-3.5" />
                    )}
                    <span>
                      {liveStatus === "error" ? "Try Again" : "Connect with QR"}
                    </span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Line Name, Role & Department */}
      <form
        onSubmit={(e) => void handleSaveIdentity(e)}
        className="space-y-4 rounded-xl border bg-card p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Line Name &amp; Role</h3>
            <p className="text-xs text-muted-foreground">
              Label each number clearly so your team knows which line serves
              customers, backup, or internal chat.
            </p>
          </div>
          {channel.isPrimary ? (
            <Badge
              variant="outline"
              className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
            >
              <Star className="size-3 fill-current" />
              Primary CRM
            </Badge>
          ) : (
            canManage &&
            canPromote && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={promoting}
                onClick={() => void handlePromotePrimary()}
                className="h-8 cursor-pointer gap-1.5 text-xs"
              >
                {promoting ? (
                  <Spinner className="size-3" />
                ) : (
                  <Star className="size-3" />
                )}
                <span>Promote to Primary</span>
              </Button>
            )
          )}
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="wa-line-label" className="text-xs font-medium">
              Line Name
            </Label>
            <Input
              id="wa-line-label"
              value={label}
              disabled={!canManage}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
              className="h-9 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 @[480px]:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wa-line-role" className="text-xs font-medium">
                Role
              </Label>
              <Select
                value={role}
                disabled={!canManage}
                onValueChange={(v) => setRole(v as ChannelRole)}
              >
                <SelectTrigger id="wa-line-role" className="h-9 w-full text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CHANNEL_ROLE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-line-dept" className="text-xs font-medium">
                Department (Optional)
              </Label>
              <Input
                id="wa-line-dept"
                value={department}
                disabled={!canManage}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Sales, Support"
                maxLength={40}
                className="h-9 text-xs"
              />
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          {CHANNEL_ROLE_OPTIONS.find((r) => r.value === role)?.description}
        </p>

        {canManage && (
          <div className="flex justify-end border-t pt-3">
            <Button
              type="submit"
              size="sm"
              disabled={!identityDirty || !label.trim() || savingIdentity}
              className="cursor-pointer gap-1.5"
            >
              {savingIdentity && <Spinner className="size-3.5" />}
              <span>Save Line Details</span>
            </Button>
          </div>
        )}
      </form>

      {/* Test Send (connected QR or Meta Cloud / Coexistence) */}
      {liveStatus === "connected" && canManage && (
        <form
          onSubmit={(e) => void handleTestSend(e)}
          className="space-y-3 rounded-xl border bg-card p-5"
        >
          <div>
            <h3 className="text-sm font-semibold">Send a Test Message</h3>
            <p className="text-xs text-muted-foreground">
              {channel.transportMode === "qr"
                ? "Verify this number can send messages smoothly."
                : "Verify this Meta line can send messages smoothly. Free-form replies require an active 24h window from the recipient."}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              placeholder="Phone (e.g. 628123456789)"
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="h-9 text-xs sm:w-48"
            />
            <Input
              placeholder="Test message..."
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              className="h-9 flex-1 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              disabled={sendingTest || !testPhone.trim() || !testMessage.trim()}
              className="h-9 cursor-pointer gap-1.5"
            >
              {sendingTest ? (
                <Spinner className="size-3.5" />
              ) : (
                <Send className="size-3.5" />
              )}
              <span>Send Test</span>
            </Button>
          </div>
        </form>
      )}

      {/* Remove Line */}
      {canManage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/5 px-5 py-3.5">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-destructive">
              Remove this WhatsApp line
            </p>
            <p className="text-[11px] text-muted-foreground">
              Disconnects pairing and removes this line&apos;s activity log and
              group toggles. Saved Chat Insights reports stay intact.
            </p>
          </div>
          <ConfirmDeleteButton
            itemName={channel.label}
            itemType="WhatsApp line"
            confirmLabel="Remove Line"
            description={`Are you sure you want to remove "${channel.label}"? This disconnects the phone session, removes its message log, and clears its group toggles.`}
            size="sm"
            variant="outline"
            className="cursor-pointer gap-1.5 border-destructive/40 text-xs text-destructive hover:bg-destructive/10"
            onConfirm={handleDelete}
          >
            <Trash2 className="size-3.5" />
            <span>Remove Line</span>
          </ConfirmDeleteButton>
        </div>
      )}
    </div>
  );
}
