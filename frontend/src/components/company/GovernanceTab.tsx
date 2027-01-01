"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type CompetencyCheck,
  type DecisionLineageEntry,
  type PrivacyExportPack,
} from "@/lib/api";

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function GovernanceTab({
  workspaceId,
  canEdit,
}: {
  workspaceId: string;
  canEdit: boolean;
}) {
  const [lineage, setLineage] = useState<DecisionLineageEntry[]>([]);
  const [checks, setChecks] = useState<CompetencyCheck[]>([]);
  const [privacy, setPrivacy] = useState<PrivacyExportPack | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [shouldAbstain, setShouldAbstain] = useState(false);
  const [creating, setCreating] = useState(false);

  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const [evaluatingId, setEvaluatingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.governance.listLineage(workspaceId),
      api.governance.listChecks(workspaceId),
      api.governance.privacyExport(workspaceId),
    ])
      .then(([lin, chk, prv]) => {
        if (!active) return;
        setLineage(lin);
        setChecks(chk);
        setPrivacy(prv);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat data tata kelola.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreateCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.governance.createCheck(workspaceId, {
        question: question.trim(),
        expected_keywords: shouldAbstain
          ? []
          : keywordsText
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean),
        should_abstain: shouldAbstain,
      });
      setChecks((prev) => [created, ...prev]);
      setQuestion("");
      setKeywordsText("");
      setShouldAbstain(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah pemeriksaan kompetensi.");
    } finally {
      setCreating(false);
    }
  };

  const handleEvaluate = async (checkId: string) => {
    const candidate = (answerDrafts[checkId] || "").trim();
    if (!candidate) {
      setError("Masukkan jawaban kandidat untuk dievaluasi.");
      return;
    }
    setEvaluatingId(checkId);
    setError(null);
    try {
      const updated = await api.governance.evaluateCheck(checkId, candidate);
      setChecks((prev) => prev.map((c) => (c.id === checkId ? updated : c)));
      const lin = await api.governance.listLineage(workspaceId);
      setLineage(lin);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengevaluasi jawaban.");
    } finally {
      setEvaluatingId(null);
    }
  };

  const handleDeleteCheck = async (checkId: string) => {
    try {
      await api.governance.deleteCheck(checkId);
      setChecks((prev) => prev.filter((c) => c.id !== checkId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus pemeriksaan.");
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <p role="alert" className="fk-alert fk-alert-error">
          {error}
        </p>
      )}

      <section className="fk-panel space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Ekspor Kepatuhan UU PDP</h2>
            <p className="text-sm text-[var(--text-muted)]">
              {privacy?.regulation || "UU PDP No. 27/2022 & PP No. 33/2026"}
            </p>
          </div>
          {privacy && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile("ropa-transfer.csv", privacy.ropa_csv, "text/csv;charset=utf-8")
                }
                className="fk-btn fk-btn-secondary fk-btn-sm"
              >
                Unduh ROPA CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile("ai-dpia.md", privacy.dpia_markdown, "text/markdown;charset=utf-8")
                }
                className="fk-btn fk-btn-secondary fk-btn-sm"
              >
                Unduh DPIA Markdown
              </button>
            </div>
          )}
        </div>

        {loading && <p className="text-sm text-[var(--text-muted)]">Menyiapkan paket privasi...</p>}

        {privacy && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-subtle)]">Pratinjau ROPA CSV</p>
              <pre className="fk-panel-subtle max-h-52 overflow-auto p-3 text-xs leading-relaxed">
                {privacy.ropa_csv}
              </pre>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--text-subtle)]">
                Pratinjau DPIA Markdown
              </p>
              <pre className="fk-panel-subtle max-h-52 overflow-auto whitespace-pre-wrap p-3 text-xs leading-relaxed">
                {privacy.dpia_markdown}
              </pre>
            </div>
          </div>
        )}
      </section>

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Pemeriksaan Kompetensi ({checks.length})</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Uji apakah jawaban memuat kata kunci wajib atau abstain saat data tidak tersedia.
          </p>
        </div>

        <form onSubmit={handleCreateCheck} className="space-y-3 border-b border-[var(--border)] pb-4">
          <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
            <div className="space-y-1">
              <label htmlFor="chk-q" className="block text-sm font-medium">
                Pertanyaan uji
              </label>
              <input
                id="chk-q"
                className="fk-input"
                placeholder="Contoh: Berapa batas diskon maksimum?"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="chk-kw" className="block text-sm font-medium">
                Kata kunci wajib (pisahkan koma)
              </label>
              <input
                id="chk-kw"
                className="fk-input"
                placeholder="Contoh: 15, diskon"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                disabled={!canEdit || shouldAbstain}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="chk-abstain" className="flex items-center gap-2 text-sm text-[var(--text)]">
              <input
                id="chk-abstain"
                type="checkbox"
                checked={shouldAbstain}
                onChange={(e) => setShouldAbstain(e.target.checked)}
                disabled={!canEdit}
                className="h-4 w-4"
              />
              <span>Seharusnya abstain (menolak menjawab karena tidak ada data)</span>
            </label>
            <button type="submit" disabled={!canEdit || creating} className="fk-btn fk-btn-primary">
              {creating ? "Menyimpan..." : "Tambah Uji"}
            </button>
          </div>
        </form>

        {checks.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada pemeriksaan kompetensi.</p>
        ) : (
          <ul className="space-y-3">
            {checks.map((c) => (
              <li key={c.id} className="fk-panel-subtle space-y-2.5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[var(--text)]">{c.question}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {c.should_abstain ? (
                        <span className="fk-badge fk-badge-warning">should_abstain</span>
                      ) : (
                        c.expected_keywords.map((kw) => (
                          <span key={kw} className="fk-badge font-mono text-[11px]">
                            {kw}
                          </span>
                        ))
                      )}
                      {c.last_status && (
                        <span
                          className={`fk-badge ${
                            c.last_status === "pass" ? "fk-badge-active" : "fk-badge-danger"
                          }`}
                        >
                          {c.last_status}
                        </span>
                      )}
                    </div>
                  </div>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteCheck(c.id)}
                      className="fk-btn fk-btn-danger fk-btn-sm"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                {canEdit && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <label htmlFor={`eval-${c.id}`} className="sr-only">
                      Jawaban kandidat untuk {c.question}
                    </label>
                    <input
                      id={`eval-${c.id}`}
                      className="fk-input flex-1 text-sm"
                      placeholder="Masukkan jawaban kandidat untuk diuji..."
                      value={answerDrafts[c.id] || ""}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      disabled={evaluatingId === c.id}
                      onClick={() => void handleEvaluate(c.id)}
                      className="fk-btn fk-btn-secondary"
                    >
                      {evaluatingId === c.id ? "Menilai..." : "Evaluasi"}
                    </button>
                  </div>
                )}

                {c.last_reason && (
                  <p className="text-xs text-[var(--text-subtle)]">Alasan terakhir: {c.last_reason}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Decision Lineage ({lineage.length})</h2>
        {lineage.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada riwayat keputusan tercatat.</p>
        ) : (
          <div className="fk-table-wrap">
            <table className="fk-table">
              <thead>
                <tr>
                  <th>Aksi</th>
                  <th>Ringkasan</th>
                  <th>Pelaku</th>
                  <th>Hasil</th>
                </tr>
              </thead>
              <tbody>
                {lineage.map((entry) => (
                  <tr key={entry.id}>
                    <td className="font-mono text-xs">{entry.action}</td>
                    <td>
                      <p className="text-sm">{entry.summary}</p>
                      {entry.result_note && (
                        <p className="mt-0.5 text-xs text-[var(--text-subtle)]">
                          {entry.result_note}
                        </p>
                      )}
                    </td>
                    <td className="text-xs text-[var(--text-muted)]">{entry.actor_name}</td>
                    <td>
                      <span
                        className={`fk-badge ${
                          entry.outcome === "blocked" || entry.outcome === "error"
                            ? "fk-badge-danger"
                            : entry.outcome === "needs_approval"
                              ? "fk-badge-warning"
                              : "fk-badge-active"
                        }`}
                      >
                        {entry.outcome}
                      </span>
                    </td>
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
