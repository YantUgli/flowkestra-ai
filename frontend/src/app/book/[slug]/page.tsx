"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  api,
  ApiError,
  type CrmBookingRow,
  type PublicBookingSlot,
  type PublicBookingView,
} from "@/lib/api";
import { BrandMark } from "@/components/Icons";

export default function PublicBookingPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [view, setView] = useState<PublicBookingView | null>(null);
  const [date, setDate] = useState("2027-01-04");
  const [selectedSlot, setSelectedSlot] = useState<PublicBookingSlot | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmation, setConfirmation] = useState<CrmBookingRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    api.publicViews
      .getBookingPage(slug, date)
      .then((data) => {
        if (!active) return;
        setView(data);
        setSelectedSlot(null);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Halaman booking tidak tersedia.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, date]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) {
      setError("Pilih slot waktu terlebih dahulu.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.publicViews.submitBooking(slug, {
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim() || undefined,
        customer_email: customerEmail.trim() || undefined,
        start_at: selectedSlot.start_at,
        end_at: selectedSlot.end_at,
        calendar_slot_id: selectedSlot.calendar_slot_id,
        notes: notes.trim() || undefined,
      });
      setConfirmation(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat booking.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2">
          <BrandMark className="h-6 w-6" />
          <span className="font-[family-name:var(--font-display)] text-sm font-semibold">Flowkestra</span>
        </Link>
        <span className="fk-badge font-mono text-[11px]">/book/{slug}</span>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        {loading && <p className="text-sm text-[var(--text-muted)]">Memuat jadwal tersedia...</p>}

        {!loading && !view && (
          <section className="fk-panel p-6 text-center">
            <h1 className="text-xl font-bold">Halaman Booking Tidak Tersedia</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{error}</p>
          </section>
        )}

        {!loading && view && confirmation && (
          <section className="fk-panel space-y-3 p-6">
            <h1 className="text-xl font-bold">Booking Terkonfirmasi</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Terima kasih, <strong>{confirmation.customer_name}</strong>. Jadwal Anda pada{" "}
              <span className="font-mono">{confirmation.start_at.slice(0, 16).replace("T", " ")} UTC</span> sudah tercatat.
            </p>
            <span className="fk-badge text-xs">Status: {confirmation.status}</span>
          </section>
        )}

        {!loading && view && !confirmation && (
          <form onSubmit={handleBook} className="fk-panel space-y-5 p-6">
            <div>
              <h1 className="text-2xl font-bold">{view.page.title}</h1>
              <p className="text-sm text-[var(--text-muted)]">
                Durasi {view.page.duration_minutes} menit | {view.page.location_label || view.page.location_type}
              </p>
            </div>

            {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}

            <div className="space-y-1.5">
              <label htmlFor="book-date" className="block text-sm font-medium">Pilih Tanggal</label>
              <input
                id="book-date"
                type="date"
                className="fk-input max-w-xs"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Pilih Slot Waktu ({view.slots.filter((s) => s.available).length} tersedia)</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {view.slots.map((slot) => {
                  const isSelected = selectedSlot?.start_at === slot.start_at;
                  return (
                    <button
                      key={`${slot.start_at}-${slot.kind}`}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setSelectedSlot(slot)}
                      className={`min-h-[44px] rounded-[var(--radius-control)] border px-3 py-2 text-xs font-medium transition-colors ${
                        isSelected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          : slot.available
                            ? "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
                            : "cursor-not-allowed border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-subtle)] line-through"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="book-name" className="text-xs font-medium">Nama Anda *</label>
                <input id="book-name" className="fk-input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label htmlFor="book-phone" className="text-xs font-medium">WhatsApp</label>
                <input id="book-phone" className="fk-input" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="book-email" className="text-xs font-medium">Email</label>
                <input id="book-email" type="email" className="fk-input" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor="book-notes" className="text-xs font-medium">Catatan (opsional)</label>
                <textarea id="book-notes" className="fk-input min-h-[64px]" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
            </div>

            <button type="submit" disabled={busy || !selectedSlot} className="fk-btn fk-btn-primary w-full">
              {busy ? "Memproses..." : "Konfirmasi Booking"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
