"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { api, ApiError, type CrmBookingPageRow, type CrmBookingRow } from "@/lib/api";

export function BookingsTab({ workspaceId, canEdit }: { workspaceId: string; canEdit: boolean }) {
  const [pages, setPages] = useState<CrmBookingPageRow[]>([]);
  const [bookings, setBookings] = useState<CrmBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [duration, setDuration] = useState("60");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");

  const reload = async () => {
    const [p, b] = await Promise.all([
      api.crm.listBookingPages(workspaceId),
      api.crm.listBookings(workspaceId),
    ]);
    setPages(p);
    setBookings(b);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.crm.listBookingPages(workspaceId), api.crm.listBookings(workspaceId)])
      .then(([p, b]) => {
        if (!active) return;
        setPages(p);
        setBookings(b);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Gagal memuat booking.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.crm.createBookingPage(workspaceId, {
        name: name.trim(),
        slug: slug.trim(),
        duration_minutes: Number(duration || 60),
        start_time: startTime,
        end_time: endTime,
        working_days: [0, 1, 2, 3, 4, 5, 6],
        location_type: "whatsapp_call",
      });
      setName("");
      setSlug("");
      await reload();
      setNotice("Halaman booking publik siap digunakan.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat halaman booking.");
    }
  };

  const handleUpdateBooking = async (id: string, payload: { status?: "confirmed" | "completed" | "cancelled"; checked_in?: boolean }) => {
    try {
      await api.crm.updateBooking(id, payload);
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memperbarui booking.");
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Memuat booking calendar...</p>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="fk-alert fk-alert-error">{error}</p>}
      {notice && <p role="status" className="fk-alert fk-alert-success">{notice}</p>}

      {canEdit && (
        <form onSubmit={handleCreatePage} className="fk-panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-6">
          <input className="fk-input" placeholder="Nama Layanan" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="fk-input" placeholder="Slug (demo-kopi)" value={slug} onChange={(e) => setSlug(e.target.value)} required />
          <input type="number" min="10" className="fk-input" placeholder="Durasi (mnt)" value={duration} onChange={(e) => setDuration(e.target.value)} />
          <input type="time" className="fk-input" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <input type="time" className="fk-input" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          <button type="submit" className="fk-btn fk-btn-primary">Buat Booking Link</button>
        </form>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {pages.map((p) => (
          <div key={p.id} className="fk-panel flex flex-col justify-between gap-3 p-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold">{p.name}</h3>
                <span className="fk-badge text-xs">{p.bookings_count} booking</span>
              </div>
              <p className="mt-1 font-mono text-xs text-[var(--text-subtle)]">
                /book/{p.slug} ({p.duration_minutes} mnt, {p.start_time}-{p.end_time})
              </p>
            </div>
            <Link href={`/book/${p.slug}`} className="fk-btn fk-btn-secondary fk-btn-sm self-start">
              Buka Halaman Booking
            </Link>
          </div>
        ))}
      </div>

      <section className="space-y-3 border-t border-[var(--border)] pt-6">
        <h2 className="text-lg font-semibold">Daftar Booking ({bookings.length})</h2>
        {bookings.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Belum ada jadwal booking masuk.</p>
        ) : (
          <div className="space-y-2">
            {bookings.map((b) => (
              <div key={b.id} className="fk-panel flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold">{b.customer_name} ({b.booking_page_name || "Sesi"})</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {b.start_at.slice(0, 16).replace("T", " ")} UTC | {b.customer_phone || b.customer_email || "-"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="fk-badge text-xs">{b.status}</span>
                  {canEdit && b.status === "confirmed" && (
                    <>
                      <button type="button" onClick={() => void handleUpdateBooking(b.id, { checked_in: !b.checked_in })} className="fk-btn fk-btn-secondary fk-btn-sm">
                        {b.checked_in ? "Checked-in" : "Check-in"}
                      </button>
                      <button type="button" onClick={() => void handleUpdateBooking(b.id, { status: "completed" })} className="fk-btn fk-btn-primary fk-btn-sm">
                        Selesai
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
