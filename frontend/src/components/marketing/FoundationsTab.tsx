"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type FoundationCardRow, type MarketingCatalog } from "@/lib/api";

export function FoundationsTab({
  workspaceId,
  canEdit,
  catalog,
}: {
  workspaceId: string;
  canEdit: boolean;
  catalog: MarketingCatalog | null;
}) {
  const [rows, setRows] = useState<FoundationCardRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [syncingStage, setSyncingStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.marketing
      .listFoundations(workspaceId)
      .then((list) => {
        if (!active) return;
        setRows(list);
        const initDrafts: Record<string, string> = {};
        for (const r of list) initDrafts[r.card_key] = r.content;
        setDrafts(initDrafts);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat fondasi.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleSaveCard = async (stageId: string, cardKey: string) => {
    setSavingKey(cardKey);
    setError(null);
    setNotice(null);
    try {
      const saved = await api.marketing.saveFoundation(workspaceId, {
        stage_id: stageId,
        card_key: cardKey,
        content: drafts[cardKey] || "",
        status: "draft",
      });
      setRows((prev) => {
        const idx = prev.findIndex((r) => r.card_key === cardKey);
        if (idx === -1) return [...prev, saved];
        return prev.map((r) => (r.card_key === cardKey ? saved : r));
      });
      setNotice(`Kartu "${cardKey}" disimpan.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan kartu fondasi.");
    } finally {
      setSavingKey(null);
    }
  };

  const handleSyncStage = async (stageId: string) => {
    setSyncingStage(stageId);
    setError(null);
    setNotice(null);
    try {
      const res = await api.marketing.syncFoundationPlaybook(workspaceId, stageId);
      const updated = await api.marketing.listFoundations(workspaceId);
      setRows(updated);
      setNotice(`Playbook tahap "${stageId}" disinkronkan (${res.synced_cards} kartu).`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyinkronkan playbook.");
    } finally {
      setSyncingStage(null);
    }
  };

  const defs = catalog?.foundation_card_defs ?? [];
  const rowMap = new Map(rows.map((r) => [r.card_key, r]));
  const stages = Array.from(new Set(defs.map((d) => d.stageId)));

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}
      {loading && <p className="text-sm text-[var(--text-muted)]">Memuat kartu fondasi...</p>}

      {stages.map((stageId) => {
        const stageCards = defs.filter((d) => d.stageId === stageId);
        const savedInStage = stageCards.some((c) => rowMap.has(c.cardKey));
        return (
          <section key={stageId} className="fk-panel space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <div>
                <h2 className="text-lg font-semibold">{stageId}</h2>
                <p className="text-xs text-[var(--text-subtle)]">
                  Isi kartu fondasi untuk otomatis mengisi template Brief dan Playbook.
                </p>
              </div>
              <button
                type="button"
                disabled={!canEdit || !savedInStage || syncingStage === stageId}
                onClick={() => void handleSyncStage(stageId)}
                className="fk-btn fk-btn-secondary fk-btn-sm"
              >
                {syncingStage === stageId ? "Menyinkronkan..." : "Sinkron ke Playbook"}
              </button>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {stageCards.map((card) => {
                const row = rowMap.get(card.cardKey);
                return (
                  <div key={card.cardKey} className="fk-panel-subtle space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor={`fc-${card.cardKey}`} className="text-sm font-semibold">
                        {card.title}
                      </label>
                      {row && (
                        <span className={`fk-badge ${row.status === "synced" ? "fk-badge-active" : "fk-badge-warning"}`}>
                          {row.status}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-subtle)]">{card.hint}</p>
                    <textarea
                      id={`fc-${card.cardKey}`}
                      className="fk-textarea min-h-[76px] text-sm"
                      placeholder="Tuliskan konteks nyata bisnis Anda..."
                      value={drafts[card.cardKey] ?? ""}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [card.cardKey]: e.target.value }))
                      }
                      disabled={!canEdit}
                    />
                    {canEdit && (
                      <button
                        type="button"
                        disabled={savingKey === card.cardKey}
                        onClick={() => void handleSaveCard(stageId, card.cardKey)}
                        className="fk-btn fk-btn-primary fk-btn-sm"
                      >
                        {savingKey === card.cardKey ? "Menyimpan..." : "Simpan Kartu"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
