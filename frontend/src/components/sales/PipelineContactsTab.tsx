"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type CrmContact360,
  type CrmContactRow,
  type CrmPipelineRow,
  type CrmSettingsRow,
  type CrmStageSuggestionRow,
} from "@/lib/api";

function formatIdr(val: number | null | undefined, currency = "IDR") {
  if (!val) return "-";
  if (currency === "IDR") return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
  return `${currency} ${Math.round(val).toLocaleString("en-US")}`;
}

export function PipelineContactsTab({
  workspaceId,
  canEdit,
  isAdmin,
}: {
  workspaceId: string;
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const [pipelines, setPipelines] = useState<CrmPipelineRow[]>([]);
  const [contacts, setContacts] = useState<CrmContactRow[]>([]);
  const [suggestions, setSuggestions] = useState<CrmStageSuggestionRow[]>([]);
  const [settings, setSettings] = useState<CrmSettingsRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [dealValue, setDealValue] = useState("");
  const [stageId, setStageId] = useState("new_lead");
  const [tagsText, setTagsText] = useState("");
  const [busy, setBusy] = useState(false);

  const [selected360, setSelected360] = useState<CrmContact360 | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [escKeywords, setEscKeywords] = useState("");

  const reload = async () => {
    const [p, c, s, cfg] = await Promise.all([
      api.crm.listPipelines(workspaceId),
      api.crm.listContacts(workspaceId),
      api.crm.listStageSuggestions(workspaceId, "pending"),
      api.crm.getSettings(workspaceId),
    ]);
    setPipelines(p);
    setContacts(c);
    setSuggestions(s);
    setSettings(cfg);
    setEscKeywords((cfg.escalation_keywords || []).join(", "));
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.crm.listPipelines(workspaceId),
      api.crm.listContacts(workspaceId),
      api.crm.listStageSuggestions(workspaceId, "pending"),
      api.crm.getSettings(workspaceId),
    ])
      .then(([p, c, s, cfg]) => {
        if (!active) return;
        setPipelines(p);
        setContacts(c);
        setSuggestions(s);
        setSettings(cfg);
        setEscKeywords((cfg.escalation_keywords || []).join(", "));
        if (p[0]?.stages[0]?.id) setStageId(p[0].stages[0].id);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat data pipeline.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const activePipeline = pipelines.find((p) => p.is_default) || pipelines[0];
  const stages = activePipeline?.stages || [];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.crm.createContact(workspaceId, {
        name: name.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        company: company.trim() || undefined,
        pipeline_id: activePipeline?.id,
        stage_id: stageId,
        deal_value: dealValue ? Number(dealValue) : undefined,
        tags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
      });
      setName("");
      setPhone("");
      setEmail("");
      setCompany("");
      setDealValue("");
      setTagsText("");
      await reload();
      setNotice("Kontak berhasil ditambahkan ke pipeline.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah kontak.");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveStage = async (contactId: string, nextStageId: string) => {
    setError(null);
    try {
      await api.crm.updateContact(contactId, { stage_id: nextStageId });
      await reload();
      if (selected360?.contact.id === contactId) {
        setSelected360(await api.crm.getContact360(contactId));
      }
      setNotice("Tahap kontak diperbarui.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memindahkan tahap.");
    }
  };

  const open360 = async (contactId: string) => {
    setError(null);
    try {
      setSelected360(await api.crm.getContact360(contactId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat Contact 360.");
    }
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected360 || !taskTitle.trim()) return;
    try {
      await api.crm.createTask(workspaceId, {
        contact_id: selected360.contact.id,
        title: taskTitle.trim(),
      });
      setTaskTitle("");
      setSelected360(await api.crm.getContact360(selected360.contact.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah tugas.");
    }
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    if (!selected360) return;
    try {
      await api.crm.toggleTask(taskId, !completed);
      setSelected360(await api.crm.getContact360(selected360.contact.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui tugas.");
    }
  };

  const handleResolveSuggestion = async (id: string, action: "approve" | "dismiss") => {
    try {
      await api.crm.resolveStageSuggestion(id, action);
      await reload();
      setNotice(action === "approve" ? "Saran pindah tahap disetujui." : "Saran diabaikan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memproses saran tahap.");
    }
  };

  const handleSaveKeywords = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const updated = await api.crm.updateSettings(workspaceId, {
        escalation_keywords: escKeywords
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setSettings(updated);
      setNotice("Kata kunci eskalasi CRM disimpan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan pengaturan CRM.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat pipeline kontak...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      {suggestions.length > 0 && (
        <section className="fk-panel space-y-3 p-5">
          <h2 className="text-base font-semibold">Saran Perpindahan Tahap ({suggestions.length})</h2>
          <div className="space-y-2">
            {suggestions.map((sg) => (
              <div key={sg.id} className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-[var(--border)] p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium">
                    {sg.from_stage_id} -&gt; {sg.to_stage_id}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{sg.reason}</p>
                </div>
                {canEdit && (
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void handleResolveSuggestion(sg.id, "approve")} className="fk-btn fk-btn-primary fk-btn-sm">
                      Setujui
                    </button>
                    <button type="button" onClick={() => void handleResolveSuggestion(sg.id, "dismiss")} className="fk-btn fk-btn-secondary fk-btn-sm">
                      Abaikan
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {canEdit && (
        <form onSubmit={handleCreate} className="fk-panel space-y-4 p-5">
          <h2 className="text-base font-semibold">Tambah Kontak & Deal</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="crm-c-name" className="text-xs font-medium">Nama kontak</label>
              <input id="crm-c-name" className="fk-input" placeholder="Contoh: Rina Sari" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <label htmlFor="crm-c-phone" className="text-xs font-medium">WhatsApp / Telepon</label>
              <input id="crm-c-phone" className="fk-input" placeholder="08123456789" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="crm-c-email" className="text-xs font-medium">Email</label>
              <input id="crm-c-email" type="email" className="fk-input" placeholder="rina@brand.co.id" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="crm-c-company" className="text-xs font-medium">Perusahaan (otomatis tertaut)</label>
              <input id="crm-c-company" className="fk-input" placeholder="PT Kopi Nusantara" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="crm-c-deal" className="text-xs font-medium">Nilai Deal (Rp)</label>
              <input id="crm-c-deal" type="number" min="0" className="fk-input" placeholder="5000000" value={dealValue} onChange={(e) => setDealValue(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="crm-c-stage" className="text-xs font-medium">Tahap Pipeline</label>
              <select id="crm-c-stage" className="fk-select" value={stageId} onChange={(e) => setStageId(e.target.value)}>
                {stages.map((st) => (
                  <option key={st.id} value={st.id}>{st.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <label htmlFor="crm-c-tags" className="text-xs font-medium">Tag (pisahkan dengan koma)</label>
              <input id="crm-c-tags" className="fk-input" placeholder="VIP, Follow Up" value={tagsText} onChange={(e) => setTagsText(e.target.value)} />
            </div>
            <button type="submit" disabled={busy} className="fk-btn fk-btn-primary">
              {busy ? "Menyimpan..." : "Simpan Kontak"}
            </button>
          </div>
        </form>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">
            {activePipeline?.name || "Sales Pipeline"} ({contacts.length} kontak)
          </h2>
          <div className="flex flex-wrap gap-2">
            {stages.map((st) => {
              const cnt = contacts.filter((c) => c.stage_id === st.id).length;
              return (
                <span key={st.id} className="fk-badge text-xs">
                  {st.name}: {cnt}
                </span>
              );
            })}
          </div>
        </div>

        {contacts.length === 0 ? (
          <div className="fk-panel p-6 text-center text-sm text-[var(--text-muted)]">
            Belum ada kontak CRM. Tambahkan kontak manual atau kirim Lead Form publik.
          </div>
        ) : (
          <div className="fk-panel overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[var(--border)] text-xs text-[var(--text-subtle)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Kontak</th>
                  <th className="px-4 py-3 font-medium">Perusahaan</th>
                  <th className="px-4 py-3 font-medium">Nilai Deal</th>
                  <th className="px-4 py-3 font-medium">Sumber</th>
                  <th className="px-4 py-3 font-medium">Tahap</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {contacts.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[var(--text)]">{c.name}</p>
                      <p className="text-xs text-[var(--text-subtle)]">{c.phone || c.email || "-"}</p>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)]">{c.company || "-"}</td>
                    <td className="px-4 py-3 tabular-nums font-medium">{formatIdr(c.deal_value, c.currency)}</td>
                    <td className="px-4 py-3"><span className="fk-badge text-xs">{c.source}</span></td>
                    <td className="px-4 py-3">
                      {canEdit ? (
                        <select
                          aria-label={`Ubah tahap untuk ${c.name}`}
                          className="fk-select py-1.5 text-xs"
                          value={c.stage_id}
                          onChange={(e) => void handleMoveStage(c.id, e.target.value)}
                        >
                          {stages.map((st) => (
                            <option key={st.id} value={st.id}>{st.name}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="fk-badge text-xs">{c.stage_id}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => void open360(c.id)} className="fk-btn fk-btn-secondary fk-btn-sm">
                        Detail 360
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selected360 && (
        <section className="fk-panel space-y-4 border-[var(--accent)] p-5" aria-label="Detail Contact 360">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div>
              <h3 className="text-lg font-semibold">Contact 360: {selected360.contact.name}</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Tahap: {selected360.contact.stage_id} | Sumber: {selected360.contact.source}
                {selected360.contact.won_at ? " | Tercatat Won" : ""}
              </p>
            </div>
            <button type="button" onClick={() => setSelected360(null)} className="fk-btn fk-btn-secondary fk-btn-sm">
              Tutup
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Tugas Follow-up ({selected360.tasks.length})</h4>
              {canEdit && (
                <form onSubmit={handleAddTask} className="flex gap-2">
                  <input className="fk-input text-sm" placeholder="Tambah tugas follow-up..." value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
                  <button type="submit" className="fk-btn fk-btn-primary fk-btn-sm shrink-0">Tambah</button>
                </form>
              )}
              <ul className="space-y-1.5">
                {selected360.tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={t.completed} onChange={() => void handleToggleTask(t.id, t.completed)} />
                    <span className={t.completed ? "line-through text-[var(--text-subtle)]" : ""}>{t.title}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2 text-sm">
              <h4 className="font-semibold">Ringkasan Relasi</h4>
              <p className="text-[var(--text-muted)]">Perusahaan: {selected360.company?.name || selected360.contact.company || "-"}</p>
              <p className="text-[var(--text-muted)]">Tiket Support: {selected360.tickets.length}</p>
              <p className="text-[var(--text-muted)]">Booking: {selected360.bookings.length}</p>
              {selected360.contact.notes && (
                <p className="whitespace-pre-wrap rounded-[var(--radius-control)] bg-[var(--surface-subtle)] p-2.5 text-xs">
                  {selected360.contact.notes}
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {isAdmin && settings && (
        <form onSubmit={handleSaveKeywords} className="fk-panel space-y-3 p-5">
          <h2 className="text-base font-semibold">Pengaturan Eskalasi CRM</h2>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="Kata kunci eskalasi"
              className="fk-input flex-1 text-sm"
              value={escKeywords}
              onChange={(e) => setEscKeywords(e.target.value)}
              placeholder="refund, komplain, marah, batal"
            />
            <button type="submit" className="fk-btn fk-btn-secondary">Simpan Kata Kunci</button>
          </div>
        </form>
      )}
    </div>
  );
}
