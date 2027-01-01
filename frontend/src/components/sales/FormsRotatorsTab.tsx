"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  api,
  ApiError,
  type CrmLeadFormRow,
  type CrmRotatorRow,
} from "@/lib/api";

export function FormsRotatorsTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [forms, setForms] = useState<CrmLeadFormRow[]>([]);
  const [rotators, setRotators] = useState<CrmRotatorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fName, setFName] = useState("");
  const [fSlug, setFSlug] = useState("");
  const [fBasePrice, setFBasePrice] = useState("200000");
  const [fUnitPrice, setFUnitPrice] = useState("15000");

  const [rName, setRName] = useState("");
  const [rSlug, setRSlug] = useState("");
  const [rMode, setRMode] = useState<"round_robin" | "random" | "sequential">("round_robin");
  const [rOp1Name, setROp1Name] = useState("Rina");
  const [rOp1Phone, setROp1Phone] = useState("08111111111");
  const [rOp2Name, setROp2Name] = useState("Budi");
  const [rOp2Phone, setROp2Phone] = useState("08222222222");

  const reload = async () => {
    const [f, r] = await Promise.all([
      api.crm.listForms(workspaceId),
      api.crm.listRotators(workspaceId),
    ]);
    setForms(f);
    setRotators(r);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.crm.listForms(workspaceId), api.crm.listRotators(workspaceId)])
      .then(([f, r]) => {
        if (!active) return;
        setForms(f);
        setRotators(r);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat form & rotator.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreateForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.crm.createForm(workspaceId, {
        name: fName.trim(),
        slug: fSlug.trim(),
        title: fName.trim(),
        design: {
          mode: "quote_calculator",
          currency: "IDR",
          basePrice: Number(fBasePrice || 0),
          estimateRangePercent: 10,
        },
        fields: [
          { id: "name", label: "Nama Lengkap", type: "text", required: true, mapTo: "name" },
          { id: "phone", label: "Nomor WhatsApp", type: "phone", required: true, mapTo: "phone" },
          {
            id: "qty",
            label: "Jumlah Unit / Cup",
            type: "number",
            required: true,
            pricingMode: "per_unit",
            unitPrice: Number(fUnitPrice || 0),
            unitLabel: "unit",
          },
        ],
        after_submit_action: "message",
        success_message: "Terima kasih! Estimasi harga dan data Anda sudah tercatat di CRM.",
        unbundled_consent: {
          enabled: true,
          requireServiceConsent: true,
          serviceConsentLabel: "Saya setuju data ini diproses untuk tindak lanjut layanan (UU PDP).",
          marketingConsentEnabled: true,
          marketingConsentLabel: "Saya bersedia menerima info promo terbaru.",
        },
      });
      setFName("");
      setFSlug("");
      await reload();
      setNotice("Lead Form & Quote Calculator berhasil dibuat.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat lead form.");
    }
  };

  const handleCreateRotator = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const operators = [
        { name: rOp1Name.trim(), phone: rOp1Phone.trim(), active: true },
        ...(rOp2Name.trim() && rOp2Phone.trim()
          ? [{ name: rOp2Name.trim(), phone: rOp2Phone.trim(), active: true }]
          : []),
      ];
      await api.crm.createRotator(workspaceId, {
        name: rName.trim(),
        slug: rSlug.trim(),
        mode: rMode,
        operators,
        message_template: "Halo [oname], saya ingin tanya promo dari [utm_source].",
      });
      setRName("");
      setRSlug("");
      await reload();
      setNotice("WA Rotator berhasil dibuat.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat WA rotator.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat forms & WA rotators...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Lead Forms & Quote Calculator ({forms.length})</h2>
        {canEdit && (
          <form onSubmit={handleCreateForm} className="fk-panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <input className="fk-input" placeholder="Nama Form" value={fName} onChange={(e) => setFName(e.target.value)} required />
            <input className="fk-input" placeholder="Slug (promo-kopi)" value={fSlug} onChange={(e) => setFSlug(e.target.value)} required />
            <input type="number" min="0" className="fk-input" placeholder="Harga Dasar (Rp)" value={fBasePrice} onChange={(e) => setFBasePrice(e.target.value)} />
            <input type="number" min="0" className="fk-input" placeholder="Harga per Unit (Rp)" value={fUnitPrice} onChange={(e) => setFUnitPrice(e.target.value)} />
            <button type="submit" className="fk-btn fk-btn-primary">Buat Lead Form</button>
          </form>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {forms.map((f) => (
            <div key={f.id} className="fk-panel flex flex-col justify-between gap-3 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{f.name}</h3>
                  <span className="fk-badge text-xs">{f.submissions_count} submit</span>
                </div>
                <p className="mt-1 font-mono text-xs text-[var(--text-subtle)]">/f/{f.slug}</p>
              </div>
              <Link href={`/f/${f.slug}`} className="fk-btn fk-btn-secondary fk-btn-sm self-start">
                Buka Form Publik
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-semibold">WA Rotator Links ({rotators.length})</h2>
        {canEdit && (
          <form onSubmit={handleCreateRotator} className="fk-panel space-y-3 p-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <input className="fk-input" placeholder="Nama Rotator" value={rName} onChange={(e) => setRName(e.target.value)} required />
              <input className="fk-input" placeholder="Slug (cs-kopi)" value={rSlug} onChange={(e) => setRSlug(e.target.value)} required />
              <select className="fk-select" value={rMode} onChange={(e) => setRMode(e.target.value as "round_robin" | "random" | "sequential")}>
                <option value="round_robin">Round Robin</option>
                <option value="sequential">Sequential</option>
                <option value="random">Random</option>
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <input className="fk-input" placeholder="Operator 1 Nama" value={rOp1Name} onChange={(e) => setROp1Name(e.target.value)} required />
              <input className="fk-input" placeholder="Operator 1 WA" value={rOp1Phone} onChange={(e) => setROp1Phone(e.target.value)} required />
              <input className="fk-input" placeholder="Operator 2 Nama" value={rOp2Name} onChange={(e) => setROp2Name(e.target.value)} />
              <input className="fk-input" placeholder="Operator 2 WA" value={rOp2Phone} onChange={(e) => setROp2Phone(e.target.value)} />
            </div>
            <button type="submit" className="fk-btn fk-btn-primary">Buat WA Rotator</button>
          </form>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {rotators.map((r) => (
            <div key={r.id} className="fk-panel flex flex-col justify-between gap-3 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{r.name}</h3>
                  <span className="fk-badge text-xs">{r.clicks} klik</span>
                </div>
                <p className="mt-1 font-mono text-xs text-[var(--text-subtle)]">
                  /wa/{r.slug} ({r.mode}, {r.operators.length} operator)
                </p>
              </div>
              <Link href={`/wa/${r.slug}`} className="fk-btn fk-btn-secondary fk-btn-sm self-start">
                Buka Rotator Publik
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
