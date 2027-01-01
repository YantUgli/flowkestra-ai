"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  api,
  ApiError,
  type CompanyMemoryList,
  type PersonalMemory,
} from "@/lib/api";

const STATUS_BADGE: Record<string, string> = {
  active: "fk-badge-active",
  proposed: "fk-badge-warning",
  superseded: "fk-badge",
  retracted: "fk-badge-danger",
  expired: "fk-badge-danger",
};

export function MemoryTab({
  workspaceId,
  canEdit,
  isAdmin,
}: {
  workspaceId: string;
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const [company, setCompany] = useState<CompanyMemoryList>({
    items: [],
    counts: { active: 0, proposed: 0, due_recheck: 0, superseded: 0, retracted: 0 },
  });
  const [personal, setPersonal] = useState<PersonalMemory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [text, setText] = useState("");
  const [kind, setKind] = useState("client_fact");
  const [confidence, setConfidence] = useState("1.0");
  const [scope, setScope] = useState<"org" | "team" | "restricted">("org");
  const [rationale, setRationale] = useState("");
  const [saving, setSaving] = useState(false);

  const [personalText, setPersonalText] = useState("");
  const [personalSaving, setPersonalSaving] = useState(false);
  const [personalError, setPersonalError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [comp, pers] = await Promise.all([
        api.knowledge.listCompanyMemories(workspaceId),
        api.knowledge.listPersonalMemories(workspaceId),
      ]);
      setCompany(comp);
      setPersonal(pers);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat data memori.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.knowledge.listCompanyMemories(workspaceId),
      api.knowledge.listPersonalMemories(workspaceId),
    ])
      .then(([comp, pers]) => {
        if (!active) return;
        setCompany(comp);
        setPersonal(pers);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat data memori.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleAddCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!text.trim()) {
      setError("Isi memori perusahaan wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const created = await api.knowledge.addCompanyMemory(workspaceId, {
        text: text.trim(),
        kind,
        confidence: Number(confidence),
        access_scope: scope,
        rationale: rationale.trim() || undefined,
      });
      setText("");
      setRationale("");
      const replaced = created.superseded_ids?.length || 0;
      setNotice(
        `Memori disimpan dengan status "${created.effective_status}"${
          replaced > 0 ? ` dan menggantikan ${replaced} memori lama.` : "."
        }`,
      );
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(`[${err.code}] ${err.message}`);
      } else {
        setError("Gagal menyimpan memori perusahaan.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRecheck = async (id: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.knowledge.recheckMemory(id);
      setNotice("Memori ditandai aktif dan jadwal tinjau ulang diperbarui.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal meninjau memori.");
    }
  };

  const handleRetract = async (id: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.knowledge.retractMemory(id, "Ditarik dari Company Hub");
      setNotice("Memori ditarik (retracted).");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menarik memori.");
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.knowledge.deleteMemory(id);
      setNotice("Memori dihapus permanen.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus memori.");
    }
  };

  const handleAddPersonal = async (e: React.FormEvent) => {
    e.preventDefault();
    setPersonalError(null);
    if (!personalText.trim()) {
      setPersonalError("Isi catatan preferensi pribadi wajib diisi.");
      return;
    }
    setPersonalSaving(true);
    try {
      const created = await api.knowledge.addPersonalMemory(workspaceId, {
        text: personalText.trim(),
        kind: "preference",
      });
      setPersonal((prev) => [created, ...prev]);
      setPersonalText("");
    } catch (err) {
      setPersonalError(err instanceof ApiError ? err.message : "Gagal menambah memori pribadi.");
    } finally {
      setPersonalSaving(false);
    }
  };

  const handleRemovePersonal = async (id: string) => {
    try {
      await api.knowledge.removePersonalMemory(id);
      setPersonal((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setPersonalError(err instanceof ApiError ? err.message : "Gagal menghapus memori pribadi.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "Active", value: company.counts.active },
          { label: "Proposed", value: company.counts.proposed },
          { label: "Due recheck", value: company.counts.due_recheck },
          { label: "Superseded", value: company.counts.superseded },
          { label: "Retracted", value: company.counts.retracted },
        ].map((c) => (
          <div key={c.label} className="fk-panel-subtle p-3">
            <p className="text-xs font-medium text-[var(--text-subtle)]">{c.label}</p>
            <p className="font-[family-name:var(--font-display)] text-xl font-bold tabular-nums">
              {c.value}
            </p>
          </div>
        ))}
      </div>

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Tambah Memori Perusahaan</h2>
          <p className="text-sm text-[var(--text-muted)]">
            API key atau nomor kartu pembayaran diblokir otomatis. Confidence di bawah 0.85 masuk
            status proposed.
          </p>
        </div>
        {error && (
          <p role="alert" className="fk-alert fk-alert-error">
            {error}
          </p>
        )}
        {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

        <form onSubmit={handleAddCompany} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="mem-text" className="block text-sm font-medium">
              Fakta, keputusan, atau preferensi
            </label>
            <textarea
              id="mem-text"
              className="fk-textarea"
              placeholder="Contoh: Diskon maksimum per kampanye adalah 15 persen dari harga normal."
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label htmlFor="mem-kind" className="block text-xs font-semibold text-[var(--text-subtle)]">
                Jenis memori
              </label>
              <select
                id="mem-kind"
                className="fk-select text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                disabled={!canEdit}
              >
                <option value="client_fact">client_fact</option>
                <option value="decision">decision</option>
                <option value="preference">preference</option>
                <option value="policy">policy</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="mem-confidence" className="block text-xs font-semibold text-[var(--text-subtle)]">
                Confidence (0.0 sampai 1.0)
              </label>
              <input
                id="mem-confidence"
                type="number"
                step="0.05"
                min="0"
                max="1"
                className="fk-input text-sm font-mono"
                value={confidence}
                onChange={(e) => setConfidence(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="mem-scope" className="block text-xs font-semibold text-[var(--text-subtle)]">
                Cakupan akses
              </label>
              <select
                id="mem-scope"
                className="fk-select text-sm"
                value={scope}
                onChange={(e) => setScope(e.target.value as "org" | "team" | "restricted")}
                disabled={!canEdit}
              >
                <option value="org">org</option>
                <option value="team">team</option>
                <option value="restricted">restricted</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="mem-rationale" className="block text-xs font-semibold text-[var(--text-subtle)]">
              Alasan (opsional)
            </label>
            <input
              id="mem-rationale"
              className="fk-input text-sm"
              placeholder="Contoh: Disepakati pada rapat evaluasi kuartal."
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              disabled={!canEdit}
            />
          </div>

          <button type="submit" disabled={!canEdit || saving} className="fk-btn fk-btn-primary">
            {saving ? "Menyimpan..." : "Simpan Memori Perusahaan"}
          </button>
        </form>
      </section>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">
          Daftar Memori Perusahaan ({company.items.length})
        </h2>
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat memori...</p>}
        {!loading && company.items.length === 0 && (
          <p className="py-3 text-sm text-[var(--text-muted)]">
            Belum ada memori perusahaan tersimpan.
          </p>
        )}
        {!loading && company.items.length > 0 && (
          <ul className="divide-y divide-[var(--border)]">
            {company.items.map((m) => (
              <li key={m.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`fk-badge ${STATUS_BADGE[m.effective_status] || ""}`}>
                      {m.effective_status}
                    </span>
                    <span className="fk-badge">{m.kind}</span>
                    <span className="fk-badge font-mono">{m.access_scope}</span>
                    {m.confidence !== null && (
                      <span className="text-xs font-mono text-[var(--text-subtle)]">
                        conf {m.confidence}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--text)]">{m.text}</p>
                  {m.rationale && (
                    <p className="text-xs text-[var(--text-subtle)]">Alasan: {m.rationale}</p>
                  )}
                  {m.retracted_reason && (
                    <p className="text-xs text-[var(--danger)]">
                      Alasan tarik: {m.retracted_reason}
                    </p>
                  )}
                </div>

                {(canEdit || isAdmin) && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {canEdit && m.effective_status !== "active" && (
                      <button
                        type="button"
                        onClick={() => void handleRecheck(m.id)}
                        className="fk-btn fk-btn-secondary fk-btn-sm"
                      >
                        Recheck
                      </button>
                    )}
                    {isAdmin && m.effective_status !== "retracted" && (
                      <button
                        type="button"
                        onClick={() => void handleRetract(m.id)}
                        className="fk-btn fk-btn-secondary fk-btn-sm"
                      >
                        Retract
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(m.id)}
                        className="fk-btn fk-btn-danger fk-btn-sm"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Memori Pribadi ({personal.length})</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Hanya terlihat oleh akun Anda di workspace ini.
          </p>
        </div>
        {personalError && (
          <p role="alert" className="fk-alert fk-alert-error">
            {personalError}
          </p>
        )}
        <form onSubmit={handleAddPersonal} className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="personal-mem" className="sr-only">
            Catatan preferensi pribadi
          </label>
          <input
            id="personal-mem"
            className="fk-input flex-1"
            placeholder="Contoh: Selalu ringkas laporan dengan poin singkat"
            value={personalText}
            onChange={(e) => setPersonalText(e.target.value)}
          />
          <button type="submit" disabled={personalSaving} className="fk-btn fk-btn-secondary">
            {personalSaving ? "Menambah..." : "Tambah"}
          </button>
        </form>
        {personal.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada memori pribadi.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {personal.map((pm) => (
              <li key={pm.id} className="flex items-center justify-between gap-3 py-2.5">
                <p className="text-sm text-[var(--text)]">{pm.text}</p>
                <button
                  type="button"
                  onClick={() => void handleRemovePersonal(pm.id)}
                  className="fk-btn fk-btn-danger fk-btn-sm shrink-0"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
