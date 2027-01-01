"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type KnowledgeDoc,
  type KnowledgeSearchResponse,
} from "@/lib/api";

export function KnowledgeTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [visibility, setVisibility] = useState<"internal" | "external">("internal");
  const [accessScope, setAccessScope] = useState<"org" | "team" | "restricted">("org");
  const [department, setDepartment] = useState("");
  const [saving, setSaving] = useState(false);

  const [query, setQuery] = useState("");
  const [searchVisibility, setSearchVisibility] = useState<"" | "internal" | "external">("");
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<KnowledgeSearchResponse | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.knowledge
      .listDocs(workspaceId)
      .then((list) => {
        if (!active) return;
        setDocs(list);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat dokumen vault.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleAddDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!title.trim() || !content.trim()) {
      setError("Judul dan isi dokumen wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      const created = await api.knowledge.addDoc(workspaceId, {
        title: title.trim(),
        content: content.trim(),
        visibility,
        access_scope: accessScope,
        department: department.trim() || undefined,
      });
      setDocs((prev) => [created, ...prev]);
      setTitle("");
      setContent("");
      setDepartment("");
      setSuccess(`Dokumen "${created.title}" diindeks menjadi ${created.chunk_count} chunk.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan dokumen.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (docId: string) => {
    setError(null);
    setSuccess(null);
    try {
      await api.knowledge.removeDoc(docId);
      setDocs((prev) => prev.filter((d) => d.id !== docId));
      setSuccess("Dokumen dihapus dari Knowledge Vault.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus dokumen.");
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setSearchError("Masukkan kata kunci pencarian.");
      return;
    }
    setSearching(true);
    setSearchError(null);
    try {
      const res = await api.knowledge.search(
        workspaceId,
        query.trim(),
        searchVisibility || undefined,
      );
      setSearchResult(res);
    } catch (err) {
      setSearchError(err instanceof ApiError ? err.message : "Gagal mencari dokumen.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Tambah Dokumen</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Konten otomatis dipecah menjadi potongan (chunk) untuk pencarian konteks.
            </p>
          </div>
          {error && (
            <p role="alert" className="fk-alert fk-alert-error">
              {error}
            </p>
          )}
          {success && <p className="fk-alert fk-alert-success">{success}</p>}

          <form onSubmit={handleAddDoc} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="doc-title" className="block text-sm font-medium">
                Judul dokumen
              </label>
              <input
                id="doc-title"
                className="fk-input"
                placeholder="Contoh: Panduan Pengiriman & Retur"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="doc-content" className="block text-sm font-medium">
                Isi dokumen
              </label>
              <textarea
                id="doc-content"
                className="fk-textarea"
                placeholder="Tempel kebijakan, FAQ produk, atau ringkasan riset pasar..."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="doc-vis" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Visibilitas
                </label>
                <select
                  id="doc-vis"
                  className="fk-select text-sm"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as "internal" | "external")}
                  disabled={!canEdit}
                >
                  <option value="internal">Internal</option>
                  <option value="external">External</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="doc-scope" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Cakupan akses
                </label>
                <select
                  id="doc-scope"
                  className="fk-select text-sm"
                  value={accessScope}
                  onChange={(e) =>
                    setAccessScope(e.target.value as "org" | "team" | "restricted")
                  }
                  disabled={!canEdit}
                >
                  <option value="org">org (Semua)</option>
                  <option value="team">team</option>
                  <option value="restricted">restricted (Admin)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="doc-dept" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Departemen
                </label>
                <input
                  id="doc-dept"
                  className="fk-input text-sm"
                  placeholder="Opsional"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!canEdit || saving}
              className="fk-btn fk-btn-primary"
            >
              {saving ? "Mengindeks..." : "Simpan & Indeks Dokumen"}
            </button>
          </form>
        </section>

        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Uji Pencarian Vault</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Cari potongan paling relevan berdasarkan kata kunci dan filter visibilitas.
            </p>
          </div>
          <form onSubmit={handleSearch} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="vault-query" className="block text-sm font-medium">
                Pertanyaan atau kata kunci
              </label>
              <input
                id="vault-query"
                className="fk-input"
                placeholder="Contoh: retur barang rusak"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-[160px] flex-1 space-y-1">
                <label htmlFor="vault-vis-filter" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Filter visibilitas
                </label>
                <select
                  id="vault-vis-filter"
                  className="fk-select text-sm"
                  value={searchVisibility}
                  onChange={(e) =>
                    setSearchVisibility(e.target.value as "" | "internal" | "external")
                  }
                >
                  <option value="">Semua</option>
                  <option value="internal">Internal saja</option>
                  <option value="external">External saja</option>
                </select>
              </div>
              <button type="submit" disabled={searching} className="fk-btn fk-btn-secondary">
                {searching ? "Mencari..." : "Cari Konteks"}
              </button>
            </div>
          </form>

          {searchError && (
            <p role="alert" className="fk-alert fk-alert-error">
              {searchError}
            </p>
          )}

          {searchResult && (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold text-[var(--text-subtle)]">
                Ditemukan {searchResult.passages.length} potongan untuk &ldquo;{searchResult.query}&rdquo;
              </p>
              {searchResult.passages.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  Tidak ada potongan yang cocok. Coba kata kunci lain atau ubah filter visibilitas.
                </p>
              ) : (
                <ul className="space-y-2">
                  {searchResult.passages.map((p, idx) => (
                    <li key={`${p.doc_id}-${idx}`} className="fk-panel-subtle space-y-1 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text)]">{p.title}</span>
                        <span className="fk-badge font-mono text-[11px]">Skor {p.score}</span>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--text-muted)]">{p.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      <section className="fk-panel space-y-3 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Dokumen Tersimpan ({docs.length})</h2>
        </div>

        {loading && (
          <p className="text-sm text-[var(--text-muted)]">Memuat daftar dokumen...</p>
        )}

        {!loading && docs.length === 0 && (
          <p className="py-4 text-sm text-[var(--text-muted)]">
            Belum ada dokumen di Knowledge Vault. Tambahkan dokumen pertama di formulir atas agar
            pencarian konteks bisa digunakan.
          </p>
        )}

        {!loading && docs.length > 0 && (
          <div className="fk-table-wrap">
            <table className="fk-table">
              <thead>
                <tr>
                  <th>Dokumen</th>
                  <th>Akses</th>
                  <th>Chunk</th>
                  <th>Karakter</th>
                  {canEdit && <th className="text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id}>
                    <td>
                      <p className="font-semibold text-[var(--text)]">{doc.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--text-subtle)]">{doc.summary}</p>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="fk-badge">{doc.visibility}</span>
                        <span
                          className={`fk-badge ${
                            doc.access_scope === "restricted" ? "fk-badge-warning" : "fk-badge-accent"
                          }`}
                        >
                          {doc.access_scope}
                        </span>
                      </div>
                    </td>
                    <td className="font-mono text-xs">{doc.chunk_count}</td>
                    <td className="font-mono text-xs">{doc.char_count}</td>
                    {canEdit && (
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(doc.id)}
                          className="fk-btn fk-btn-danger fk-btn-sm"
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
