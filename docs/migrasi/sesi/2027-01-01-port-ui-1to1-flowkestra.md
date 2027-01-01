# Sesi 2027-01-01: port UI 1:1 flowkestra (audit penuh & penyelesaian frontend)

## Tujuan
Memindahkan seluruh antarmuka `joshhh22/flowkestra` ke `frontend/` (Next.js 16) tanpa dependensi Convex, menyelesaikan seluruh mismatch adapter query, dan memastikan tidak ada halaman 404 atau layar error (`loading snag`) saat berpindah rute, tab, maupun section.

## Yang dikerjakan
- **Port 1:1 UI:** 649 file TS/TSX disalin apa adanya dari `joshhh22/flowkestra` (`src/pages` dipindahkan ke `src/views`).
- **Kelengkapan adapter `src/compat/rpc-dispatcher.ts`:**
  - Seluruh **167 panggilan `useQuery`** di frontend sekarang tertangani eksplisit (`Unhandled: 0`).
  - Menambahkan helper `asArray()` agar respons API berbentuk objek (`members`, `memories/company`) tidak memicu error `.map`/`.filter` dan meracuni cache dengan `null`.
  - Menambahkan helper `findAgentById()` serta melengkapi objek `defaultGiaAgent()` termasuk `traits.knowledgeBoundaries` dan `agents:getJobDescriptionSummary` (`health.pendingReviewCount`, `accessItems`, dll).
  - Memperbaiki 7 path FastAPI yang sebelumnya typo dan memicu HTTP 404:
    - `/users/me/settings`
    - `/workspaces/{id}/governance/checks`
    - `/workspaces/{id}/governance/privacy-export`
    - `/workspaces/{id}/checklist`
    - `/workspaces/{id}/recommendations`
    - `/workspaces/{id}/blueprints`
    - `/invites/{token}/preview`
    - `/workspaces/{id}/memories/personal` dan `/doc-templates`
  - Melengkapi bentuk data `members:list`, `members:getMyMembership`, `campaign_funnels:listFunnelCampaigns`, `channels:listWorkspaceChannels`, `whatsapp_insights:previewChatReportRange`, `billing:get`, `billing:getBillingProfile`, `saas/orders:getCustomerOverview`, `telemetry:getWorkspaceBillingProtectionSummary`, `social:listSocialWorkspaceData`, `strategy_sessions:getLauncherData`, `marketing_briefs:getLauncherData`, `crm_companies:listCompanies`, `foundations:*`, `builder_gaps:list`, `demo_mode:getWorkspaceDemoStatus`, `agent_analytics:getAnalytics`, `agent_files:listFiles`, dan `ontology:getKnowledgeGraph`.
- **Alias rute di `src/App.tsx`:** Menambahkan redirect bersih untuk `/auth`, `/dashboard`, `/w/:id/projects`, `/w/:id/vault`, `/w/:id/company`, `/w/:id/dashboard`, `/w/:id/team`, `/w/:id/channels`, `/w/:id/integrations`, dan `/w/:id/modules`.

## Verifikasi
- Audit statis: `Total unique useQuery calls: 167 Unhandled: 0`.
- Build produksi Next.js 16 (`npm.cmd run build`): exit `0`.
- Chrome headless terhadap build produksi di `http://localhost:3020` dengan FastAPI lokal `http://127.0.0.1:8010`:
  - **106 / 106 PASS, 0 FAIL** (`0` `loading snag`, `0` frontend `404`, `0` HTTP `404`/`500`).
  - Rincian yang diuji:
    - Rute publik & top-level: `/auth -> /login`, `/`, `/pricing`, `/diagnostic`, `/admin`, `/terms`, `/privacy`, `/data-deletion`.
    - 27 rute workspace & alias: `/`, `/rooms`, `/projects`, `/meeting`, `/meeting/live`, `/lounge`, `/marketing`, `/creative-social`, `/sales-ops`, `/back-office`, `/agents`, `/knowledge`, `/vault`, `/company`, `/dashboard`, `/sops`, `/rules`, `/governance`, `/members`, `/team`, `/channels`, `/integrations`, `/modules`, `/billing`, `/settings`, `/support`, `/account`.
    - Detail Agent & 8 section: `/agents/gia_<wsId>`, `/instructions`, `/triggers`, `/skills`, `/access`, `/guardrails`, `/analytics`, `/auto-improve`, `/more`.
    - 7 shelf Company Vault: `docs`, `guides`, `templates`, `rules`, `memory`, `active`, `graph`.
    - 8 tab Settings: `defaults`, `brand`, `team`, `channels`, `integrations`, `billing`, `modules`, `audits`.
    - 33 sub-tab interaktif di `/marketing` (termasuk `Campaigns`), `/creative-social`, `/sales-ops`, `/back-office`, dan `/rooms`.
    - 14 link sidebar workspace.

## Putaran Perbaikan Interaktif (Chat Panel Kanan, Notifikasi, Settings, Test Chat)
- Auto-heal cache `localStorage` lama lewat `normalizeAgent()` (`listWorkspaceAgents`, `findAgentById`) dan `normalizeRoomMessage()` (`rooms:listMessages`), sehingga data lama di browser pengguna tidak lagi memicu `Cannot read properties of undefined (reading 'trim')`.
- Memperbaiki format pesan `rooms:send` / `rooms:sendMessage` ke `senderType`, `senderName`, `senderColor`, `senderUserId`, `status`.
- Memperbaiki bentuk data `notifications:getUnreadCount` (`{ count }`), `notifications:listMine`, `action_inbox:getPendingCount` (`byKind`), `action_inbox:listPending` (`{ items, counts, myRole }`), dan `action_inbox:listResolvedHistory` (`{ items, myRole }`), plus `triggers:listByAgent`, `triggers:listRunsByTrigger`, `crm_automations:list`, dan `crm_automations:listRuns`.
- Melengkapi `workspaces:getBusinessIdentity` dengan seluruh 19 field dari backend (`businessName`, `tagline`, `businessEmail`, `businessWhatsapp`, `billingEmail`, `website`, `address`, `taxId`, `bankDetails`, `signatureName`, `signatureTitle`, `defaultCurrency`, dll).
- Menyambungkan `test_chat:listSessions`, `test_chat:listMessages`, dan `test_chat:send` lokal lengkap dengan `lastMessageAt` (ISO string) dan `messageCount` sehingga Test Chat Agent tidak mengalami `RangeError: Invalid time value`.
- Verifikasi Chrome headless (`qa_interactive.js`): **13 / 13 PASS (`failed=0`)**, mencakup cache lama, kirim chat panel kanan, navigasi ke `/settings` & `/meeting` setelah chat, klik lonceng notifikasi Action Inbox, mengetik di Settings Company Defaults, kirim pesan Test Chat Agent, serta tab `/sales-ops?tab=approvals` dan `/sales-ops?tab=automations`.

## Penyambungan API Backend FastAPI Fase 1-3 (236 Endpoint)
- Membuat 4 modul adapter terpisah di `frontend/src/compat/`:
  - `rpc-helpers.ts`: `UNHANDLED`, `toCamelKey`, `toDoc`, `asArray`, `safeGet`, `cleanBody`, `extractId`.
  - `mutations-fase1.ts`: seluruh mutasi `auth.py`, `workspaces.py`, `members.py`, `knowledge.py`, `rules.py`, `sops.py`, `governance.py`, dan `notifications.py` (termasuk `workspaces:updateBusinessIdentity` yang menyinkronkan workspace, brand kit, settings, dan default currency).
  - `mutations-fase2.ts`: seluruh mutasi `marketing.py`, `creative.py`, `documents.py`, dan `blueprints_discovery.py` (campaign funnel, checklist, foundations, strategy report/sessions/references, briefs, recommendations, social posts/plan/templates/review links, landing pages, brand voice, doc templates, documents, approvals).
  - `mutations-fase3.ts`: seluruh mutasi `crm_core.py`, `crm_capture.py`, `crm_bookings_chatbots.py`, dan `crm_tickets_support.py` (pipelines, companies, contacts, conversations, messages, quick replies, tasks, settings, stage suggestions, rotators, lead forms, catalog, booking pages, calendar slots, bookings, chatbots, tickets, support feedback).
- Menyambungkan 9 GET tambahan di `rpc-dispatcher.ts` (`social:listSocialWorkspaceData` paralel dengan plan/templates/style-refs, `strategy_report:getReport`, `strategy_references:listReferences`, `strategy_sessions:getLauncherData`, `marketing_briefs:getLauncherData`, `crm_intake:listFormSessions`, `chatbots:listChatbotSessions`, `crm:getConversation`, `agent_files:listFiles`) serta enrichment `agentName`/`agentColor` pada `governance:listChecks`.
- Total mutation/action frontend yang tersambung naik dari **14 menjadi 181** (sisanya 287 fitur Fase 4-5 tetap memakai store lokal reaktif sampai router Python Fase 4-5 dibuat).
- Verifikasi nyata:
  - Build produksi Next.js 16 (`npm.cmd run build`): exit `0`.
  - `qa_backend_wiring.js`: **17 / 17 PASS (`failed=0`)** untuk CRUD nyata ke FastAPI + SQLite (`governance check`, `settings identity`, `rules`, `support`, `campaigns`, `crm contacts`, `wa rotator`, `catalog`, 0 HTTP 4xx/5xx tak terduga).
  - `qa_interactive.js`: **13 / 13 PASS (`failed=0`)**, nol regresi.

## Catatan
- Logika backend AI/agent LLM, WhatsApp gateway, billing/SaaS admin, serta orkestrasi room/meeting live masuk ke cakupan Fase 4-5 berikutnya. Balasan GIA di chat panel kanan masih placeholder lokal.


## Replace Frontend & Deploy Production Vercel (`flowkestra-web.vercel.app`)

- **Tanggal:** 2027-01-01
- **Commit `flowkestra-v2`:** `8f250f1` (`migrasi/ui-port-1to1-nextjs-fastapi`) - tambah mode fallback lokal otomatis (`src/compat/local-fallback.ts`, `store.ts`, `convex-auth-react.tsx`, `convex-react.tsx`, `rpc-dispatcher.ts`, `local-fallback.test.ts`).
- **Commit `flowkestra-ai`:** `b277c5c` (`tugas/3.4-sambung-api-backend`) - ganti hanya folder `frontend/` dengan hasil migrasi 1:1 dan fallback lokal (`backend/`, `kontrak/`, `.github/` tetap utuh).
- **Deployment Vercel:** `dpl_7onP8GFTcGMCKmmqQP3PTz1RbVdk` (`production`, `READY`, ~51 detik) -> `https://flowkestra-web.vercel.app/`
- **Verifikasi:**
  - Unit test fallback lokal (`src/compat/local-fallback.test.ts`): 3/3 PASS.
  - Regression lokal (`flowkestra-v2` -> FastAPI `8010`): `qa_backend_wiring.js` 17/17 PASS, `qa_interactive.js` 13/13 PASS.
  - Build `flowkestra-ai/frontend` (`NEXT_PUBLIC_API_URL=https://flowkestra-api.vercel.app`): EXIT 0.
  - Live QA Chrome (`https://flowkestra-web.vercel.app/`): 15/15 PASS (`failed=0`, `ZERO_PAGEERRORS`).


## Aktifkan Panel Platform Super Admin (`/admin`)

- **Tanggal:** 2027-01-01
- **Commit `flowkestra-v2`:** `8a8ea4e` (`migrasi/ui-port-1to1-nextjs-fastapi`) - tambah `src/compat/saas-admin-compat.ts` dan hubungkan di `src/compat/rpc-dispatcher.ts` (akses Super Admin, Claim Initial Admin, AI & Routing, API Keys vault, Plans & Credits, Businesses, Orders, Builder Gaps, Activity Log).
- **Commit `flowkestra-ai`:** `aeac9d2` (`tugas/3.4-sambung-api-backend`) - sinkronkan `frontend/src/compat/saas-admin-compat.ts` dan `frontend/src/compat/rpc-dispatcher.ts`.
- **Deployment Vercel:** `dpl_9Linkp14p6yggLCQjAEuT75bHzGN` (`production`, `READY`, ~48 detik) -> `https://flowkestra-web.vercel.app/admin`
- **Verifikasi:**
  - `qa_interactive.js` lokal: 13/13 PASS (`failed=0`).
  - `qa_admin_live.js` live Chrome (`https://flowkestra-web.vercel.app/admin`): 20/20 PASS (`failed=0`, `ZERO_PAGEERRORS`, termasuk claim Super Admin, 14 section/sub-tab, simpan AI & Routing, dan simpan + reload persistensi API Keys `OPENAI_API_KEY` & `GEMINI_API_KEY`).


## Upgrade Gemini 3.5/3.8/4, Fallback Otomatis & Pemilih Model AI

- **Tanggal:** 2027-01-01
- **Akar masalah 404:** `gemini-2.5-flash` dan `gemini-1.5-flash` sudah tidak tersedia untuk API key baru dari Google; Google mengarahkan ke seri `gemini-3.5-flash-lite` / `gemini-3.5-flash` / `gemini-3.8-flash` / `gemini-4-*`.
- **Commit `flowkestra-v2`:** `14226c7` (`migrasi/ui-port-1to1-nextjs-fastapi`) - update `ai_runtime.py` (katalog model live + fallback otomatis pada 404/503/timeout + `model_override`), tambah endpoint `GET /api/v1/ai/models` dan `GET /api/v1/saas/admin/ai-models`, update default model ke `gemini-3.5-flash-lite` / `gemini-3.8-flash`, serta tambah pemilih model di `/admin?section=settings&tab=ai` dan kotak chat GIA (`room-composer.tsx`).
- **Commit `flowkestra-ai`:** `b083832` (`tugas/3.4-sambung-api-backend`) - sinkronkan pemilih model frontend.
- **Env Vercel `flowkestra-v2-api`:** `GEMINI_API_KEY` disimpan sebagai env var terenkripsi (tanpa masuk ke git).
- **Deployments:**
  - `flowkestra-v2-api`: `dpl_7sE7eNiaCTkDLCucBGBfqzTbr9eN` (`READY`, ~23s) -> `https://flowkestra-v2-api.vercel.app`
  - `flowkestra-web`: `dpl_A4NP6tLvXjhdeyRkHV7VqbQ6Ht18` (`READY`, ~46s) -> `https://flowkestra-web.vercel.app`
- **Verifikasi:**
  - `pytest -q`: 23/23 PASS.
  - Smoke test live `flowkestra-v2-api.vercel.app`: `MODELS_COUNT: 29`, `GEMINI_CONFIGURED: True`, `MODEL_USED: gemini-3.5-flash-lite`, balasan Bahasa Indonesia kontekstual (`TOKENS: 160`).


## Hubungkan Neon PostgreSQL 18.7, Perbaikan BIGINT & Auto-Evict Token Lokal Usang

- **Tanggal:** 2027-01-01
- **Akar masalah screenshot lama:** browser masih menyimpan token offline `fk_local_...` dari sebelum backend v2 online sehingga chat GIA masih memakai placeholder lokal.
- **Perbaikan:**
  - `backend/app/db/session.py` (`c823228`): aktifkan `pool_pre_ping=True` dan `NullPool` di Vercel Serverless untuk Neon PgBouncer pooler.
  - `backend/app/db/models.py` & `models_fase2.py` (`28b0023`): ubah 10 kolom timestamp epoch-ms dari `Integer` (32-bit) menjadi `BigInteger` (64-bit) untuk PostgreSQL; jalankan `ALTER TABLE ... TYPE BIGINT` pada Neon Postgres (84 tabel aktif).
  - `frontend/src/compat/convex-react.tsx` (`c823228` / `2c2c57d`): otomatis evict token `fk_local_...` usang ketika backend FastAPI v2 aktif.
- **Env Vercel `flowkestra-v2-api`:** `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` (Neon `ap-southeast-1`) disimpan terenkripsi.
- **Deployments:**
  - `flowkestra-v2-api`: `dpl_DyvdyZc3pJXrR9PnhrH8zY8dLEjV` (`READY`, ~26s) -> `https://flowkestra-v2-api.vercel.app`
  - `flowkestra-web`: `dpl_AgGbEB2MZHNciW5AuaQKPfaF91vn` (`READY`, ~44s) -> `https://flowkestra-web.vercel.app`
- **Verifikasi Live:**
  - Direct API smoke test: `REGISTER: 201`, `ROUND 0-2: me=200 ws=200`, `CHAT: 201`, `MODEL_USED: gemini-3.5-flash-lite`.
  - `qa_neon_gemini_live.js` di Chrome (`1440x900`): **`8/8 PASS (failed=0)`**, `STALE_LOCAL_TOKEN_AUTO_EVICTED`, `NEON_REAL_FASTAPI_AUTH`, `NEON_SESSION_PERSISTS_RELOAD`, `LIVE_MODEL_PICKER_RENDERED (options=30)`, `LIVE_GIA_GEMINI_REPLY_OK`, `LIVE_ADMIN_ACCESS_200`, `ZERO_401_ERRORS`, `ZERO_PAGEERRORS`.


## Perbaikan Modal "Create New Workspace with GIA" & Filter Model Gemini Lambat

- **Tanggal:** 2027-01-01
- **Akar masalah dari screenshot:**
  1. Kotak `GIA could not process that reply right now` di kanan bawah adalah toast error dari modal *Create New Workspace with GIA* yang menumpuk di atas balasan GIA (kata `ini?` terlihat di belakangnya), karena RPC `guided_popup:interviewStep`, `guided_popup:draftSetupBlueprint`, `cartridges:cloneWorkspaceSnapshot`, dan apply payload `business_scan:applyWorkspaceBlueprint` belum tersedia di FastAPI dan compat layer frontend.
  2. Model eksperimental `gemini-helium` timeout 25 detik di API Google sebelum fallback ke `gemini-3.5-flash-lite` (~28 detik total), dan `ai:listModels` dipanggil ulang tiap `notify()`.
- **Perbaikan:**
  - `backend/app/domain/ai_runtime.py`: default ke `gemini-3.1-flash-lite` / `gemini-3.5-flash-lite`, sanitasi default DB lama via `_is_excluded_model()`, saring model bermasalah (`helium`, `gemini-2.5-*`, `gemini-4-argon`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.1-pro`, `gemini-pro-latest`, `gemma-4-31b`, `gemini-flash-latest`), fallback `_call_gemini` pada semua error HTTP >= 400 (termasuk 429), timeout, dan bagian `thought`-only, serta helper `call_ai_json()`.
  - `backend/app/api/routers/blueprints_discovery.py`: tambah crawler aman anti-SSRF `_crawl_website_url()`, `POST /api/v1/guided-popup/interview-step`, `POST /api/v1/guided-popup/draft-blueprint`, `POST /api/v1/workspaces/{workspace_id}/blueprints/apply-payload`, dan `POST /api/v1/workspaces/clone`.
  - `backend/pyproject.toml` & `backend/.vercelignore`: deklarasikan `[tool.vercel] entrypoint = "app.main:app"`.
  - `frontend/src/compat/` (`mutations-fase4.ts`, `mutations-fase2.ts`, `saas-admin-compat.ts`, `local-fallback.ts`): sambungkan RPC modal setup & clone workspace, serta cache TTL 60 detik untuk `ai:listModels` dengan invalidasi saat settings/secrets berubah.
- **Commit:**
  - `flowkestra-v2` (`lomba/migrasi/ui-port-1to1-nextjs-fastapi`): `80ee4e5`, `c7f26e4`
  - `flowkestra-ai` (`tugas/3.4-sambung-api-backend`): `d30870d`
- **Deployments:**
  - `flowkestra-v2-api`: `dpl_BXvhh9sE2WHDNjpwgAxou5yD3d19` (`READY`, `sin1`) -> `https://flowkestra-v2-api.vercel.app`
  - `flowkestra-web`: `dpl_Bp9ViHavYKKModMxCbr2pCteTJwf` (`READY`) -> `https://flowkestra-web.vercel.app`
- **Verifikasi:**
  - `uv run pytest -q`: `26 passed, 1 warning`.
  - `npm.cmd run build` di `flowkestra-v2/frontend` dan `flowkestra-ai/frontend`: EXIT 0.
  - `qa_guided_setup_live.js` di Chrome live (`1440x900`): **`10/10 PASS (failed=0)`**, `API_MODELS_FILTERED (count=16, default=gemini-3.1-flash-lite)`, `GUIDED_INTERVIEW_URL_OK`, `GUIDED_DRAFT_BLUEPRINT_OK (Kenangan extracted)`, `GUIDED_LAUNCH_WORKSPACE_OK`, `UI_MODEL_PICKER_CLEAN (options=17)`, `LIVE_GIA_FAST_REPLY_OK (1004ms)`, `ZERO_401_5XX_ERRORS`, `ZERO_PAGEERRORS`.
