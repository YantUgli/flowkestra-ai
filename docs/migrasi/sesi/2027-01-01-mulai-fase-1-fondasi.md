# Mulai Sesi: Fase 1 Fondasi, Auth, Workspace, Memori/RAG, Governance & Notifikasi

- **Tanggal:** 2027-01-01 12:45 WIB
- **Fase:** Fase 1 (Migrasi 100% Parity `joshhh22/flowkestra` ke Next.js + FastAPI + PostgreSQL)
- **Repo Target:** `flowkestra-v2` (git lokal branch `main`, menunggu URL repo GitHub)
- **Basis Log Selesai Terakhir:** `docs/migrasi/sesi/2027-01-01-selesai-fase-0b-integrasi-live.md`

## Target Sesi Ini (19 Tabel Eksplisit + Auth Group + 3 Grup UI Penuh)
- [ ] **Backend FastAPI + SQLAlchemy 2.0 + Alembic:** 19 tabel eksplisit (`users`, `workspaces`, `workspace_members`, `workspace_invites`, `user_settings`, `workspace_settings`, `company_rules`, `knowledge_docs`, `knowledge_chunks`, `agent_docs`, `agent_chunks`, `agent_memories`, `user_memories`, `knowledge_settings`, `company_memories`, `sops`, `decision_lineage`, `competency_checks`, `notifications`) + 3 tabel auth (`auth_accounts`, `auth_sessions`, `auth_verification_codes`).
- [ ] **Domain Logic 1:1 Parity (`backend/app/domain/`):** `validation`, `security`, `company_rules`, `sops`, `workspace_settings`, `knowledge`, `memory_governance`, `competency`, `pdp_compliance`, `notifications`.
- [ ] **REST API & RBAC (`backend/app/api/routers/`):** `health`, `auth`, `workspaces`, `members`, `rules`, `sops`, `knowledge`, `governance`, `notifications`.
- [ ] **Unit & Integration Tests (`pytest`):** domain parity + RBAC + secret/Luhn blocker + RAG hybrid search + SOP lookup + UU PDP export + notifikasi.
- [ ] **Frontend Next.js 16 (`flowkestra-v2/frontend/`):** `/auth`, `/invite/[token]`, `/legal`, `/w/[workspaceId]`, `/w/[workspaceId]/company` (6 tab: Knowledge Vault, Memory, Rules & SOPs, Members & Invites, Governance & Privacy, Workspace Settings), Light/Dark mode, Bell notifikasi.
- [ ] **Verifikasi Browser Live:** `localhost:8010` (FastAPI) + `localhost:3020` (Next.js) tanpa mengganggu `flowkestra-ai` di port `3000`.

## File Sumber `flowkestra` yang Dicek
- `convex/schema.ts`, `convex/schema/workspaces.ts`, `settings.ts`, `rules.ts`, `knowledge.ts`, `sops.ts`, `governance.ts`, `notifications.ts`
- `convex/users.ts`, `members.ts`, `rules.ts`, `sops.ts`, `governance.ts`, `notifications.ts`, `workspaces.ts`, `knowledge.ts`
- `convex/lib/auth.ts`, `company_rules.ts`, `competency.ts`, `knowledge.ts`, `memory_governance.ts`, `pdp_compliance.ts`, `validation.ts`, `workspace_settings.ts`
