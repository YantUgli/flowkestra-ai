"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { Badge, Button, Card, DataStateView, PageHeader } from "@/komponen/ui";

const TARGET_ROLES: { value: Role | "semua"; label: string }[] = [
  { value: "semua", label: "Semua peran" },
  { value: "owner", label: "Owner" },
  { value: "kreatif", label: "Tim Kreatif" },
  { value: "marketing", label: "Tim Marketing" },
  { value: "sales", label: "Tim Sales" },
  { value: "finance", label: "Tim Finance" },
];

export function SubAgentView() {
  const {
    subAgents,
    activeAgentId,
    setActiveAgentId,
    createSubAgent,
    deleteSubAgent,
    viewMode,
    setViewMode,
  } = useAppState();
  const [nama, setNama] = useState("");
  const [peranSasaran, setPeranSasaran] = useState<Role | "semua">("kreatif");
  const [ringkasan, setRingkasan] = useState("");
  const [aturan, setAturan] = useState("");
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Sub-Agent kustom"
          description="Buat asisten khusus dengan aturan kerja sendiri untuk dipakai di panel chat AI."
        />
        <DataStateView
          mode={viewMode}
          title="daftar sub-agent"
          loadingLabel="daftar sub-agent"
          emptyTitle="Belum ada sub-agent tambahan"
          emptyDescription="Tambahkan sub-agent baru seperti Agent Designer lengkap dengan aturan kerjanya."
          emptyActionLabel="Kembali ke data contoh"
          onEmptyAction={() => setViewMode("normal")}
          errorCode={MOCK_ERROR_SAMPLE.error.kode}
          errorMessage={MOCK_ERROR_SAMPLE.error.pesan}
          onRetry={() => setViewMode("normal")}
        />
      </>
    );
  }

  function handleCreate(event: FormEvent) {
    event.preventDefault();
    const res = createSubAgent({
      nama,
      peranSasaran,
      ringkasan,
      aturan,
      langsungPakai: true,
    });
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Sub-agent gagal dibuat." });
      return;
    }
    setNama("");
    setRingkasan("");
    setAturan("");
    setFeedback({
      tone: "ok",
      text: "Sub-agent baru ditambahkan dan langsung aktif di dropdown panel Asisten AI.",
    });
  }

  function handleDelete(id: string) {
    const res = deleteSubAgent(id);
    if (!res.ok) {
      setFeedback({ tone: "err", text: res.error ?? "Sub-agent gagal dihapus." });
      return;
    }
    setFeedback({ tone: "ok", text: "Sub-agent dihapus (simulasi lokal)." });
  }

  return (
    <>
      <PageHeader
        title="Sub-Agent kustom"
        description="Buat agent spesialis dengan aturan sendiri (misalnya Agent Designer), lalu pilih di dropdown panel Asisten AI kanan."
      />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone="neutral">Usulan PRD</Badge>
        <Badge tone="ai">{subAgents.length} agent tersedia</Badge>
      </div>

      {feedback ? (
        <div
          role={feedback.tone === "err" ? "alert" : "status"}
          className={`mb-5 rounded-[12px] border px-4 py-3 text-sm ${
            feedback.tone === "err"
              ? "border-[#FECACA] bg-[var(--fk-red-50)] text-[var(--fk-red-700)]"
              : "border-[#BBF7D0] bg-[var(--fk-green-50)] text-[var(--fk-green-700)]"
          }`}
        >
          {feedback.text}
        </div>
      ) : null}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)]">
        <div className="space-y-4">
          {subAgents.map((agent) => {
            const isActive = agent.id === activeAgentId;
            return (
              <Card key={agent.id}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--fk-text-primary)]">
                        {agent.nama}
                      </h2>
                      {isActive ? <Badge tone="ai">Aktif di Chat AI</Badge> : null}
                      <Badge tone="neutral">
                        {agent.peranSasaran === "semua"
                          ? "Semua peran"
                          : ROLE_META[agent.peranSasaran].label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
                      {agent.ringkasan}
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-[10px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] p-3 text-xs leading-relaxed text-[var(--fk-text-primary)]">
                  <p className="font-semibold text-[var(--fk-text-secondary)]">Aturan kerja</p>
                  <p className="mt-1">{agent.aturan}</p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant={isActive ? "secondary" : "ai"}
                    onClick={() => setActiveAgentId(agent.id)}
                  >
                    {isActive ? "Sedang aktif" : "Pakai di Chat AI"}
                  </Button>
                  {!agent.bawaan ? (
                    <Button variant="secondary" onClick={() => handleDelete(agent.id)}>
                      Hapus
                    </Button>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>

        <Card>
          <h2 className="text-lg font-bold text-[var(--fk-text-primary)]">
            Buat sub-agent baru
          </h2>
          <p className="mt-1 text-sm text-[var(--fk-text-secondary)]">
            Aturan yang Anda tulis akan dibaca panel Asisten AI kanan saat agent ini
            dipilih.
          </p>

          <form onSubmit={handleCreate} className="mt-4 space-y-4">
            <div>
              <label htmlFor="sa-name" className="block text-sm font-semibold">
                Nama sub-agent
              </label>
              <input
                id="sa-name"
                type="text"
                value={nama}
                onChange={(event) => setNama(event.target.value)}
                placeholder="Contoh: Agent Visual Skincare"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sa-role" className="block text-sm font-semibold">
                Peran sasaran
              </label>
              <select
                id="sa-role"
                value={peranSasaran}
                onChange={(event) => setPeranSasaran(event.target.value as Role | "semua")}
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm"
              >
                {TARGET_ROLES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sa-summary" className="block text-sm font-semibold">
                Ringkasan tugas (opsional)
              </label>
              <input
                id="sa-summary"
                type="text"
                value={ringkasan}
                onChange={(event) => setRingkasan(event.target.value)}
                placeholder="Contoh: Menyusun arahan layout dan warna carousel"
                className="mt-1.5 min-h-[44px] w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label htmlFor="sa-rules" className="block text-sm font-semibold">
                Aturan kerja (rules)
              </label>
              <textarea
                id="sa-rules"
                rows={4}
                value={aturan}
                onChange={(event) => setAturan(event.target.value)}
                placeholder="Contoh: Selalu pakai kontras teks minimal 4.5:1, satu pesan utama per slide, dan jangan ubah harga promo."
                className="mt-1.5 w-full rounded-[12px] border border-[var(--fk-border-default)] bg-white p-3 text-sm leading-relaxed"
              />
            </div>

            <Button type="submit" variant="primary" className="w-full">
              Simpan &amp; aktifkan sub-agent
            </Button>
          </form>
        </Card>
      </div>
    </>
  );
}
