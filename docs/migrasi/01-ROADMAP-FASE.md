# Roadmap Migrasi Bertahap Flowkestra (Fase 0 – Fase 5)

Seluruh isi repo sumber `joshhh22/flowkestra` (`921` file kode, `425.251` baris, **`134` tabel eksplisit** + `authTables`, `315` file halaman TSX, `3` sidecar) dimigrasi bertahap dalam **6 fase** agar lomba tetap aman dan tidak ada satu fitur pun yang hilang.

## Ringkasan Fase

| Fase | Waktu & Repo Target | Fokus Utama | Sumber Skema `flowkestra` | Infrastruktur Tambahan |
| :--- | :--- | :--- | :--- | :--- |
| **Fase 0** *(Lomba MVP)* | **Sekarang – 3 Jan 2027** *(kunci fitur)* / kumpul 6 Jan 2027 — `YantUgli/flowkestra-ai` + `YantUgli/flowkestra-docs` | Produk lomba 18 tabel PostgreSQL: Profil, Brief berversi, Persetujuan Owner, Caption, Pesan WA manual, Evaluasi, Pemeriksa kode `P-01`–`P-08`, plus adaptasi ringan (pertanyaan berpilihan, antrean keputusan, peta campaign, opsional halaman promo & pelajaran campaign). | Referensi konsep saja (bukan migrasi 134 tabel). Lihat `03-FASE-0-LOMBA-SYNC.md`. | Tetap Next.js + FastAPI + Neon + Vercel. |
| **Fase 1** *(Fondasi, Auth, Memori/RAG & Governance)* | **Pasca-lomba** *(Minggu 1–3)* — `flowkestra-v2` | Fondasi multi-tenant, autentikasi, workspace/anggota, aturan perusahaan, SOP, Company Vault + RAG + Memory lifecycle, audit Decision Lineage, Competency Checks, notifikasi. | `schema.ts` (`users` + auth), `workspaces.ts` (3), `settings.ts` (2), `rules.ts` (1), `knowledge.ts` (8), `sops.ts` (1), `governance.ts` (2), `notifications.ts` (1) → **19 tabel** | **`pgvector`** di PostgreSQL + **Object Storage** (S3 / Cloudflare R2 / Vercel Blob) pengganti `_storage`. |
| **Fase 2** *(Campaign, Strategy Room & Content/Document Studio)* | **Minggu 4–6** — `flowkestra-v2` | Campaign funnel, master brief & templates, Strategy Room (templates, sessions, reports, references), Foundation Cards, Growth Checklist, Social Studio & Kalender, Landing Page Builder (Canva/HTML + versi/publish), Brand Kit, Document Studio, Approval Queue, Discovery. **Tetap terhubung ke pemeriksa kode `P-01`–`P-08`.** | `marketing.ts` (18), `blueprints.ts` (1), `documents.ts` (4), `discovery.ts` (1) → **24 tabel** | PDF export/rendering & sanitasi HTML/SVG. |
| **Fase 3** *(CRM, Lead Capture, Booking, Chatbot & Support)* | **Minggu 7–9** — `flowkestra-v2` | CRM inti (Pipelines, Companies, Contacts 360°, Conversations, Messages, Quick Replies, Tasks, Settings, Stage Suggestions, Catalog, Booking/Calendar, Lead Forms, Quote Calculator, WA Rotator Links, Chatbot Widgets, Support Tickets), plus seluruh **8 halaman publik**. | `crm.ts` bagian inti (20 tabel; 8 tabel queue/automation/broadcast/template di Fase 4), `support.ts` (2) → **22 tabel** | Endpoint publik untuk form, rotator, booking, chatbot widget, landing page. |
| **Fase 4** *(Omnichannel WhatsApp, Background Worker & Otomatisasi)* | **Minggu 10–12** — `flowkestra-v2` | Official Meta Cloud API / Coexistence, Multi-line channels, Internal Groups, Chat Insights, 1-Tap Approvals, Template Sync, Interactive Presets, Broadcast Queue & Follow-up Sequences, CRM Automations, Workspace Connections/OAuth/Back-Office Sync, Agent Triggers. | `channels.ts` (6), `crm.ts` bagian async/WA (8: `crmBroadcasts`, `crmBroadcastRecipients`, `crmInteractivePresets`, `crmTemplates`, `crmAutomations`, `crmAutomationRuns`, `crmWhatsappOutbox`, `crmSequenceEnrollments`), `connections.ts` (3), `triggers.ts` (2) → **19 tabel** | **Redis + ARQ/Celery** (worker 24/7) pengganti `crons.ts` & `broadcast_worker.ts`. |
| **Fase 5** *(Multi-Agent Studio, Rooms, Meeting, SaaS Billing/Admin & Sidecars)* | **Minggu 13+** — `flowkestra-v2` | Agent Studio & Wizard, Assistant & Onboarding Progress, Rooms/Projects/Canvas/Facilitator, Lounge, Meeting Room multi-agent & Vault, Ontology & Auto-Improve, Page Context, Test Chat, Builder Gaps, Billing & Telemetry, **Portal Admin SaaS (`/admin`, 12 tabel `convex/saas/schema.ts`)**, `sidepanel`, plus 3 sidecar (`extension`, `browser-gateway`, opsional `whatsapp-gateway`). | `agents.ts` (4), `assistant.ts` (2), `rooms.ts` (13), `meeting.ts` (6), `ontology.ts` (4), `page_context.ts` (0 tabel — validator), `test_chat.ts` (2), `builder_gaps.ts` (1), `billing.ts` (6), `saas/schema.ts` (12) → **50 tabel** | Server terpisah untuk headless browser (`browser-gateway`) & opsional `whatsapp-gateway` (Go + `whatsmeow` / Node Baileys). |

> **Verifikasi total tabel eksplisit:** `19 (F1) + 24 (F2) + 22 (F3) + 19 (F4) + 50 (F5) = 134 tabel` (di luar `authTables` bawaan `@convex-dev/auth/server`).

## Panduan Translasi Arsitektur (`Convex` → `Next.js + FastAPI + PostgreSQL`)

| Komponen Asli di `flowkestra` (Convex) | Padanan Target di `flowkestra-v2` |
| :--- | :--- |
| `defineTable(...)` + `.index(...)` | Model SQLAlchemy + migrasi Alembic + `INDEX` / `UNIQUE` di PostgreSQL |
| `authTables` (`@convex-dev/auth`) | Tabel auth PostgreSQL (JWT / HttpOnly session + OAuth + verifikasi email) |
| `useQuery` realtime | FastAPI REST + TanStack Query (polling/invalidation) + SSE/WebSocket untuk chat & run streaming |
| `useMutation` / `useAction` | Endpoint FastAPI `POST/PATCH/DELETE` dengan validasi Pydantic + dependency auth/tenant |
| `v.id("table")` | `UUID` (atau `BIGSERIAL`) + `FOREIGN KEY` di PostgreSQL |
| `vectorIndex` (1536 dim) | `pgvector` kolom `vector(1536)` + indeks HNSW/IVFFlat |
| `searchIndex` | PostgreSQL `tsvector` + GIN index (full-text search) |
| Convex `_storage` | S3 / Cloudflare R2 / Vercel Blob (presigned upload/download URL) |
| `convex/crons.ts` & `broadcast_worker.ts` | Redis + ARQ / Celery worker terjadwal (terpisah dari Vercel serverless) |
| `convex/http.ts` webhooks | Router FastAPI `/webhooks/*` dengan HMAC / timing-safe secret check |
| `stream_run.ts` | FastAPI `StreamingResponse` (`text/event-stream`) dibaca via `fetch` |
| `convex/lib/*` (pure TypeScript) | Porting ke `backend/app/domain/*` (Python) atau tetap di `frontend/src/lib/*` untuk logika UI murni |
| `browser-gateway/index.mjs` | Pertahankan sebagai sidecar terpisah (Node/Playwright) dipanggil backend via secret header |
| `whatsapp-gateway/index.mjs` | Opsional (Fase 5): pertahankan kontrak HTTP port `3215` atau migrasi ke Go + `whatsmeow` |
| `extension/` + `src/sidepanel/` | Tetap Chrome MV3 Extension, ubah API bridge dari Convex ke FastAPI REST |

## Prinsip yang Tetap Dipertahankan dari `flowkestra-ai`

Di atas 100% fitur asli `flowkestra`, migrasi `flowkestra-v2` tetap menjaga keunggulan dari repo lomba:
- **Angka dari kode, kata dari AI** (harga, diskon, segmen, dan status target dihitung deterministik di backend).
- **Pemeriksaan penawaran `P-01` s.d. `P-08`** untuk semua aset yang keluar ke pelanggan.
- **Human-in-the-loop** default pada aksi berisiko eksternal (persetujuan, publish, pengiriman broadcast, dan perubahan brief aktif).
