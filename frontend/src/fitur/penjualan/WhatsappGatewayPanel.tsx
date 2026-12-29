"use client";

import { useState, type FormEvent } from "react";
import { WA_GATEWAY_ENGINES } from "@/api/growthWorkbench";
import type { WaGatewayEngine } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconCheck, IconCopy, IconPlug, IconPlus } from "@/komponen/icons";
import { QrCodeSvg } from "@/komponen/QrCodeSvg";
import { Badge, Button, Card } from "@/komponen/ui";

export function WhatsappGatewayPanel({
  onOpenKanban,
}: {
  onOpenKanban?: () => void;
}) {
  const {
    activeRole,
    waGateway,
    updateWaGateway,
    waThreads,
    sendWaThreadMessage,
    simulateIncomingWaMessage,
    createDealFromWaThread,
    quickReplies,
    pushToast,
    runCopilotPrompt,
  } = useAppState();

  const canManage = activeRole === "sales" || activeRole === "owner";
  const engineMeta = WA_GATEWAY_ENGINES[waGateway.engine];

  const [selectedThreadId, setSelectedThreadId] = useState<string>(waThreads[0]?.id ?? "");
  const [replyDraft, setReplyDraft] = useState("");
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [simName, setSimName] = useState("");
  const [simText, setSimText] = useState("");
  const [showSimForm, setShowSimForm] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const activeThread =
    waThreads.find((t) => t.id === selectedThreadId) ?? waThreads[0] ?? null;

  function handleSend(event: FormEvent) {
    event.preventDefault();
    if (!activeThread) return;
    const res = sendWaThreadMessage(activeThread.id, replyDraft);
    if (!res.ok) {
      setErrorText(res.error ?? "Gagal mengirim pesan.");
      return;
    }
    setErrorText(null);
    setReplyDraft("");
  }

  function handleSimulateIncoming(event: FormEvent) {
    event.preventDefault();
    simulateIncomingWaMessage({
      nama: simName || "Prospek Webhook Baru",
      teks: simText || "Halo, saya mau tanya harga paket terbaru.",
    });
    setSimName("");
    setSimText("");
    setShowSimForm(false);
  }

  function handleCopyCmd() {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(engineMeta.perintahDocker);
    }
    setCopiedCmd(true);
    pushToast("Perintah Docker/install disalin.");
    setTimeout(() => setCopiedCmd(false), 1800);
  }

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-[var(--fk-border-default)] pb-3">
          <div className="flex items-start gap-2">
            <IconPlug className="mt-0.5 h-4 w-4 text-[var(--fk-text-secondary)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                Koneksi WhatsApp Open-Source (GitHub)
              </h2>
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Sambungkan server WAHA, Evolution API, atau Baileys milik Anda lewat REST + QR + Webhook.
              </p>
            </div>
          </div>
          <Badge
            tone={
              waGateway.status === "terhubung"
                ? "growth"
                : waGateway.status === "menunggu_qr"
                  ? "plan"
                  : "neutral"
            }
          >
            {waGateway.status === "terhubung"
              ? "Terhubung (Simulasi)"
              : waGateway.status === "menunggu_qr"
                ? "Menunggu Scan QR"
                : "Terputus"}
          </Badge>
        </div>

        <div className="mb-4 grid gap-2 sm:grid-cols-3">
          {(["waha", "evolution_api", "baileys"] as WaGatewayEngine[]).map((code) => {
            const meta = WA_GATEWAY_ENGINES[code];
            const active = waGateway.engine === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={active}
                disabled={!canManage}
                onClick={() =>
                  updateWaGateway({
                    engine: code,
                    baseUrl:
                      code === "evolution_api"
                        ? "http://localhost:8080"
                        : "http://localhost:3008",
                  })
                }
                className={`fk-interactive rounded-[8px] border p-3 text-left ${
                  active
                    ? "border-[var(--fk-blue-600)] bg-[var(--fk-blue-50)]"
                    : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] hover:bg-[var(--fk-bg-card)]"
                }`}
              >
                <p className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                  {meta.nama}
                </p>
                <p className="font-numeric mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                  github.com/{meta.repo}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="min-w-0 space-y-3">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="wa-base-url" className="mb-1 block text-xs font-semibold">
                  Base URL server
                </label>
                <input
                  id="wa-base-url"
                  type="url"
                  disabled={!canManage}
                  value={waGateway.baseUrl}
                  onChange={(e) => updateWaGateway({ baseUrl: e.target.value })}
                  className="font-numeric min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="wa-session" className="mb-1 block text-xs font-semibold">
                  Nama sesi / instance
                </label>
                <input
                  id="wa-session"
                  type="text"
                  disabled={!canManage}
                  value={waGateway.sessionName}
                  onChange={(e) => updateWaGateway({ sessionName: e.target.value })}
                  className="font-numeric min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="wa-webhook" className="mb-1 block text-xs font-semibold">
                  Webhook URL masuk
                </label>
                <input
                  id="wa-webhook"
                  type="url"
                  disabled={!canManage}
                  value={waGateway.webhookUrl}
                  onChange={(e) => updateWaGateway({ webhookUrl: e.target.value })}
                  className="font-numeric min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
              <div>
                <label htmlFor="wa-key" className="mb-1 block text-xs font-semibold">
                  API Key (opsional)
                </label>
                <input
                  id="wa-key"
                  type="password"
                  disabled={!canManage}
                  value={waGateway.apiKey}
                  onChange={(e) => updateWaGateway({ apiKey: e.target.value })}
                  placeholder="••••••••"
                  className="font-numeric min-h-[38px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
                />
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-2 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-2.5 sm:flex-row sm:items-center sm:justify-between">
              <code className="min-w-0 flex-1 overflow-x-auto break-all font-mono text-[11px] text-[var(--fk-text-primary)]">
                {engineMeta.perintahDocker}
              </code>
              <Button
                variant="secondary"
                className="min-h-[30px] shrink-0 gap-1 px-2.5 text-xs sm:min-h-[28px]"
                onClick={handleCopyCmd}
              >
                {copiedCmd ? (
                  <IconCheck className="h-3.5 w-3.5 text-[var(--fk-green-text)]" />
                ) : (
                  <IconCopy className="h-3.5 w-3.5" />
                )}
                {copiedCmd ? "Disalin" : "Salin"}
              </Button>
            </div>

            <div className="flex flex-wrap gap-2">
              {waGateway.status === "terputus" ? (
                <Button
                  variant="primary"
                  disabled={!canManage}
                  onClick={() => updateWaGateway({ status: "menunggu_qr" })}
                >
                  Buat QR Pairing
                </Button>
              ) : null}
              {waGateway.status === "menunggu_qr" ? (
                <Button
                  variant="primary"
                  disabled={!canManage}
                  onClick={() =>
                    updateWaGateway({ status: "terhubung", lastEventAt: "Baru saja" })
                  }
                >
                  Simulasikan Scan &amp; Hubungkan
                </Button>
              ) : null}
              {waGateway.status !== "terputus" ? (
                <Button
                  variant="secondary"
                  disabled={!canManage}
                  onClick={() => updateWaGateway({ status: "terputus" })}
                >
                  Putuskan sesi
                </Button>
              ) : null}
            </div>

            <p className="text-[11px] leading-relaxed text-[var(--fk-text-secondary)]">
              Catatan: integrasi di browser ini masih simulasi UI lokal (belum terhubung ke server Docker nyata).
              API tidak resmi berbasis Baileys berisiko pembatasan nomor jika dipakai untuk spam; selalu gunakan
              persetujuan manusia dan kontak yang telah memberi izin.
            </p>
          </div>

          <div className="flex flex-col items-center justify-center rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-4 text-center">
            {waGateway.status === "menunggu_qr" ? (
              <>
                <QrCodeSvg
                  value={`${waGateway.engine}:${waGateway.baseUrl}:${waGateway.sessionName}`}
                  label="Kode QR pairing sesi WhatsApp simulasi"
                  sizePx={136}
                />
                <p className="mt-2 text-[11px] text-[var(--fk-text-secondary)]">
                  Scan di WhatsApp &gt; Perangkat Tautan
                </p>
              </>
            ) : waGateway.status === "terhubung" ? (
              <div className="space-y-1.5">
                <Badge tone="growth">Sesi aktif</Badge>
                <p className="font-numeric text-xs font-semibold text-[var(--fk-text-primary)]">
                  {waGateway.nomorTerhubung}
                </p>
                <p className="text-[11px] text-[var(--fk-text-secondary)]">
                  Kirim lewat {engineMeta.endpointKirim}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--fk-text-secondary)]">
                Klik &ldquo;Buat QR Pairing&rdquo; untuk menampilkan kode tautan sesi.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden p-0 sm:p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
              Live Inbox WhatsApp
            </h2>
            <p className="text-xs text-[var(--fk-text-secondary)]">
              Ubah percakapan prospek langsung menjadi kartu deal di papan Kanban.
            </p>
          </div>
          <Button
            variant="secondary"
            className="min-h-[32px] gap-1 px-2.5 text-xs sm:min-h-[30px]"
            onClick={() => setShowSimForm((prev) => !prev)}
          >
            <IconPlus className="h-3.5 w-3.5" />
            Simulasi Chat Masuk
          </Button>
        </div>

        {showSimForm ? (
          <form
            onSubmit={handleSimulateIncoming}
            className="flex flex-col gap-2 border-b border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-4 py-3 sm:flex-row"
          >
            <input
              type="text"
              aria-label="Nama pengirim simulasi"
              value={simName}
              onChange={(e) => setSimName(e.target.value)}
              placeholder="Nama pengirim (cth: Citra)"
              className="min-h-[36px] rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs sm:w-44"
            />
            <input
              type="text"
              aria-label="Isi pesan simulasi"
              value={simText}
              onChange={(e) => setSimText(e.target.value)}
              placeholder="Isi pesan webhook masuk..."
              className="min-h-[36px] min-w-0 flex-1 rounded-[7px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-xs"
            />
            <Button type="submit" variant="primary" className="min-h-[36px] px-3 text-xs sm:min-h-[34px]">
              Terima Webhook
            </Button>
          </form>
        ) : null}

        {errorText ? (
          <p
            role="alert"
            className="mx-4 mt-3 rounded-[7px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-3 py-2 text-xs text-[var(--fk-red-700)]"
          >
            {errorText}
          </p>
        ) : null}

        <div className="grid min-w-0 divide-y divide-[var(--fk-border-default)] lg:grid-cols-[250px_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
          <div className="min-w-0 divide-y divide-[var(--fk-border-default)]">
            {waThreads.map((thread) => {
              const selected = activeThread?.id === thread.id;
              const lastMsg = thread.pesan[thread.pesan.length - 1];
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedThreadId(thread.id)}
                  className={`fk-interactive block w-full min-w-0 overflow-hidden px-4 py-3 text-left ${
                    selected
                      ? "bg-[var(--fk-bg-highlight)]"
                      : "hover:bg-[var(--fk-bg-secondary)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-[var(--fk-text-primary)]">
                      {thread.nama}
                    </span>
                    {thread.belumDibaca > 0 ? (
                      <span className="font-numeric inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--fk-blue-600)] px-1 text-[10px] font-bold text-white">
                        {thread.belumDibaca}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--fk-text-secondary)]">
                    {thread.label} · {thread.nomorMask}
                  </p>
                  {lastMsg ? (
                    <p className="mt-1 truncate text-xs text-[var(--fk-text-secondary)]">
                      {lastMsg.teks}
                    </p>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="flex min-w-0 flex-col">
            {activeThread ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--fk-border-default)] px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--fk-text-primary)]">
                      {activeThread.nama}
                    </p>
                    <p className="text-[11px] text-[var(--fk-text-secondary)]">
                      {activeThread.nomorMask} · {activeThread.label}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      variant="ai"
                      className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                      onClick={() =>
                        runCopilotPrompt(
                          "/penjualan",
                          `Susun balasan WhatsApp singkat untuk ${activeThread.nama} sesuai batas diskon`,
                        )
                      }
                    >
                      Susun Draf AI
                    </Button>
                    {activeThread.dealId ? (
                      <Button
                        variant="secondary"
                        className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                        onClick={onOpenKanban}
                      >
                        Lihat di Kanban
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        disabled={!canManage}
                        className="min-h-[30px] px-2.5 text-xs sm:min-h-[28px]"
                        onClick={() => {
                          const res = createDealFromWaThread(activeThread.id);
                          setErrorText(res.ok ? null : (res.error ?? "Gagal membuat deal."));
                        }}
                      >
                        + Buat Deal di Kanban
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex-1 space-y-2.5 p-4">
                  {activeThread.pesan.map((msg) => {
                    const out = msg.arah === "keluar";
                    return (
                      <div
                        key={msg.id}
                        className={`max-w-[85%] rounded-[10px] border px-3 py-2 text-[13px] ${
                          out
                            ? "ml-auto border-[var(--fk-blue-200)] bg-[var(--fk-blue-50)]"
                            : "border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)]"
                        }`}
                      >
                        <p className="leading-relaxed text-[var(--fk-text-primary)]">{msg.teks}</p>
                        <p className="font-numeric mt-1 text-[10px] text-[var(--fk-text-secondary)]">
                          {msg.waktu}
                          {msg.statusKirim === "terkirim_manual" ? " · terkirim manual" : ""}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[var(--fk-border-default)] px-4 py-3">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {quickReplies.slice(0, 2).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setReplyDraft(tpl.isi)}
                        className="fk-interactive rounded-[6px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-2 py-1 text-[11px] font-medium text-[var(--fk-text-secondary)] hover:text-[var(--fk-text-primary)]"
                      >
                        + {tpl.judul}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleSend} className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      aria-label="Balas pesan WhatsApp manual"
                      value={replyDraft}
                      disabled={!canManage}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Tulis balasan manual..."
                      className="min-h-[38px] min-w-0 flex-1 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px]"
                    />
                    <Button type="submit" variant="primary" disabled={!canManage}>
                      Kirim manual
                    </Button>
                  </form>
                </div>
              </>
            ) : (
              <p className="p-6 text-xs text-[var(--fk-text-secondary)]">
                Belum ada percakapan WhatsApp.
              </p>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
