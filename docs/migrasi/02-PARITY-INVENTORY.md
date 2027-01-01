# Parity Inventory — `joshhh22/flowkestra` → `flowkestra-v2`

Checklist satu-per-satu hasil scan langsung repo sumber `C:\Users\josh\.gemini\antigravity\scratch\flowkestra` pada **2026-12-31**.
Gunakan simbol: `[ ]` Belum · `[~]` Parsial · `[x]` Selesai (100% Parity terverifikasi).

## Scoreboard Progress

| Kategori | Selesai `[x]` | Parsial `[~]` | Total |
| :--- | :---: | :---: | :---: |
| **Tabel Database Eksplisit** (`121` schema + `12` saas + `1` `users`) | `19` | `0` | **`134`** |
| **Auth Tables Bawaan** (`@convex-dev/auth/server`) | `1` | `0` | **`1` grup** |
| **Grup Halaman & UI** (`src/pages/`, `src/sidepanel/`, `src/saas/`) | `3` | `2` | **`16`** |
| **Layanan Khusus & Sidecar** (`http.ts`, `crons.ts`, 2 gateway, extension) | `0` | `0` | **`5`** |

---

## 1. Inventaris Tabel Database (134 Tabel Eksplisit + Auth)

### `convex/schema.ts` — 1 tabel eksplisit + `authTables` *(Fase 1)*
- [x] `users`
- [x] `authTables` (`@convex-dev/auth/server` → ganti auth PostgreSQL: `auth_accounts`, `auth_sessions`, `auth_verification_codes`)

### `convex/schema/workspaces.ts` — 3 tabel *(Fase 1)*
- [x] `workspaces`
- [x] `workspaceMembers`
- [x] `workspaceInvites`

### `convex/schema/settings.ts` — 2 tabel *(Fase 1)*
- [x] `userSettings`
- [x] `workspaceSettings`

### `convex/schema/rules.ts` — 1 tabel *(Fase 1)*
- [x] `companyRules`

### `convex/schema/knowledge.ts` — 8 tabel *(Fase 1)*
- [x] `knowledgeDocs`
- [x] `knowledgeChunks` *(kolom `Vector1536` JSON TypeDecorator kompatibel SQLite/PostgreSQL; siap `pgvector` saat produksi)*
- [x] `agentDocs`
- [x] `agentChunks` *(pencarian kata kunci aktif; siap full-text index PostgreSQL)*
- [x] `agentMemories`
- [x] `userMemories`
- [x] `knowledgeSettings`
- [x] `companyMemories` *(kolom `Vector1536` JSON TypeDecorator kompatibel SQLite/PostgreSQL)*

### `convex/schema/sops.ts` — 1 tabel *(Fase 1)*
- [x] `sops`

### `convex/schema/governance.ts` — 2 tabel *(Fase 1)*
- [x] `decisionLineage`
- [x] `competencyChecks`

### `convex/schema/notifications.ts` — 1 tabel *(Fase 1)*
- [x] `notifications`

### `convex/schema/marketing.ts` — 18 tabel *(Fase 2)*
- [ ] `marketingCampaigns`
- [ ] `marketingDocs`
- [ ] `growthChecklistItems`
- [ ] `foundationCards`
- [ ] `socialPosts`
- [ ] `socialPostingPlans`
- [ ] `socialReviewLinks`
- [ ] `socialCustomTemplates`
- [ ] `socialStyleReferences`
- [ ] `landingPages`
- [ ] `marketingStrategyReports`
- [ ] `marketingBriefs`
- [ ] `briefTemplates`
- [ ] `campaignTemplates`
- [ ] `marketingRecommendations`
- [ ] `strategyTemplates`
- [ ] `strategySessions`
- [ ] `strategyReferences`

### `convex/schema/blueprints.ts` — 1 tabel *(Fase 2)*
- [ ] `workspaceBlueprints`

### `convex/schema/documents.ts` — 4 tabel *(Fase 2)*
- [ ] `companyBrandKit`
- [ ] `companyDocTemplates`
- [ ] `businessDocuments`
- [ ] `approvalQueueItems`

### `convex/schema/discovery.ts` — 1 tabel *(Fase 2)*
- [ ] `discoverySessions`

### `convex/schema/crm.ts` — 28 tabel *(20 tabel Fase 3 + 8 tabel async/WA Fase 4)*

**CRM Inti, Capture, Booking, Chatbot & Support (20 tabel — Fase 3):**
- [ ] `crmPipelines`
- [ ] `crmCompanies`
- [ ] `crmContacts`
- [ ] `crmConversations`
- [ ] `crmMessages`
- [ ] `crmQuickReplies`
- [ ] `crmTasks`
- [ ] `crmSettings`
- [ ] `crmStageSuggestions`
- [ ] `crmRotatorLinks`
- [ ] `crmRotatorClicks`
- [ ] `crmLeadForms`
- [ ] `crmFormSessions`
- [ ] `crmCatalogItems`
- [ ] `crmBookingPages`
- [ ] `crmCalendarSlots`
- [ ] `crmBookings`
- [ ] `crmChatbotWidgets`
- [ ] `crmChatbotSessions`
- [ ] `crmTickets`

**CRM Broadcast, Templates, Outbox & Automations (8 tabel — Fase 4):**
- [ ] `crmBroadcasts`
- [ ] `crmBroadcastRecipients`
- [ ] `crmInteractivePresets`
- [ ] `crmTemplates`
- [ ] `crmAutomations`
- [ ] `crmAutomationRuns`
- [ ] `crmWhatsappOutbox`
- [ ] `crmSequenceEnrollments`

### `convex/schema/support.ts` — 2 tabel *(Fase 3)*
- [ ] `supportFeedbackDocs`
- [ ] `supportFeedbackArchives`

### `convex/schema/channels.ts` — 6 tabel *(Fase 4)*
- [ ] `whatsappChannels`
- [ ] `whatsappGroups`
- [ ] `whatsappChatReports`
- [ ] `agentChannelOverrides`
- [ ] `whatsappMessages`
- [ ] `whatsappApprovalTokens`

### `convex/schema/connections.ts` — 3 tabel *(Fase 4)*
- [ ] `workspaceConnections`
- [ ] `oauthStates`
- [ ] `backOfficeSyncLogs`

### `convex/schema/triggers.ts` — 2 tabel *(Fase 4)*
- [ ] `agentTriggers`
- [ ] `triggerRuns`

### `convex/schema/agents.ts` — 4 tabel *(Fase 5)*
- [ ] `agents`
- [ ] `agentVersions`
- [ ] `agentRunCounters`
- [ ] `agentHandoffs`

### `convex/schema/assistant.ts` — 2 tabel *(Fase 5)*
- [ ] `assistantMessages`
- [ ] `onboardingProgress`

### `convex/schema/rooms.ts` — 13 tabel *(Fase 5)*
- [ ] `rooms`
- [ ] `projectThreads`
- [ ] `roomMessages`
- [ ] `roomRuns`
- [ ] `projectDocs`
- [ ] `projectDocChunks`
- [ ] `projectMemories`
- [ ] `projectCanvasItems`
- [ ] `canvasProposals`
- [ ] `companyPromotionRequests`
- [ ] `projectBoardBlocks`
- [ ] `facilitatorLinks`
- [ ] `facilitatorMessages`

### `convex/schema/meeting.ts` — 6 tabel *(Fase 5)*
- [ ] `meetings`
- [ ] `meetingBlocks`
- [ ] `meetingThreads`
- [ ] `meetingViews`
- [ ] `meetingMessages`
- [ ] `meetingVault`

### `convex/schema/ontology.ts` — 4 tabel *(Fase 5)*
- [ ] `contactProfiles`
- [ ] `autoImproveSettings`
- [ ] `agentImprovements`
- [ ] `workforceRecommendations`

### `convex/schema/page_context.ts` — 0 tabel *(Fase 5 — validator tipe konteks halaman)*
- [ ] Port validator `page_context` ke Pydantic & TypeScript *(tanpa tabel DB)*

### `convex/schema/test_chat.ts` — 2 tabel *(Fase 5)*
- [ ] `testSessions`
- [ ] `testMessages`

### `convex/schema/builder_gaps.ts` — 1 tabel *(Fase 5)*
- [ ] `builderGapTickets`

### `convex/schema/billing.ts` — 6 tabel *(Fase 5)*
- [ ] `workspaceBilling`
- [ ] `usageCounters`
- [ ] `aiRunTelemetry`
- [ ] `metaPassThroughLedger`
- [ ] `salesLeads`
- [ ] `plgReferrals`

### `convex/saas/schema.ts` — 12 tabel *(Fase 5)*
- [ ] `saasPlans`
- [ ] `saasCreditPacks`
- [ ] `saasSubscriptions`
- [ ] `saasCreditWallets`
- [ ] `saasCreditLedger`
- [ ] `saasOrders`
- [ ] `saasPlatformSettings`
- [ ] `saasPlatformAdmins`
- [ ] `saasAuditLogs`
- [ ] `saasPlatformSecrets`
- [ ] `saasCounters`
- [ ] `saasSupportSessions`

---

## 2. Inventaris Area Frontend & Halaman (16 Grup)

Total sumber di `joshhh22/flowkestra`: `src/pages/` (`315` file TSX) + `src/sidepanel/` + `src/saas/`.

- [x] **1. `pages/auth/`** *(3 tsx -> Fase 1)*: sign in, sign up (`/auth`)
- [x] **2. `pages/invite/`** *(1 tsx -> Fase 1)*: preview & terima undangan anggota workspace (`/invite/[token]`)
- [x] **3. `pages/legal/`** *(1 tsx -> Fase 1)*: kebijakan privasi / syarat layanan UU PDP (`/legal`)
- [~] **4. `pages/workspace/company/`** *(36 tsx -> Fase 1/2/4/5)*: selesai Fase 1 (`Knowledge Vault`, `Memory`, `Rules & SOPs`, `Members & Invites`, `Governance & Privacy`, `Workspace Settings`); tersisa cartridges, back-office, documents ledger, WhatsApp settings, connections, billing pada fase berikutnya
- [~] **5. `pages/workspace/overview/`** *(1 tsx -> Fase 1/2)*: ringkasan live workspace Fase 1 selesai (`/w/[workspaceId]`); metrik marketing/CRM menyusul di Fase 2/3
- [ ] **6. `pages/workspace/growth/` — Marketing & Creative Studio** *(bagian dari 148 tsx — Fase 2)*: `marketing-overview`, `strategy-room` (templates, sessions, reports, doc sources, PDF export), `foundations`, `growth-checklist`, `briefs`, `campaigns` (funnel cards, master brief, templates), `social` (calendar, Canva editor, preview, templates, review links), `landing-pages` (Canva/HTML editor, renderer, pre-publish audit, settings), `documents-studio`, `media-studio`, `approval-queue`
- [ ] **7. `pages/workspace/growth/` — CRM, Capture, Booking, Chatbot & Support** *(bagian dari 148 tsx — Fase 3)*: `sales-ops-overview`, `contacts` (+ Contact 360° drawer), `companies` (+ Company 360° drawer), `pipeline`, `forms` (studio, templates, analytics), `links` (WA rotator + preview + stage), `catalog`, `bookings` (calendar grid, slots/programs), `chatbots` (studio stage), `support-tickets` (board, detail drawer, resolve dialog), `unified-embed-panel`, `unified-tracking-panel`, `tag-manager`
- [ ] **8. `pages/workspace/growth/` — Omnichannel Inbox, Broadcasts & Automations** *(bagian dari 148 tsx — Fase 4)*: `inbox` (channel stack, media, voice auto-transcribe, `0h` template picker, interactive popover, contact panel, overlays), `broadcasts`, `automations`, `settings` (CRM & capture keywords)
- [ ] **9. `pages/public/`** *(8 tsx — Fase 2/3)*: `landing-page`, `booking-page`, `calendar-review-page`, `chatbot-widget-page`, `diagnostic-page`, `facilitator-phone-page`, `lead-form-page`, `wa-rotator-page`
- [ ] **10. `pages/workspace/agent/`** *(53 tsx — Fase 5)*: roster rail, AI team shelves, wizard/creator, draft actions, sections (`instructions`, `personality`, `guardrails`, `skills`, `integrations`, `triggers`, `channels`, `files`, `access`, `analytics`, `evaluate`, `scorecard`, `quality`, `history`, `auto-improve`, `more`), `test-chat`, `import-bundle`, `push-to-client`, `gia-briefing`
- [ ] **11. `pages/workspace/rooms/`** *(21 tsx — Fase 5)*: project room, threads, docs, canvas items/proposals, project board blocks, facilitator
- [ ] **12. `pages/workspace/meeting/`** *(7 tsx — Fase 5)*: meetings, blocks, threads, views, messages, meeting vault
- [ ] **13. `pages/workspace/lounge/`** *(4 tsx — Fase 5)*: ruang lounge kolaborasi
- [ ] **14. `pages/workspace/present/` & `support/` & `pages/handoff/` & `pages/pricing/`** *(4 tsx — Fase 5)*: present mode, support feedback, handoff publik, halaman pricing
- [ ] **15. `src/sidepanel/`** *(Fase 5)*: `SidePanelApp`, `SidePanelAuth`, `ProposedActionCard`, `browser-actions`, `chrome-bridge`
- [ ] **16. `src/saas/`** *(Fase 5)*: Portal Super Admin (`admin-portal`, `admin-sidebar`, `admin-businesses-tab`, `admin-order-drawer`, `admin-plan-dialog`, `admin-audit-tab`, `admin-builder-gaps-tab`, `admin-charts`, `admin-sections`, `customer-billing-addons`, `order-payment-dialogs`)

---

## 3. Inventaris Layanan Backend Khusus & Sidecar (5 Item)

- [ ] **1. `convex/http.ts` webhooks & HTTP endpoints** *(Fase 4)*: `/webhooks/whatsapp/*` (status, inbound, groups, history, media, outbox, receipts) & `/webhooks/meta/whatsapp` (verify + HMAC + CTWA + media + statuses)
- [ ] **2. `convex/crons.ts` & `convex/broadcast_worker.ts`** *(Fase 4)*: `process-meta-whatsapp-outbox` (tiap 1 menit), `tick-broadcast-queue` (tiap 1 menit), dan semua jadwal trigger/social/auto-improve lainnya → Redis + ARQ/Celery
- [ ] **3. `whatsapp-gateway/index.mjs`** *(1.370 baris — Fase 5, opsional)*: bridge QR/Baileys port `3215` (catatan: evaluasi migrasi Go + `whatsmeow` dan risiko ban API tak resmi)
- [ ] **4. `browser-gateway/index.mjs`** *(1.018 baris — Fase 5)*: server headless browser untuk eksekusi Agentic Live Browser
- [ ] **5. `extension/`** *(2.242 baris — Fase 5)*: Chrome Extension MV3 (`manifest.json`, `service-worker.js`, icons) disambungkan ke FastAPI REST

---

## 4. Referensi File Backend Utama di `joshhh22/flowkestra`

Total: `87` file non-test di `convex/`, `127` file non-test di `convex/lib/`, dan `10` file di `convex/saas/`. Saat mulai mengerjakan suatu fase, wajib cek langsung daftar file di:
- `convex/<domain>.ts` (API & orchestration)
- `convex/lib/<domain>/*` (aturan murni & tool schemas)
- `convex/saas/*` (khusus Fase 5)
- `docs/*.md` (`whatsapp.md`, `memory.md`, `security.md`, `growth-engine-reference.md`, `omni-cowork-product-blueprint.md`, `omni-cowork-modular-roadmap.md`)
