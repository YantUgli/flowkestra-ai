"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type MarketingCampaign, type MarketingCatalog } from "@/lib/api";

export function CampaignsTab({
  workspaceId,
  canEdit,
  catalog,
}: {
  workspaceId: string;
  canEdit: boolean;
  catalog: MarketingCatalog | null;
}) {
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [blueprint, setBlueprint] = useState("ig_wa_bridge");
  const [templateSlug, setTemplateSlug] = useState("lead_gen_sprint");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api.marketing
      .listCampaigns(workspaceId)
      .then((rows) => {
        if (active) setCampaigns(rows);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat kampanye.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.marketing.createCampaign(workspaceId, {
        name: name.trim(),
        funnel_blueprint: blueprint,
        template_slug: templateSlug,
      });
      setCampaigns((prev) => [created, ...prev]);
      setName("");
      setNotice(`Kampanye "${created.name}" dibuat dengan ${created.funnel_steps.length} tahap funnel.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat kampanye.");
    } finally {
      setSaving(false);
    }
  };

  const handleCardStatus = async (campId: string, stageId: string, cardId: string, nextStatus: string) => {
    try {
      const updated = await api.marketing.updateFunnelCard(campId, {
        stage_id: stageId,
        card_id: cardId,
        status: nextStatus,
      });
      setCampaigns((prev) => prev.map((c) => (c.id === campId ? updated : c)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui kartu funnel.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.marketing.deleteCampaign(id);
      setCampaigns((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus kampanye.");
    }
  };

  const blueprints = catalog?.funnel_blueprints ?? [
    { key: "ig_wa_bridge", title: "IG / FB ke WhatsApp", summary: "" },
  ];
  const campTemplates = catalog?.campaign_templates ?? [
    { slug: "lead_gen_sprint", title: "Lead-Gen Sprint", summary: "" },
  ];

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}

      <section className="fk-panel space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Buat Kampanye Funnel</h2>
          <p className="text-sm text-[var(--text-muted)]">
            Pilih blueprint Attract, Capture, Nurture, dan Convert serta paket deliverable.
          </p>
        </div>
        <form onSubmit={handleCreate} className="grid gap-3 md:grid-cols-[1.2fr_1fr_1fr_auto] md:items-end">
          <div className="space-y-1">
            <label htmlFor="camp-name" className="block text-sm font-medium">
              Nama kampanye
            </label>
            <input
              id="camp-name"
              className="fk-input"
              placeholder="Contoh: Promo Kopi Januari"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="camp-bp" className="block text-xs font-semibold text-[var(--text-subtle)]">
              Funnel Blueprint
            </label>
            <select
              id="camp-bp"
              className="fk-select text-sm"
              value={blueprint}
              onChange={(e) => setBlueprint(e.target.value)}
              disabled={!canEdit}
            >
              {blueprints.map((bp) => (
                <option key={bp.key} value={bp.key}>
                  {bp.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="camp-tpl" className="block text-xs font-semibold text-[var(--text-subtle)]">
              Playbook Deliverable
            </label>
            <select
              id="camp-tpl"
              className="fk-select text-sm"
              value={templateSlug}
              onChange={(e) => setTemplateSlug(e.target.value)}
              disabled={!canEdit}
            >
              {campTemplates.map((ct) => (
                <option key={ct.slug} value={ct.slug}>
                  {ct.title}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={!canEdit || saving} className="fk-btn fk-btn-primary">
            {saving ? "Membuat..." : "Buat Kampanye"}
          </button>
        </form>
      </section>

      {loading && <p className="text-sm text-[var(--text-muted)]">Memuat kampanye...</p>}
      {!loading && campaigns.length === 0 && (
        <div className="fk-panel p-5 text-sm text-[var(--text-muted)]">
          Belum ada kampanye aktif. Buat kampanye pertama di formulir atas.
        </div>
      )}

      {campaigns.map((camp) => (
        <section key={camp.id} className="fk-panel space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border)] pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{camp.name}</h2>
                <span className="fk-badge fk-badge-accent">{camp.funnel_blueprint}</span>
                <span className="fk-badge font-mono text-[11px]">utm: {camp.slug}</span>
              </div>
              {camp.goal && <p className="text-sm text-[var(--text-muted)]">{camp.goal}</p>}
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => void handleDelete(camp.id)}
                className="fk-btn fk-btn-danger fk-btn-sm"
              >
                Hapus
              </button>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {camp.funnel_steps.map((stage) => (
              <div key={stage.id} className="fk-panel-subtle space-y-2 p-3">
                <h3 className="text-xs font-semibold text-[var(--text-subtle)]">{stage.label}</h3>
                {stage.cards.map((card) => (
                  <div key={card.id} className="space-y-1.5 rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[11px] font-bold text-[var(--accent-text)]">
                        {card.code}
                      </span>
                      <span className={`fk-badge text-[10px] ${card.status === "live" ? "fk-badge-active" : ""}`}>
                        {card.status}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[var(--text)]">{card.title}</p>
                    {canEdit && (
                      <select
                        aria-label={`Status kartu ${card.title}`}
                        className="fk-select min-h-[34px] py-1 text-xs"
                        value={card.status}
                        onChange={(e) =>
                          void handleCardStatus(camp.id, stage.id, card.id, e.target.value)
                        }
                      >
                        <option value="not_started">not_started</option>
                        <option value="draft">draft</option>
                        <option value="brief_sent">brief_sent</option>
                        <option value="live">live</option>
                      </select>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
