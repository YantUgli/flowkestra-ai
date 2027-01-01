"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type CompanyRule,
  type SopItem,
  type SopLookupResult,
} from "@/lib/api";

export function RulesSopsTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [rules, setRules] = useState<CompanyRule[]>([]);
  const [sops, setSops] = useState<SopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleText, setRuleText] = useState("");
  const [ruleBusy, setRuleBusy] = useState(false);

  const [sopTitle, setSopTitle] = useState("");
  const [sopDept, setSopDept] = useState("");
  const [sopStatus, setSopStatus] = useState<"draft" | "active">("active");
  const [sopVis, setSopVis] = useState<"internal" | "external">("internal");
  const [sopBody, setSopBody] = useState("");
  const [sopBusy, setSopBusy] = useState(false);

  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupAudience, setLookupAudience] = useState<"internal" | "external">("internal");
  const [lookupResults, setLookupResults] = useState<SopLookupResult[] | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([api.rules.list(workspaceId), api.sops.list(workspaceId)])
      .then(([r, s]) => {
        if (!active) return;
        setRules(r);
        setSops(s);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat aturan dan SOP.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!ruleTitle.trim() || !ruleText.trim()) return;
    setRuleBusy(true);
    try {
      const created = await api.rules.create(workspaceId, {
        title: ruleTitle.trim(),
        text: ruleText.trim(),
        enabled: true,
      });
      setRules((prev) => [created, ...prev]);
      setRuleTitle("");
      setRuleText("");
      setNotice(`Aturan "${created.title}" ditambahkan.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah aturan.");
    } finally {
      setRuleBusy(false);
    }
  };

  const handleToggleRule = async (rule: CompanyRule) => {
    try {
      const updated = await api.rules.toggle(rule.id, !rule.enabled);
      setRules((prev) => prev.map((r) => (r.id === rule.id ? updated : r)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengubah status aturan.");
    }
  };

  const handleDeleteRule = async (id: string) => {
    try {
      await api.rules.remove(id);
      setRules((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus aturan.");
    }
  };

  const handleCreateSop = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!sopTitle.trim()) return;
    setSopBusy(true);
    try {
      const created = await api.sops.create(workspaceId, {
        title: sopTitle.trim(),
        department: sopDept.trim() || undefined,
        status: sopStatus,
        visibility: sopVis,
        body: sopBody.trim(),
      });
      setSops((prev) => [created, ...prev]);
      setSopTitle("");
      setSopDept("");
      setSopBody("");
      setNotice(`SOP "${created.title}" disimpan (${created.status}).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat SOP.");
    } finally {
      setSopBusy(false);
    }
  };

  const handleDeleteSop = async (id: string) => {
    try {
      await api.sops.remove(id);
      setSops((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus SOP.");
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lookupQuery.trim()) return;
    setLookupBusy(true);
    setError(null);
    try {
      const res = await api.sops.lookup(workspaceId, lookupQuery.trim(), lookupAudience);
      setLookupResults(res.results);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mencari SOP.");
    } finally {
      setLookupBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="fk-alert fk-alert-error">
          {error}
        </p>
      )}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Aturan Perusahaan ({rules.length}/50)</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Aturan aktif akan selalu menjadi batasan kerja di seluruh workspace.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateRule} className="grid gap-3 md:grid-cols-[0.8fr_1.4fr_auto]">
          <label htmlFor="rule-title" className="sr-only">
            Judul aturan
          </label>
          <input
            id="rule-title"
            className="fk-input"
            placeholder="Judul aturan (mis. Batas Diskon)"
            value={ruleTitle}
            onChange={(e) => setRuleTitle(e.target.value)}
            disabled={!canEdit}
            required
          />
          <label htmlFor="rule-text" className="sr-only">
            Isi aturan
          </label>
          <input
            id="rule-text"
            className="fk-input"
            placeholder="Isi aturan operasional yang wajib dipatuhi"
            value={ruleText}
            onChange={(e) => setRuleText(e.target.value)}
            disabled={!canEdit}
            required
          />
          <button type="submit" disabled={!canEdit || ruleBusy} className="fk-btn fk-btn-primary">
            {ruleBusy ? "Menyimpan..." : "Tambah Aturan"}
          </button>
        </form>

        {loading ? (
          <p className="text-sm text-[var(--text-muted)]">Memuat aturan...</p>
        ) : rules.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada aturan perusahaan.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {rules.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{r.title}</span>
                    <span className={`fk-badge ${r.enabled ? "fk-badge-active" : ""}`}>
                      {r.enabled ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--text-muted)]">{r.text}</p>
                </div>
                {canEdit && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleRule(r)}
                      className="fk-btn fk-btn-secondary fk-btn-sm"
                    >
                      {r.enabled ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRule(r.id)}
                      className="fk-btn fk-btn-danger fk-btn-sm"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Tambah SOP</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Hanya SOP berstatus active yang muncul pada lookup operasional.
            </p>
          </div>
          <form onSubmit={handleCreateSop} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="sop-title" className="block text-sm font-medium">
                Judul SOP
              </label>
              <input
                id="sop-title"
                className="fk-input"
                placeholder="Contoh: Prosedur Refund Pelanggan"
                value={sopTitle}
                onChange={(e) => setSopTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="sop-dept" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Departemen
                </label>
                <input
                  id="sop-dept"
                  className="fk-input text-sm"
                  placeholder="Contoh: CS"
                  value={sopDept}
                  onChange={(e) => setSopDept(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sop-status" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Status
                </label>
                <select
                  id="sop-status"
                  className="fk-select text-sm"
                  value={sopStatus}
                  onChange={(e) => setSopStatus(e.target.value as "draft" | "active")}
                  disabled={!canEdit}
                >
                  <option value="active">active</option>
                  <option value="draft">draft</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sop-vis" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Visibilitas
                </label>
                <select
                  id="sop-vis"
                  className="fk-select text-sm"
                  value={sopVis}
                  onChange={(e) => setSopVis(e.target.value as "internal" | "external")}
                  disabled={!canEdit}
                >
                  <option value="internal">internal</option>
                  <option value="external">external</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="sop-body" className="block text-sm font-medium">
                Langkah prosedur
              </label>
              <textarea
                id="sop-body"
                className="fk-textarea"
                placeholder="1. Verifikasi nomor pesanan..."
                value={sopBody}
                onChange={(e) => setSopBody(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <button type="submit" disabled={!canEdit || sopBusy} className="fk-btn fk-btn-primary">
              {sopBusy ? "Menyimpan..." : "Simpan SOP"}
            </button>
          </form>
        </section>

        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Uji SOP Lookup</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Memastikan SOP draft dan internal tidak bocor pada audiens external.
            </p>
          </div>
          <form onSubmit={handleLookup} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="sop-query" className="block text-sm font-medium">
                Kata kunci
              </label>
              <input
                id="sop-query"
                className="fk-input"
                placeholder="Contoh: refund"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[160px] flex-1 space-y-1">
                <label htmlFor="sop-audience" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Audiens
                </label>
                <select
                  id="sop-audience"
                  className="fk-select text-sm"
                  value={lookupAudience}
                  onChange={(e) => setLookupAudience(e.target.value as "internal" | "external")}
                >
                  <option value="internal">internal</option>
                  <option value="external">external</option>
                </select>
              </div>
              <button type="submit" disabled={lookupBusy} className="fk-btn fk-btn-secondary">
                {lookupBusy ? "Mencari..." : "Cari SOP Aktif"}
              </button>
            </div>
          </form>

          {lookupResults !== null && (
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              {lookupResults.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Tidak ada SOP aktif yang cocok untuk audiens {lookupAudience}.
                </p>
              ) : (
                <ul className="space-y-2">
                  {lookupResults.map((res) => (
                    <li key={res.id} className="fk-panel-subtle space-y-1 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{res.title}</span>
                        <span className="fk-badge font-mono text-[11px]">{res.visibility}</span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)]">{res.excerpt}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Daftar SOP ({sops.length})</h2>
        {sops.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada SOP dibuat.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {sops.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--text)]">{s.title}</span>
                    <span className={`fk-badge ${s.status === "active" ? "fk-badge-active" : "fk-badge-warning"}`}>
                      {s.status}
                    </span>
                    <span className="fk-badge">{s.visibility}</span>
                    {s.department && <span className="fk-badge fk-badge-accent">{s.department}</span>}
                  </div>
                  <p className="whitespace-pre-line text-sm text-[var(--text-muted)]">{s.body}</p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteSop(s.id)}
                    className="fk-btn fk-btn-danger fk-btn-sm shrink-0"
                  >
                    Hapus
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
