"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type CrmCatalogItemRow, type CrmCompanyRow } from "@/lib/api";

function formatIdr(val: number | undefined, currency = "IDR") {
  const n = Math.round(val || 0);
  return currency === "IDR" ? `Rp ${n.toLocaleString("id-ID")}` : `${currency} ${n.toLocaleString("en-US")}`;
}

export function CompaniesCatalogTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [companies, setCompanies] = useState<CrmCompanyRow[]>([]);
  const [catalog, setCatalog] = useState<CrmCatalogItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [cName, setCName] = useState("");
  const [cDomain, setCDomain] = useState("");
  const [cIndustry, setCIndustry] = useState("");
  const [cWebsite, setCWebsite] = useState("");

  const [iName, setIName] = useState("");
  const [iCat, setICat] = useState("");
  const [iPrice, setIPrice] = useState("");
  const [iDesc, setIDesc] = useState("");

  const reload = async () => {
    const [co, ca] = await Promise.all([
      api.crm.listCompanies(workspaceId),
      api.crm.listCatalog(workspaceId),
    ]);
    setCompanies(co);
    setCatalog(ca);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.crm.listCompanies(workspaceId), api.crm.listCatalog(workspaceId)])
      .then(([co, ca]) => {
        if (!active) return;
        setCompanies(co);
        setCatalog(ca);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat perusahaan & katalog.");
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
    if (!cName.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await api.crm.createCompany(workspaceId, {
        name: cName.trim(),
        domain: cDomain.trim() || undefined,
        industry: cIndustry.trim() || undefined,
        website: cWebsite.trim() || undefined,
      });
      setCName("");
      setCDomain("");
      setCIndustry("");
      setCWebsite("");
      await reload();
      setNotice("Perusahaan ditambahkan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan perusahaan.");
    }
  };

  const handleAddCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!iName.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await api.crm.createCatalogItem(workspaceId, {
        name: iName.trim(),
        category: iCat.trim() || undefined,
        price: Number(iPrice || 0),
        description: iDesc.trim() || undefined,
      });
      setIName("");
      setICat("");
      setIPrice("");
      setIDesc("");
      await reload();
      setNotice("Item katalog disimpan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan katalog.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat perusahaan & katalog...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Perusahaan ({companies.length})</h2>
        {canEdit && (
          <form onSubmit={handleAddCompany} className="fk-panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <input className="fk-input" placeholder="Nama perusahaan" value={cName} onChange={(e) => setCName(e.target.value)} required />
            <input className="fk-input" placeholder="Domain (brand.co.id)" value={cDomain} onChange={(e) => setCDomain(e.target.value)} />
            <input className="fk-input" placeholder="Industri" value={cIndustry} onChange={(e) => setCIndustry(e.target.value)} />
            <input className="fk-input" placeholder="https://brand.co.id" value={cWebsite} onChange={(e) => setCWebsite(e.target.value)} />
            <button type="submit" className="fk-btn fk-btn-primary">Tambah Perusahaan</button>
          </form>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {companies.map((c) => (
            <div key={c.id} className="fk-panel space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{c.name}</h3>
                  <p className="text-xs text-[var(--text-subtle)]">{c.domain || c.industry || "Tanpa domain"}</p>
                </div>
                <span className="fk-badge text-xs">{c.contact_count || 0} kontak</span>
              </div>
              <div className="flex gap-4 text-xs text-[var(--text-muted)]">
                <span>Pipeline: {formatIdr(c.open_pipeline_value)}</span>
                <span>Won: {formatIdr(c.won_revenue)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-semibold">Katalog Produk & Layanan ({catalog.length})</h2>
        {canEdit && (
          <form onSubmit={handleAddCatalog} className="fk-panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
            <input className="fk-input" placeholder="Nama produk / layanan" value={iName} onChange={(e) => setIName(e.target.value)} required />
            <input className="fk-input" placeholder="Kategori" value={iCat} onChange={(e) => setICat(e.target.value)} />
            <input type="number" min="0" className="fk-input" placeholder="Harga (Rp)" value={iPrice} onChange={(e) => setIPrice(e.target.value)} required />
            <input className="fk-input" placeholder="Deskripsi singkat" value={iDesc} onChange={(e) => setIDesc(e.target.value)} />
            <button type="submit" className="fk-btn fk-btn-primary">Simpan Item</button>
          </form>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          {catalog.map((item) => (
            <div key={item.id} className="fk-panel space-y-1.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{item.name}</h3>
                {item.category && <span className="fk-badge text-xs">{item.category}</span>}
              </div>
              <p className="font-[family-name:var(--font-display)] text-lg font-bold tabular-nums">
                {formatIdr(item.price, item.currency)}
              </p>
              {item.description && <p className="text-xs text-[var(--text-muted)]">{item.description}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
