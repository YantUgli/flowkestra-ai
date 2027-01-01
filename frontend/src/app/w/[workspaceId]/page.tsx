"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiError, type WorkspaceSummary } from "@/lib/api";
import { AppShell } from "@/components/AppShell";

const COMPANY_SECTIONS = [
  {
    tab: "knowledge",
    title: "Knowledge Vault",
    description: "Simpan dokumen, pecah otomatis per chunk, dan uji pencarian konteks.",
  },
  {
    tab: "memory",
    title: "Memory",
    description: "Kelola memori perusahaan & personal lengkap dengan deteksi rahasia.",
  },
  {
    tab: "rules",
    title: "Rules & SOPs",
    description: "Tetapkan aturan workspace dan SOP aktif yang dapat dicari per audiens.",
  },
  {
    tab: "members",
    title: "Members & Invites",
    description: "Atur peran anggota, tambah via email, dan kelola tautan undangan.",
  },
  {
    tab: "governance",
    title: "Governance & Privacy",
    description: "Audit Decision Lineage, uji kompetensi, dan ekspor ROPA/DPIA UU PDP.",
  },
  {
    tab: "settings",
    title: "Workspace Settings",
    description: "Ubah profil workspace, preset modul, dan preferensi akun Anda.",
  },
] as const;

export default function WorkspaceOverviewPage() {
  const params = useParams<{ workspaceId: string }>();
  const workspaceId = params?.workspaceId || "";

  const [workspace, setWorkspace] = useState<WorkspaceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.workspaces.get(workspaceId);
      setWorkspace(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat data workspace.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    api.workspaces
      .get(workspaceId)
      .then((data) => {
        if (!active) return;
        setWorkspace(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : "Gagal memuat data workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const stats = workspace?.stats;

  return (
    <AppShell workspaceId={workspaceId}>
      <div className="space-y-8">
        <header className="flex flex-col gap-4 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold sm:text-3xl">
              {workspace?.name || "Ringkasan Workspace"}
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              {workspace?.industry ? `${workspace.industry} · ` : ""}
              Tipe pelanggan: {(workspace?.customer_type || "b2c").toUpperCase()}
              {workspace?.role ? ` · Peran Anda: ${workspace.role}` : ""}
            </p>
          </div>
          <Link href={`/w/${workspaceId}/company`} className="fk-btn fk-btn-primary">
            Buka Company Hub
          </Link>
        </header>

        {loading && (
          <p className="text-sm text-[var(--text-muted)]">Memuat ringkasan data workspace...</p>
        )}

        {!loading && error && (
          <div role="alert" className="fk-alert fk-alert-error flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="fk-btn fk-btn-secondary fk-btn-sm">
              Muat ulang
            </button>
          </div>
        )}

        {!loading && !error && stats && (
          <section aria-label="Jumlah data aktif di workspace" className="space-y-4">
            <h2 className="text-sm font-semibold text-[var(--text-subtle)]">
              Data tersimpan di backend saat ini
            </h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {[
                { label: "Dokumen Vault", value: stats.knowledge_docs, href: `/w/${workspaceId}/company?tab=knowledge` },
                { label: "Memori Perusahaan", value: stats.company_memories, href: `/w/${workspaceId}/company?tab=memory` },
                { label: "Aturan Aktif", value: stats.company_rules, href: `/w/${workspaceId}/company?tab=rules` },
                { label: "SOP", value: stats.sops, href: `/w/${workspaceId}/company?tab=rules` },
                { label: "Anggota", value: stats.members, href: `/w/${workspaceId}/company?tab=members` },
                { label: "Kampanye", value: stats.campaigns ?? 0, href: `/w/${workspaceId}/marketing?tab=campaigns` },
                { label: "Brief", value: stats.briefs ?? 0, href: `/w/${workspaceId}/marketing?tab=briefs` },
                { label: "Postingan Sosial", value: stats.social_posts ?? 0, href: `/w/${workspaceId}/creative?tab=social` },
                { label: "Landing Pages", value: stats.landing_pages ?? 0, href: `/w/${workspaceId}/creative?tab=landing` },
                { label: "Dokumen Bisnis", value: stats.business_documents ?? 0, href: `/w/${workspaceId}/creative?tab=documents` },
                { label: "Kontak CRM", value: stats.contacts ?? 0, href: `/w/${workspaceId}/sales?tab=pipeline` },
                { label: "Perusahaan", value: stats.companies ?? 0, href: `/w/${workspaceId}/sales?tab=companies` },
                { label: "Booking", value: stats.bookings ?? 0, href: `/w/${workspaceId}/sales?tab=bookings` },
                { label: "Tiket Support", value: stats.tickets ?? 0, href: `/w/${workspaceId}/sales?tab=support` },
              ].map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="fk-panel flex flex-col justify-between gap-2 p-4 transition-colors hover:border-[var(--accent)]"
                >
                  <span className="text-xs font-medium text-[var(--text-subtle)]">
                    {item.label}
                  </span>
                  <span className="font-[family-name:var(--font-display)] text-2xl font-bold tabular-nums text-[var(--text)]">
                    {item.value}
                  </span>
                </Link>
              ))}
            </div>
            {(stats.pending_approvals ?? 0) > 0 && (
              <Link
                href={`/w/${workspaceId}/creative?tab=approvals`}
                className="fk-alert fk-alert-warning flex items-center justify-between gap-3"
              >
                <span>
                  Ada {stats.pending_approvals} item menunggu persetujuan di Approval Queue.
                </span>
                <span className="font-semibold underline">Buka antrean</span>
              </Link>
            )}
            {(stats.escalated_tickets ?? 0) > 0 && (
              <Link
                href={`/w/${workspaceId}/sales?tab=support`}
                className="fk-alert fk-alert-error flex items-center justify-between gap-3"
              >
                <span>
                  Ada {stats.escalated_tickets} tiket support dieskalasi yang butuh review manusia.
                </span>
                <span className="font-semibold underline">Tinjau tiket</span>
              </Link>
            )}
          </section>
        )}

        <section className="grid gap-3 md:grid-cols-3">
          <Link
            href={`/w/${workspaceId}/marketing`}
            className="fk-panel flex flex-col gap-1.5 p-5 transition-colors hover:border-[var(--accent)]"
          >
            <h2 className="text-lg font-semibold text-[var(--text)]">Marketing Studio</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Strategy Room, Foundations, Briefs dengan auto-prefill, Kampanye funnel, dan
              Advisor/Discovery.
            </p>
          </Link>
          <Link
            href={`/w/${workspaceId}/creative`}
            className="fk-panel flex flex-col gap-1.5 p-5 transition-colors hover:border-[var(--accent)]"
          >
            <h2 className="text-lg font-semibold text-[var(--text)]">Creative & Docs Studio</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Landing Pages terbit (/p/[slug]), Social Calendar & client review (/review/[token]),
              Brand Kit, Quotation/Invoice, dan Approval Queue.
            </p>
          </Link>
          <Link
            href={`/w/${workspaceId}/sales`}
            className="fk-panel flex flex-col gap-1.5 p-5 transition-colors hover:border-[var(--accent)]"
          >
            <h2 className="text-lg font-semibold text-[var(--text)]">Sales & Ops CRM</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Pipeline & Kontak 360, Perusahaan & Katalog, Lead Form & WA Rotator, Booking,
              Website Chatbot, dan Tiket Support.
            </p>
          </Link>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Bagian Company Hub</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {COMPANY_SECTIONS.map((sec) => (
              <Link
                key={sec.tab}
                href={`/w/${workspaceId}/company?tab=${sec.tab}`}
                className="fk-panel flex flex-col gap-2 p-5 transition-colors hover:border-[var(--accent)]"
              >
                <h3 className="text-base font-semibold text-[var(--text)]">{sec.title}</h3>
                <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                  {sec.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
