# Selesai Fase 3: CRM Pipeline, Lead Capture, Catalog, Booking, Chatbot & Support

Tanggal: 2027-01-01
Repo: `C:\Users\josh\.gemini\antigravity\scratch\flowkestra-v2` (cabang `main`, commit lokal saja)

## Ringkasan Pencapaian

- **Database:** Menambahkan `backend/app/db/models_fase3.py` berisi **22 tabel** (20 tabel `crm.ts` + 2 tabel `support.ts`). Total metadata SQLAlchemy sekarang **68 tabel** (`65/134` tabel eksplisit + `3` tabel auth).
- **Alembic:** Migrasi inkremental `16c7e2d3d6b2_fase3_crm_capture_booking_chatbot_.py` diuji `upgrade head` -> `downgrade 2bd5246a9122` -> `upgrade head` dengan exit code `0`.
- **Domain Murni (`backend/app/domain/`):**
  - `crm_shared.py`: normalisasi telepon/JID, opt-out/opt-in, tag terpadu, validasi custom field, normalisasi perusahaan & penolakan domain email gratis/privat.
  - `crm_form_calc.py`: kalkulator quote deterministik (`basePrice`, `per_unit`, `fixed_option`, `multiplier`, rentang estimasi) dan sanitasi HTML/CSS.
  - `crm_tickets.py`: nomor tiket `TK-1001+`, SLA berdasarkan prioritas, klasifikasi pesan inbound EN/ID (refund/billing/komplain -> eskalasi manusia), dan helper markdown log support.
  - `crm_rotator_booking.py`: slug cleaner, operator picker (`round_robin`/`sequential`/`random`), builder `wa.me`, dan generator slot booking per tanggal.
- **Router FastAPI (`backend/app/api/routers/`):** `crm_core.py`, `crm_capture.py`, `crm_bookings_chatbots.py`, `crm_tickets_support.py`, serta perluasan `stats` di `workspaces.py`.
- **Frontend Next.js 16:**
  - `/w/[workspaceId]/sales` dengan 6 tab modular (`PipelineContactsTab`, `CompaniesCatalogTab`, `FormsRotatorsTab`, `BookingsTab`, `ChatbotsTab`, `TicketsSupportTab`).
  - 4 halaman publik baru: `/f/[slug]`, `/wa/[slug]`, `/book/[slug]`, `/chat/[slug]`.
  - Link sidebar `Sales & Ops CRM`, kartu studio baru, dan 4 tile metrik + banner tiket eskalasi di Overview (`/w/[workspaceId]`).

## Bukti Verifikasi

- **Pytest:** `22 passed, 1 warning in 4.24s` (termasuk assert `len(Base.metadata.tables) == 68`).
- **Frontend gates:** `tsc --noEmit` exit `0`, `eslint` exit `0` (0 error, 0 warning), `next build` exit `0` (16 rute).
- **Anti-slop scan:** `EM_DASH_HITS=0`, `BUZZWORD_HITS=0`.
- **Live E2E Browser QA (`5c8a81e7-d072-499b-88f5-5ab929cf4832`):**
  - Origins terverifikasi host: `http://localhost:3020` (`blocked_origins: none`).
  - Register, Overview, Contact + stage Won + Contact 360 + task, auto-company `PT Kopi Nusantara` (`Won: Rp 5.000.000`), katalog `Paket Mesin Espresso` (`Rp 12.500.000`), Lead Form `/f/promo-kopi` (live quote `Rp 450.000 - Rp 550.000` + consent UU PDP), WA Rotator `/wa/cs-kopi` (round-robin Rina -> Budi dengan tautan `wa.me`), Booking `/book/demo-kopi` (`Booking Terkonfirmasi`), Chatbot `/chat/tanya-kopi` (auto-eskalasi `TK-1001`), Resolve tiket, Log Feedback + Arsip (`1 entri`).
  - Dark mode (`data-theme="dark"`) kontras tajam; viewport mobile `390x844` tanpa horizontal overflow halaman (`scrollWidth <= innerWidth`).
  - Screenshot: `browser_evidence/5c8a81e7-d072-499b-88f5-5ab929cf4832/final_step_51.png`.
  - Console errors: `0`; CORS errors: `0`; unexpected 4xx/5xx: `0`.

## Sisa Berikutnya

- **Fase 4:** Omnichannel Inbox, Broadcasts, Templates, Outbox, Automations, Channels, Connections, Triggers, dan cron/worker (19 tabel).
- **Fase 5:** Agents, Rooms, Meetings, Ontology, Test Chat, Billing, SaaS Super Admin Portal, dan Extension (50 tabel).
