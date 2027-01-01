# Mulai Fase 3: CRM Pipeline, Lead Capture, Catalog, Booking, Chatbot & Support

Tanggal: 2027-01-01
Target repo: `C:\Users\josh\.gemini\antigravity\scratch\flowkestra-v2` (cabang `main`, commit lokal saja)
Referensi read-only: `C:\Users\josh\.gemini\antigravity\scratch\flowkestra`

## Cakupan Tabel (22 Tabel Baru -> Total 68 Tabel SQLAlchemy)

- `convex/schema/crm.ts` (20 tabel Fase 3):
  1. `crm_pipelines`
  2. `crm_companies`
  3. `crm_contacts`
  4. `crm_conversations`
  5. `crm_messages`
  6. `crm_quick_replies`
  7. `crm_tasks`
  8. `crm_settings`
  9. `crm_stage_suggestions`
  10. `crm_rotator_links`
  11. `crm_rotator_clicks`
  12. `crm_lead_forms`
  13. `crm_form_sessions`
  14. `crm_catalog_items`
  15. `crm_booking_pages`
  16. `crm_calendar_slots`
  17. `crm_bookings`
  18. `crm_chatbot_widgets`
  19. `crm_chatbot_sessions`
  20. `crm_tickets`
- `convex/schema/support.ts` (2 tabel):
  21. `support_feedback_docs`
  22. `support_feedback_archives`

## Modul Backend Target

- `backend/app/db/models_fase3.py` + migrasi Alembic inkremental terhadap `2bd5246a9122`
- Domain murni: `crm_shared.py`, `crm_form_calc.py`, `crm_tickets.py`, `crm_rotator_booking.py`
- Router FastAPI: `crm_core.py`, `crm_capture.py`, `crm_bookings_chatbots.py`, `crm_tickets_support.py`
- Perluasan `stats` di `GET /api/v1/workspaces/{id}`
- Pengujian: update `test_api_fase1.py` (68 tabel), tambah `test_fase3_domain.py` & `test_api_fase3.py`

## Rute Frontend Target

- `/w/[workspaceId]/sales` (6 tab: Pipeline & Contacts, Companies & Catalog, Forms & Links, Bookings, Chatbots, Support Tickets & Feedback)
- Halaman publik: `/f/[slug]`, `/wa/[slug]`, `/book/[slug]`, `/chat/[slug]`

## Gate Verifikasi

- Alembic `upgrade head` -> `downgrade 2bd5246a9122` -> `upgrade head`
- `uv run pytest -v` lulus 100%
- Frontend `typecheck`, `lint`, `build` exit 0
- Scan em-dash dan buzzword = 0 hits
- Live E2E Browser QA pada port `8010` (backend) dan `3020` (frontend) tanpa menyentuh port `3000` (`task-697`)
