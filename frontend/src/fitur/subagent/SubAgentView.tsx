"use client";

import { useState, type FormEvent } from "react";
import { MOCK_ERROR_SAMPLE, ROLE_META } from "@/api/mock";
import type { Role, SubAgentItem } from "@/api/types";
import { useAppState } from "@/komponen/AppContext";
import { IconPencil } from "@/komponen/icons";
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
    updateSubAgent,
    deleteSubAgent,
    runCopilotPrompt,
    viewMode,
    setViewMode,
  } = useAppState();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [peranSasaran, setPeranSasaran] = useState<Role | "semua">("kreatif");
  const [ringkasan, setRingkasan] = useState("");
  const [aturan, setAturan] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);

  if (viewMode !== "normal") {
    return (
      <>
        <PageHeader
          title="Sub-Agent Kustom"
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

  function resetForm() {
    setEditingId(null);
    setNama("");
    setRingkasan("");
    setAturan("");
    setErrorText(null);
  }

  function handleStartEdit(agent: SubAgentItem) {
    setEditingId(agent.id);
    setNama(agent.nama);
    setPeranSasaran(agent.peranSasaran);
    setRingkasan(agent.ringkasan);
    setAturan(agent.aturan);
    setErrorText(null);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (editingId) {
      const res = updateSubAgent(editingId, {
        nama,
        peranSasaran,
        ringkasan,
        aturan,
      });
      if (!res.ok) {
        setErrorText(res.error ?? "Sub-agent gagal diperbarui.");
        return;
      }
      resetForm();
      return;
    }

    const res = createSubAgent({
      nama,
      peranSasaran,
      ringkasan,
      aturan,
      langsungPakai: true,
    });
    if (!res.ok) {
      setErrorText(res.error ?? "Sub-agent gagal dibuat.");
      return;
    }
    resetForm();
  }

  function handleFillTemplateWithAi() {
    const templates: Record<
      Role | "semua",
      { nama: string; ringkasan: string; aturan: string }
    > = {
      semua: {
        nama: "Agent Strategi Umum",
        ringkasan: "Membantu koordinasi target TOFU, MOFU, dan BOFU lintas tim.",
        aturan:
          "Selalu rujuk memori terkonfirmasi dan batas diskon 15%, tanpa mengambil keputusan otomatis.",
      },
      owner: {
        nama: "Agent Peninjau Owner",
        ringkasan: "Merangkum risiko anggaran, promo, dan kelayakan brief.",
        aturan:
          "Laporkan angka target vs batas diskon perusahaan secara ringkas; keputusan akhir tetap di tangan Owner.",
      },
      kreatif: {
        nama: "Agent Konsep Kreatif",
        ringkasan: "Menyusun konsep brief, hook konten, dan arahan visual brand.",
        aturan:
          "Jaga kontras teks >= 4.5:1, tonjolkan 1 pesan utama per konten, dan pakai kode promo GLOW10.",
      },
      marketing: {
        nama: "Agent Pemeriksa Caption",
        ringkasan: "Memeriksa kesesuaian caption dengan aturan promo P-01.",
        aturan:
          "Pastikan diskon caption sama dengan brief aktif (10%) dan hindari klaim di luar profil produk.",
      },
      sales: {
        nama: "Agent Follow-Up WhatsApp",
        ringkasan: "Menyusun draf pesan personal untuk pelanggan waktunya beli lagi.",
        aturan:
          "Hanya hubungi pelanggan berizin aktif, patuhi batas diskon Sales, dan jangan kirim otomatis.",
      },
      finance: {
        nama: "Agent Audit Margin",
        ringkasan: "Meninjau kesesuaian anggaran campaign dengan omzet dan diskon.",
        aturan:
          "Jangan mengarang biaya produksi yang belum diisi; tampilkan hanya angka riil brief dan evaluasi.",
      },
    };
    const preset = templates[peranSasaran];
    setNama(preset.nama);
    setRingkasan(preset.ringkasan);
    setAturan(preset.aturan);
    setErrorText(null);
  }

  function handleDelete(id: string) {
    const res = deleteSubAgent(id);
    if (res.ok && editingId === id) {
      resetForm();
    }
    setErrorText(res.ok ? null : (res.error ?? "Sub-agent gagal dihapus."));
  }

  return (
    <>
      <PageHeader
        title="Sub-Agent Kustom"
        description="Buat, sunting, dan uji asisten spesialis dengan aturan sendiri langsung di panel Asisten AI."
      />

      {errorText ? (
        <div
          role="alert"
          className="mb-5 rounded-[8px] border border-[var(--fk-red-200)] bg-[var(--fk-red-50)] px-4 py-2.5 text-[13px] text-[var(--fk-red-700)]"
        >
          {errorText}
        </div>
      ) : null}

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)]">
        <Card className="p-0 sm:p-0">
          <div className="divide-y divide-[var(--fk-border-default)]">
            {subAgents.map((agent) => {
              const isActive = agent.id === activeAgentId;
              const isEditing = agent.id === editingId;
              return (
                <div
                  key={agent.id}
                  className={`p-5 ${isEditing ? "bg-[var(--fk-bg-highlight)]" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-sm font-semibold text-[var(--fk-text-primary)]">
                          {agent.nama}
                        </h2>
                        {isActive ? <Badge tone="ai">Aktif</Badge> : null}
                        {isEditing ? <Badge tone="plan">Sedang disunting</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                        {agent.ringkasan} ·{" "}
                        {agent.peranSasaran === "semua"
                          ? "Semua peran"
                          : ROLE_META[agent.peranSasaran].label}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-secondary)] px-3 py-2 text-xs leading-relaxed text-[var(--fk-text-primary)]">
                    <span className="font-semibold text-[var(--fk-text-secondary)]">
                      Aturan:{" "}
                    </span>
                    {agent.aturan}
                  </p>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button
                      variant={isActive ? "secondary" : "primary"}
                      className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                      onClick={() => setActiveAgentId(agent.id)}
                    >
                      {isActive ? "Sedang aktif" : "Pakai di Chat AI"}
                    </Button>
                    <Button
                      variant="ai"
                      className="min-h-[34px] px-3 text-xs sm:min-h-[32px]"
                      onClick={() => {
                        setActiveAgentId(agent.id);
                        runCopilotPrompt(
                          "/subagent",
                          `Uji aturan ${agent.nama}: ringkas bagaimana Anda membantu peran ${
                            agent.peranSasaran === "semua"
                              ? "semua tim"
                              : ROLE_META[agent.peranSasaran].label
                          }.`,
                        );
                      }}
                    >
                      Uji di Chat AI
                    </Button>
                    <Button
                      variant="secondary"
                      className="min-h-[34px] gap-1 px-3 text-xs sm:min-h-[32px]"
                      onClick={() => handleStartEdit(agent)}
                    >
                      <IconPencil className="h-3.5 w-3.5" />
                      Sunting
                    </Button>
                    {!agent.bawaan ? (
                      <Button
                        variant="ghost"
                        className="min-h-[34px] px-3 text-xs text-[var(--fk-red-700)] hover:bg-[var(--fk-red-50)] sm:min-h-[32px]"
                        onClick={() => handleDelete(agent.id)}
                      >
                        Hapus
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card flat>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--fk-text-primary)]">
                {editingId ? "Sunting sub-agent" : "Buat sub-agent baru"}
              </h2>
              <p className="mt-1 text-xs text-[var(--fk-text-secondary)]">
                Aturan kerja di bawah dibaca oleh panel Asisten AI kanan saat agent ini aktif.
              </p>
            </div>
            {!editingId ? (
              <Button
                variant="secondary"
                className="min-h-[32px] shrink-0 px-3 text-xs sm:min-h-[30px]"
                onClick={handleFillTemplateWithAi}
              >
                Isi templat AI
              </Button>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="sa-name" className="block text-[13px] font-semibold">
                Nama sub-agent
              </label>
              <input
                id="sa-name"
                type="text"
                value={nama}
                onChange={(event) => setNama(event.target.value)}
                placeholder="Contoh: Agent Visual Skincare"
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
              />
            </div>

            <div>
              <label htmlFor="sa-role" className="block text-[13px] font-semibold">
                Peran sasaran
              </label>
              <select
                id="sa-role"
                value={peranSasaran}
                onChange={(event) => setPeranSasaran(event.target.value as Role | "semua")}
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
              >
                {TARGET_ROLES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sa-summary" className="block text-[13px] font-semibold">
                Ringkasan tugas (opsional)
              </label>
              <input
                id="sa-summary"
                type="text"
                value={ringkasan}
                onChange={(event) => setRingkasan(event.target.value)}
                placeholder="Contoh: Menyusun arahan layout dan warna carousel"
                className="mt-1 min-h-[40px] w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] px-3 text-[13px] text-[var(--fk-text-primary)]"
              />
            </div>

            <div>
              <label htmlFor="sa-rules" className="block text-[13px] font-semibold">
                Aturan kerja (rules)
              </label>
              <textarea
                id="sa-rules"
                rows={4}
                value={aturan}
                onChange={(event) => setAturan(event.target.value)}
                placeholder="Contoh: Selalu pakai kontras teks minimal 4.5:1, satu pesan utama per slide, dan jangan ubah harga promo."
                className="mt-1 w-full rounded-[8px] border border-[var(--fk-border-default)] bg-[var(--fk-bg-card)] p-3 text-[13px] leading-relaxed text-[var(--fk-text-primary)]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="primary" className="flex-1">
                {editingId ? "Simpan perubahan" : "Simpan & aktifkan sub-agent"}
              </Button>
              {editingId ? (
                <Button type="button" variant="secondary" onClick={resetForm}>
                  Batal edit
                </Button>
              ) : null}
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
