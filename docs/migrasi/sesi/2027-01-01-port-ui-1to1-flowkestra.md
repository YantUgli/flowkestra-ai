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

## Catatan
- Logika backend AI/agent, mutasi lanjutan, dan pengiriman pesan/broadcast sungguhan menyusul di tahap backend berikutnya. Balasan GIA di chat panel kanan masih placeholder lokal.
