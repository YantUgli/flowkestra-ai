# Flowkestra v2 — Migrasi Penuh (Next.js + FastAPI + PostgreSQL)

Workspace ini disiapkan sebagai **rumah migrasi penuh (Fase 1–5)** beserta **sistem memori persisten AI** agar seluruh fitur dari repo asli `joshhh22/flowkestra` (*GROWTH AGENT*) dapat dipindahkan bertahap dengan **100% parity** ke stack `Next.js + FastAPI + PostgreSQL (Neon)` tanpa menabrak kode lomba Tech League 2026.

## Peta 4 Repositori

| Repo | Status | Fungsi | Aturan |
| :--- | :--- | :--- | :--- |
| `YantUgli/flowkestra-ai` | Publik *(dinilai juri)* | Kode **Fase 0 (MVP Lomba Tech League 2026)** — Next.js + FastAPI + PostgreSQL (18 tabel) | **Hanya kode & kontrak.** Dilarang menaruh file memori/catatan AI di sini. Push lewat branch + PR, jangan langsung ke `main`. |
| `YantUgli/flowkestra-docs` | Privat *(tim lomba)* | Dokumentasi, keputusan, & catatan tim **Fase 0 (Lomba)** | Catatan Frontend ditaruh di `peran/frontend/catatan/`. |
| `joshhh22/flowkestra` | Privat *(sumber asli)* | Acuan (*source of truth*) seluruh fitur asli Convex/Vite (`921` file, `425.251` baris, `134` tabel eksplisit + `authTables`, `3` sidecar) | **Read-only sebagai referensi parity.** Jangan ditimpa selama migrasi. |
| `flowkestra-v2` *(folder ini)* | Privat *(rencana repo baru)* | Migrasi penuh **Fase 1–5** + memori persisten AI (`docs/migrasi/`) | Pisah total dari repo lomba agar fitur pasca-lomba aman dan tidak terikat kunci 6 Jan 2027. |

## Stack Target

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend:** FastAPI, Pydantic, SQLAlchemy, Alembic
- **Database:** PostgreSQL di Neon (+ `pgvector` mulai Fase 1)
- **Object Storage:** S3 / Cloudflare R2 / Vercel Blob (pengganti Convex `_storage`, mulai Fase 1)
- **Background Worker & Queue:** Redis + ARQ/Celery (pengganti `crons.ts` & `broadcast_worker.ts`, mulai Fase 4)
- **Hosting:** Vercel (Frontend & API ringan) + Railway/Fly.io (Worker/Gateway persistent bila dibutuhkan di Fase 4–5)

## Struktur Docs Memori

```text
flowkestra-v2/
├── AGENTS.md
├── README.md
└── docs/migrasi/
    ├── 00-ATURAN-MEMORI.md       # Protokol wajib awal/akhir sesi + template .md
    ├── 01-ROADMAP-FASE.md        # Peta Fase 0–5 & panduan translasi Convex -> FastAPI/PG
    ├── 02-PARITY-INVENTORY.md    # Checklist 1-per-1 seluruh 134 tabel eksplisit, UI, & sidecar
    ├── 03-FASE-0-LOMBA-SYNC.md   # Tracker operasional lomba Tech League 2026 (s.d. 6 Jan 2027)
    └── sesi/
        ├── 2026-12-31-mulai-inisiasi-migrasi.md
        └── 2026-12-31-selesai-inisiasi-migrasi.md
```

## Prompt Cepat untuk Sesi Chat Baru

Tempel kalimat berikut saat membuka chat baru di folder ini:

```text
Baca AGENTS.md, docs/migrasi/00-ATURAN-MEMORI.md, docs/migrasi/01-ROADMAP-FASE.md, dan log selesai terbaru di docs/migrasi/sesi/. Cek langsung repo sumber C:\Users\josh\.gemini\antigravity\scratch\flowkestra untuk modul yang akan dikerjakan, buat file mulai di docs/migrasi/sesi/ dulu, lalu kerjakan sesuai fase dan tutup dengan update 02-PARITY-INVENTORY.md + file selesai.
```
