"use client";

import React, { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type CrmTicketRow,
  type CrmTicketStage,
  type SupportArchiveRow,
  type SupportDocRow,
  type TicketClassification,
} from "@/lib/api";

export function TicketsSupportTab({
  workspaceId,
  workspaceName,
  canEdit,
}: {
  workspaceId: string;
  workspaceName: string;
  canEdit: boolean;
}) {
  const [stages, setStages] = useState<CrmTicketStage[]>([]);
  const [tickets, setTickets] = useState<CrmTicketRow[]>([]);
  const [doc, setDoc] = useState<SupportDocRow | null>(null);
  const [archives, setArchives] = useState<SupportArchiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [sampleMsg, setSampleMsg] = useState("");
  const [classifyRes, setClassifyRes] = useState<TicketClassification | null>(null);

  const [fbKind, setFbKind] = useState<"bug" | "request">("bug");
  const [fbTitle, setFbTitle] = useState("");
  const [fbSummary, setFbSummary] = useState("");
  const [archiveTitle, setArchiveTitle] = useState("");

  const reload = async () => {
    const [tk, fb] = await Promise.all([
      api.crm.listTickets(workspaceId),
      api.supportFeedback.get(),
    ]);
    setStages(tk.stages);
    setTickets(tk.tickets);
    setDoc(fb.doc);
    setArchives(fb.archives);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.crm.listTickets(workspaceId), api.supportFeedback.get()])
      .then(([tk, fb]) => {
        if (!active) return;
        setStages(tk.stages);
        setTickets(tk.tickets);
        setDoc(fb.doc);
        setArchives(fb.archives);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat tiket support.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleClassify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sampleMsg.trim()) return;
    try {
      setClassifyRes(await api.crm.classifyTicket(workspaceId, sampleMsg.trim()));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menguji klasifikasi.");
    }
  };

  const handleResolveTicket = async (id: string) => {
    try {
      await api.crm.updateTicket(id, {
        stage: "resolved",
        mark_reviewed: true,
        resolution_summary: "Ditinjau dan diselesaikan oleh tim.",
      });
      await reload();
      setNotice("Tiket ditandai selesai.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyelesaikan tiket.");
    }
  };

  const handleAppendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbTitle.trim() || !fbSummary.trim()) return;
    setError(null);
    try {
      await api.supportFeedback.append({
        kind: fbKind,
        title: fbTitle.trim(),
        summary: fbSummary.trim(),
        page_path: `/w/${workspaceId}/sales?tab=support`,
        workspace_name: workspaceName,
      });
      setFbTitle("");
      setFbSummary("");
      await reload();
      setNotice("Laporan feedback ditambahkan ke log markdown.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menambah feedback.");
    }
  };

  const handleArchive = async () => {
    setError(null);
    try {
      await api.supportFeedback.archive(archiveTitle.trim() || undefined);
      setArchiveTitle("");
      await reload();
      setNotice("Log feedback diarsipkan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengarsipkan log.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat tiket support & feedback...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Support Tickets ({tickets.length})</h2>
          <div className="flex flex-wrap gap-1.5">
            {stages.map((st) => (
              <span key={st.id} className="fk-badge text-xs">
                {st.name}: {tickets.filter((t) => t.stage === st.id).length}
              </span>
            ))}
          </div>
        </div>

        <form onSubmit={handleClassify} className="fk-panel space-y-2 p-4">
          <label htmlFor="tk-classify" className="text-xs font-semibold">Uji Deteksi Pesan Inbound (EN / ID)</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="tk-classify"
              className="fk-input flex-1 text-sm"
              placeholder="Contoh: Saya mau minta refund pesanan double charge"
              value={sampleMsg}
              onChange={(e) => setSampleMsg(e.target.value)}
            />
            <button type="submit" className="fk-btn fk-btn-secondary">Uji Klasifikasi</button>
          </div>
          {classifyRes && (
            <p className="text-xs text-[var(--text-muted)]">
              Hasil: <strong>{classifyRes.category}</strong> | prioritas <strong>{classifyRes.priority}</strong> |
              stage <strong>{classifyRes.suggested_stage}</strong>
              {classifyRes.requires_human_review ? " | Perlu Review Manusia" : ""}
            </p>
          )}
        </form>

        {tickets.length === 0 ? (
          <div className="fk-panel p-6 text-center text-sm text-[var(--text-muted)]">
            Belum ada tiket. Kirim pesan dengan kata kunci refund/komplain di chatbot publik untuk memicu tiket otomatis.
          </div>
        ) : (
          <div className="space-y-2">
            {tickets.map((t) => (
              <div key={t.id} className="fk-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold">{t.ticket_number}</span>
                    <span className="fk-badge text-xs">{t.stage}</span>
                    <span className="fk-badge text-xs">{t.priority}</span>
                    {t.requires_human_review && (
                      <span className="rounded bg-red-600/15 px-2 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300">
                        Perlu Review Manusia
                      </span>
                    )}
                  </div>
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Kontak: {t.contact_name || "-"} | SLA: {t.sla_due_at.slice(0, 16).replace("T", " ")} UTC
                  </p>
                  {t.review_reason && <p className="text-xs text-[var(--text-subtle)]">{t.review_reason}</p>}
                </div>
                {canEdit && t.stage !== "resolved" && (
                  <button type="button" onClick={() => void handleResolveTicket(t.id)} className="fk-btn fk-btn-primary fk-btn-sm shrink-0">
                    Selesaikan Tiket
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-semibold">Support & Feedback Markdown Log ({doc?.entry_count || 0} entri)</h2>
        <form onSubmit={handleAppendFeedback} className="fk-panel space-y-3 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <select className="fk-select" value={fbKind} onChange={(e) => setFbKind(e.target.value as "bug" | "request")}>
              <option value="bug">BUG</option>
              <option value="request">REQUEST</option>
            </select>
            <input className="fk-input sm:col-span-2" placeholder="Judul laporan" value={fbTitle} onChange={(e) => setFbTitle(e.target.value)} required />
          </div>
          <textarea className="fk-input min-h-[72px]" placeholder="Ringkasan temuan atau permintaan fitur..." value={fbSummary} onChange={(e) => setFbSummary(e.target.value)} required />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="fk-btn fk-btn-primary">Catat ke Log</button>
            <input className="fk-input w-56 text-sm" placeholder="Judul arsip (opsional)" value={archiveTitle} onChange={(e) => setArchiveTitle(e.target.value)} />
            <button type="button" onClick={() => void handleArchive()} className="fk-btn fk-btn-secondary">Arsipkan Log</button>
          </div>
        </form>
        {doc && (
          <pre className="fk-panel max-h-60 overflow-auto whitespace-pre-wrap p-4 font-mono text-xs text-[var(--text-muted)]">
            {doc.content}
          </pre>
        )}
        {archives.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold">Arsip ({archives.length})</h3>
            <ul className="space-y-1 text-xs text-[var(--text-muted)]">
              {archives.map((a) => (
                <li key={a.id} className="fk-panel flex items-center justify-between px-3 py-2">
                  <span>{a.title}</span>
                  <span>{a.entry_count} entri</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
