"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type ApprovalQueueRow } from "@/lib/api";

export function ApprovalQueueTab({
  workspaceId,
  isAdmin,
  refreshKey,
}: {
  workspaceId: string;
  isAdmin: boolean;
  refreshKey: number;
}) {
  const [items, setItems] = useState<ApprovalQueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.creative
      .listApprovals(workspaceId)
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat Approval Queue.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, refreshKey]);

  const handleDecide = async (id: string, decision: "approve" | "reject") => {
    setError(null);
    setNotice(null);
    try {
      const updated = await api.creative.decideApproval(id, {
        decision,
        rejection_reason: decision === "reject" ? "Perlu penyesuaian harga" : undefined,
      });
      setItems((prev) => prev.map((a) => (a.id === id ? updated : a)));
      setNotice(`Item ditandai ${updated.status}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memproses keputusan.");
    }
  };

  return (
    <section className="fk-panel space-y-4 p-5">
      <div>
        <h2 className="text-lg font-semibold">Approval Queue ({items.length})</h2>
        <p className="text-sm text-[var(--text-muted)]">
          Semua permintaan kirim quotation, invoice, atau surat menunggu keputusan admin.
        </p>
      </div>
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}
      {loading && <p className="text-sm text-[var(--text-muted)]">Memuat antrean...</p>}
      {!loading && items.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">
          Tidak ada item di Approval Queue saat ini.
        </p>
      )}
      {!loading && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((a) => (
            <li key={a.id} className="fk-panel-subtle flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[var(--text)]">{a.title}</span>
                  <span
                    className={`fk-badge ${
                      a.status === "approved"
                        ? "fk-badge-active"
                        : a.status === "rejected"
                          ? "fk-badge-danger"
                          : "fk-badge-warning"
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">{a.summary}</p>
                <p className="text-xs text-[var(--text-subtle)]">{a.draft_message}</p>
              </div>
              {isAdmin && a.status === "pending" && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDecide(a.id, "approve")}
                    className="fk-btn fk-btn-primary fk-btn-sm"
                  >
                    Setujui
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDecide(a.id, "reject")}
                    className="fk-btn fk-btn-danger fk-btn-sm"
                  >
                    Tolak
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
