"use client";

import React, { useEffect, useState } from "react";
import { api, ApiError, type BrandKitRow, type BusinessDocumentRow } from "@/lib/api";

export function DocumentsStudioTab({
  workspaceId,
  canEdit,
  onSubmittedApproval,
}: {
  workspaceId: string;
  canEdit: boolean;
  onSubmittedApproval: () => void;
}) {
  const [brandKit, setBrandKit] = useState<BrandKitRow | null>(null);
  const [docs, setDocs] = useState<BusinessDocumentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [companyName, setCompanyName] = useState("");
  const [accentColor, setAccentColor] = useState("#2563eb");
  const [bankDetails, setBankDetails] = useState("");
  const [savingKit, setSavingKit] = useState(false);

  const [kind, setKind] = useState<"quotation" | "invoice" | "letter" | "proposal">("quotation");
  const [customerName, setCustomerName] = useState("");
  const [title, setTitle] = useState("");
  const [itemName, setItemName] = useState("");
  const [itemQty, setItemQty] = useState("1");
  const [itemPrice, setItemPrice] = useState("500000");
  const [discount, setDiscount] = useState("0");
  const [taxRate, setTaxRate] = useState("11");
  const [savingDoc, setSavingDoc] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.creative.getBrandKit(workspaceId),
      api.creative.listDocuments(workspaceId),
    ])
      .then(([bk, d]) => {
        if (!active) return;
        setBrandKit(bk);
        setCompanyName(bk.company_name || "");
        setAccentColor(bk.accent_color || "#2563eb");
        setBankDetails(bk.bank_details || "");
        setDocs(d);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat dokumen bisnis.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleSaveKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSavingKit(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await api.creative.saveBrandKit(workspaceId, {
        company_name: companyName.trim(),
        accent_color: accentColor,
        bank_details: bankDetails.trim() || null,
      });
      setBrandKit(saved);
      setNotice("Brand Kit disimpan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menyimpan Brand Kit.");
    } finally {
      setSavingKit(false);
    }
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !title.trim() || !itemName.trim()) return;
    setSavingDoc(true);
    setError(null);
    setNotice(null);
    try {
      const created = await api.creative.createDocument(workspaceId, {
        kind,
        customer_name: customerName.trim(),
        title: title.trim(),
        items: [
          {
            name: itemName.trim(),
            qty: Number(itemQty) || 1,
            unit_price: Number(itemPrice) || 0,
          },
        ],
        discount: Number(discount) || 0,
        tax_rate: Number(taxRate) || 0,
        currency: "IDR",
      });
      setDocs((prev) => [created, ...prev]);
      setCustomerName("");
      setTitle("");
      setItemName("");
      setNotice(`Dokumen ${created.doc_number} dibuat dengan total ${created.total_formatted}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat dokumen.");
    } finally {
      setSavingDoc(false);
    }
  };

  const handleSubmitApproval = async (id: string) => {
    setError(null);
    try {
      await api.creative.submitDocumentApproval(id);
      setDocs((prev) => prev.map((d) => (d.id === id ? { ...d, status: "waiting_approval" } : d)));
      setNotice("Dokumen diajukan ke Approval Queue.");
      onSubmittedApproval();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengajukan persetujuan.");
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      await api.creative.deleteDocument(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus dokumen.");
    }
  };

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p className="fk-alert fk-alert-success">{notice}</p>}
      {loading && <p className="text-sm text-[var(--text-muted)]">Memuat Brand Kit & dokumen...</p>}

      <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Brand Kit</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Identitas perusahaan untuk quotation, invoice, dan proposal.
            </p>
          </div>
          <form onSubmit={handleSaveKit} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="bk-name" className="block text-sm font-medium">
                Nama perusahaan
              </label>
              <input
                id="bk-name"
                className="fk-input"
                placeholder={brandKit?.company_name || "Nama resmi usaha"}
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="bk-accent" className="block text-sm font-medium">
                Warna aksen (hex)
              </label>
              <input
                id="bk-accent"
                className="fk-input font-mono text-sm"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="bk-bank" className="block text-sm font-medium">
                Detail rekening pembayaran
              </label>
              <textarea
                id="bk-bank"
                className="fk-textarea min-h-[72px] text-sm"
                placeholder="BCA 1234567890 a/n Perusahaan"
                value={bankDetails}
                onChange={(e) => setBankDetails(e.target.value)}
                disabled={!canEdit}
              />
            </div>
            <button type="submit" disabled={!canEdit || savingKit} className="fk-btn fk-btn-secondary">
              {savingKit ? "Menyimpan..." : "Simpan Brand Kit"}
            </button>
          </form>
        </section>

        <section className="fk-panel space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold">Buat Dokumen Bisnis</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Subtotal, diskon, pajak, dan total dihitung deterministik oleh server.
            </p>
          </div>
          <form onSubmit={handleCreateDoc} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="doc-kind" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Jenis
                </label>
                <select
                  id="doc-kind"
                  className="fk-select text-sm"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as "quotation" | "invoice" | "letter" | "proposal")}
                  disabled={!canEdit}
                >
                  <option value="quotation">quotation</option>
                  <option value="invoice">invoice</option>
                  <option value="proposal">proposal</option>
                  <option value="letter">letter</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="doc-cust" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Nama pelanggan
                </label>
                <input
                  id="doc-cust"
                  className="fk-input text-sm"
                  placeholder="Contoh: PT Maju Bersama"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  disabled={!canEdit}
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="doc-title-b" className="block text-sm font-medium">
                Judul dokumen
              </label>
              <input
                id="doc-title-b"
                className="fk-input"
                placeholder="Contoh: Penawaran Paket Bulanan"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-[1.4fr_0.5fr_0.9fr]">
              <div className="space-y-1">
                <label htmlFor="doc-item" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Item
                </label>
                <input
                  id="doc-item"
                  className="fk-input text-sm"
                  placeholder="Paket Langganan"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  disabled={!canEdit}
                  required
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="doc-qty" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Qty
                </label>
                <input
                  id="doc-qty"
                  type="number"
                  min="1"
                  className="fk-input font-mono text-sm"
                  value={itemQty}
                  onChange={(e) => setItemQty(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="doc-price" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Harga satuan (IDR)
                </label>
                <input
                  id="doc-price"
                  type="number"
                  min="0"
                  className="fk-input font-mono text-sm"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="doc-disc" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Diskon (IDR)
                </label>
                <input
                  id="doc-disc"
                  type="number"
                  min="0"
                  className="fk-input font-mono text-sm"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="doc-tax" className="block text-xs font-semibold text-[var(--text-subtle)]">
                  Pajak (%)
                </label>
                <input
                  id="doc-tax"
                  type="number"
                  min="0"
                  max="100"
                  className="fk-input font-mono text-sm"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  disabled={!canEdit}
                />
              </div>
            </div>

            <button type="submit" disabled={!canEdit || savingDoc} className="fk-btn fk-btn-primary">
              {savingDoc ? "Menghitung..." : "Buat Dokumen"}
            </button>
          </form>
        </section>
      </div>

      <section className="fk-panel space-y-3 p-5">
        <h2 className="text-lg font-semibold">Ledger Dokumen ({docs.length})</h2>
        {docs.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada dokumen bisnis dibuat.</p>
        ) : (
          <div className="fk-table-wrap">
            <table className="fk-table">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Judul & Pelanggan</th>
                  <th>Total</th>
                  <th>Status</th>
                  {canEdit && <th className="text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className="font-mono text-xs font-semibold">{d.doc_number}</td>
                    <td>
                      <p className="font-semibold">{d.title}</p>
                      <p className="text-xs text-[var(--text-subtle)]">{d.customer_name}</p>
                    </td>
                    <td className="font-mono text-xs font-semibold">{d.total_formatted}</td>
                    <td>
                      <span
                        className={`fk-badge ${
                          d.status === "sent" || d.status === "paid"
                            ? "fk-badge-active"
                            : d.status === "rejected"
                              ? "fk-badge-danger"
                              : "fk-badge-warning"
                        }`}
                      >
                        {d.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="text-right">
                        <div className="inline-flex flex-wrap justify-end gap-2">
                          {d.status === "draft" && (
                            <button
                              type="button"
                              onClick={() => void handleSubmitApproval(d.id)}
                              className="fk-btn fk-btn-secondary fk-btn-sm"
                            >
                              Ajukan Approval
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteDoc(d.id)}
                            className="fk-btn fk-btn-danger fk-btn-sm"
                          >
                            Hapus
                          </button>
                        </div>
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
