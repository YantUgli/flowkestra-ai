# Aturan Memori & Protokol Sesi Migrasi

Dokumen ini memastikan **tidak ada satu pun fitur yang lupa, berubah, atau terlewat** di lintas sesi chat AI ketika memigrasikan `joshhh22/flowkestra` ke stack `Next.js + FastAPI + PostgreSQL`.

## 1. Alur Wajib Setiap Sesi

```text
[1] Baca memori & log selesai terakhir
        ↓
[2] Inspeksi file asli di C:\Users\josh\.gemini\antigravity\scratch\flowkestra
        ↓
[3] Buat file docs/migrasi/sesi/YYYY-MM-DD-mulai-<topik>.md
        ↓
[4] Kerjakan migrasi + cek parity 1:1 + jalankan tes
        ↓
[5] Update status & scoreboard di 02-PARITY-INVENTORY.md
        ↓
[6] Buat file docs/migrasi/sesi/YYYY-MM-DD-selesai-<topik>.md
```

## 2. Aturan Cek Parity 100%

Sebelum menandai satu modul/tabel sebagai **`[x]`** di `02-PARITY-INVENTORY.md`, AI **wajib** mencocokkan langsung ke file sumber di `C:\Users\josh\.gemini\antigravity\scratch\flowkestra` pada 5 lapisan berikut:

1. **Skema Data:** Semua kolom, tipe data, field opsional/nullable, nilai enum/union, default, dan indeks/constraint unik harus sama padanannya di PostgreSQL (SQLAlchemy + migrasi Alembic) dan Pydantic.
2. **Logika Bisnis & Validasi:** Aturan domain, perhitungan, batas kuota, dedup, sanitizer, dan error handling dari `convex/` dan `convex/lib/` tidak boleh dipangkas diam-diam.
3. **API & Alur Realtime:** Seluruh query/mutation/action/webhook/cron yang relevan terpetakan ke endpoint FastAPI REST, SSE streaming, atau worker job (lihat tabel translasi di `01-ROADMAP-FASE.md`).
4. **Antarmuka UI (Frontend):** Halaman, tab, dialog, drawer, filter, empty/loading/error state, dan alur tombol di `src/pages/` serta `src/saas/` tersedia utuh di Next.js.
5. **Keamanan, Izin & Tes:** Tenant isolation (`workspace_id`), pemeriksaan peran di server, redaksi secret, SSRF/XSS sanitization, dan unit/integration test lulus dijalankan.

### Arti Status di `02-PARITY-INVENTORY.md`

- `[ ]` **Belum:** belum dimulai di target Next.js/FastAPI/PostgreSQL.
- `[~]` **Parsial:** sebagian sudah dimigrasi (atau baru konsep/skema), **belum** 100% parity. Wajib tulis kekurangannya di kolom/catatan.
- `[x]` **Selesai (100% Parity):** kelima lapisan di atas sudah diverifikasi terhadap file sumber dan lulus tes.

## 3. Template Log Mulai (`YYYY-MM-DD-mulai-<topik>.md`)

```markdown
# Mulai Sesi: <Topik / Fase>

- **Tanggal:** YYYY-MM-DD HH:MM WIB
- **Fase:** Fase X
- **Repo Target:** `flowkestra-v2` (atau `YantUgli/flowkestra-ai` khusus Fase 0)
- **Basis Log Selesai Terakhir:** `docs/migrasi/sesi/<nama-file>.md`

## Target Sesi Ini
- [ ] Target 1
- [ ] Target 2

## File Sumber `flowkestra` yang Dicek
- `convex/schema/<file>.ts`
- `convex/<file>.ts`
- `src/pages/<path>`

## Catatan Risiko / Keputusan Terbuka
- ...
```

## 4. Template Log Selesai (`YYYY-MM-DD-selesai-<topik>.md`)

```markdown
# Selesai Sesi: <Topik / Fase>

- **Tanggal:** YYYY-MM-DD HH:MM WIB
- **Fase:** Fase X
- **Repo Target:** `flowkestra-v2` (atau `YantUgli/flowkestra-ai` khusus Fase 0)

## Yang Selesai
- ...

## Hasil Verifikasi Parity & Tes
- Parity dicek ke: `<path sumber>`
- Perintah dijalankan & hasil nyata:
  - `<command>` -> `<exit status / ringkasan>`

## Gap / Belum Selesai
- ...

## Status Inventory Terakhir
- Tabel eksplisit `[x]`: X / 134
- Grup halaman & UI `[x]`: X / 16
- Sidecar `[x]`: X / 3

## Langkah Berikutnya (Sesi Selanjutnya)
1. ...
2. ...
```

## 5. Prompt Starter untuk Sesi Baru

```text
Baca AGENTS.md, docs/migrasi/00-ATURAN-MEMORI.md, docs/migrasi/01-ROADMAP-FASE.md, dan log selesai terbaru di docs/migrasi/sesi/.
Hari ini kita lanjut <Fase X / nama modul>.
Wajib cek langsung file sumber di C:\Users\josh\.gemini\antigravity\scratch\flowkestra, buat file mulai di docs/migrasi/sesi/ dulu, lalu kerjakan sampai terverifikasi dan tutup dengan update 02-PARITY-INVENTORY.md serta file selesai.
```
