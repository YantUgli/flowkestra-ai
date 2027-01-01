# Aturan Agen AI — Flowkestra v2

Folder ini (`flowkestra-v2`) adalah workspace **migrasi bertahap 100% parity** dari repo sumber [`joshhh22/flowkestra`](file:///c:/Users/josh/.gemini/antigravity/scratch/flowkestra) (Convex + Vite/React + 2 gateway + Chrome Extension) ke stack **Next.js + FastAPI + PostgreSQL (Neon)**.

> **Penting:** Folder ini **bukan** repo publik lomba `YantUgli/flowkestra-ai`. Jangan pernah menyalin `AGENTS.md`, `docs/migrasi/`, atau log sesi ke `YantUgli/flowkestra-ai` (mengikuti aturan `YantUgli/flowkestra-docs/AGENTS.md`).

## Protokol Wajib Setiap Sesi

1. **Baca memori sebelum melakukan apa pun:**
   - `docs/migrasi/00-ATURAN-MEMORI.md`
   - `docs/migrasi/01-ROADMAP-FASE.md`
   - Log terbaru `docs/migrasi/sesi/*-selesai-*.md`
   - Jika sedang mengerjakan lomba (sampai 6 Jan 2027), baca juga `docs/migrasi/03-FASE-0-LOMBA-SYNC.md`.
2. **Wajib cek repo sumber langsung sebelum coding modul apa pun:**
   - Inspeksi file skema, backend logic, validator, dan komponen UI asli di `C:\Users\josh\.gemini\antigravity\scratch\flowkestra`.
   - Jangan menebak nama kolom, enum, status, validasi, atau perilaku fitur dari ingatan.
3. **Buat log mulai sebelum mengedit kode/dokumen migrasi:**
   - Buat `docs/migrasi/sesi/YYYY-MM-DD-mulai-<topik>.md` menggunakan template di `docs/migrasi/00-ATURAN-MEMORI.md`.
4. **Verifikasi 100% parity & jalankan tes:**
   - Cocokkan tabel, kolom, indeks, enum, validasi, hak akses, dan layar UI dengan repo sumber.
   - Jalankan typecheck, lint, test, dan build yang relevan sebelum menyatakan selesai.
5. **Tutup sesi dengan memperbarui memori:**
   - Perbarui status item & scoreboard di `docs/migrasi/02-PARITY-INVENTORY.md`.
   - Buat `docs/migrasi/sesi/YYYY-MM-DD-selesai-<topik>.md` dengan hasil nyata, gap tersisa, dan langkah sesi berikutnya.

## Larangan

- Jangan mengubah atau menimpa isi repo sumber `C:\Users\josh\.gemini\antigravity\scratch\flowkestra` tanpa izin eksplisit developer.
- Jangan menaruh catatan memori AI, rencana, atau file sementara di repo publik lomba `YantUgli/flowkestra-ai`.
- Jangan menandai item `[x]` di `02-PARITY-INVENTORY.md` sebelum schema, logic, UI, dan verifikasi tesnya benar-benar selesai dan dijalankan.
- Jangan mengganti atau menghapus lisensi pihak lain tanpa hak dan konfirmasi langsung dari pemegang hak cipta.
- Jangan mengarang hasil tes, hasil migrasi, atau status deploy.
