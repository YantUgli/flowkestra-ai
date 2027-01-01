# Mulai Sesi: Fase 0 Frontend (Tech League 2026)

- **Tanggal:** 2026-12-31 08:45 WIB
- **Fase:** Fase 0 (Lomba Tech League 2026)
- **Repo Target:** `YantUgli/flowkestra-ai` (branch `tugas/2.5-navigasi-data-tiruan`, merged dengan `origin/main`)
- **Basis Log Selesai Terakhir:** `docs/migrasi/sesi/2026-12-31-selesai-inisiasi-migrasi.md`
- **Antislop Mode:** `during` (session override)
- **Design Read:** B2C/UMKM campaign governance and AI workspace for local brand teams (Owner, Kreatif, Marketing, Sales), in Flowkestra Figma Brand Guidelines v3.0 style, dial ENERGY 2 / RHYTHM 2 / MOTION 2.

## Target Sesi Ini
- [x] Clone `YantUgli/flowkestra-ai` dan `YantUgli/flowkestra-docs` berdampingan, checkout `tugas/2.5-navigasi-data-tiruan`, dan merge `origin/main`.
- [ ] Bangun client API FastAPI bertipe (`frontend/src/api/client.ts` + `client.test.ts`) sesuai `kontrak/openapi.json` (28 endpoint + SSE via `fetch` `ReadableStream`).
- [ ] Selaraskan aturan batas diskon ke **per perusahaan** (`T-03` & `ProfileContent.batas_diskon_persen`) di `briefChatEngine.ts`, `AppContext.tsx`, `ProfilView.tsx`, dan tes terkait.
- [ ] Implementasikan helper murni Fase 0 (`frontend/src/api/fase0Helpers.ts` + `fase0Helpers.test.ts`): Antrean Keputusan (`FR-22`), Peta Campaign TOFU/MOFU/BOFU (`FR-21`), dan Pertanyaan Berpilihan (`FR-23`).
- [ ] Terapkan navigasi 5-menu MVP Bagian 3 (`Beranda`, `Campaign`, `Studio`, `Pelanggan`, `Perusahaan`) dengan `mvpFocusMode` default `true`, plus integrasi UI `FR-21`, `FR-22`, `FR-23`, dan verifikasi `NFR-01` (AI tidak membalas WA otomatis).
- [ ] Verifikasi `typecheck`, `lint`, `test`, `build`, cek em-dash/copywriting, dan uji browser nyata (`1280x800` & `390x844`, Light & Dark).

## File Sumber `flowkestra` / `flowkestra-docs` yang Dicek
- `YantUgli/flowkestra-docs/keputusan/2026-12-30-adaptasi-growth-agent.md`
- `YantUgli/flowkestra-docs/keputusan/T-03-batas-diskon.md`
- `YantUgli/flowkestra-docs/produk/prd-0.4-draf.md`
- `YantUgli/flowkestra-docs/peran/frontend/catatan/token-desain-figma.md`
- `YantUgli/flowkestra-ai/kontrak/openapi.json`
- `YantUgli/flowkestra-ai/frontend/src/` (branch `tugas/2.5-navigasi-data-tiruan`)

## Batas Repo Lomba
- Tidak menyentuh `backend/`, `backend/migrasi/`, atau `kontrak/`.
- Tidak menaruh file memori/catatan AI di `YantUgli/flowkestra-ai`.
- Tidak push otomatis ke GitHub; perubahan disimpan di branch lokal `tugas/2.5-navigasi-data-tiruan` untuk ditinjau developer.
