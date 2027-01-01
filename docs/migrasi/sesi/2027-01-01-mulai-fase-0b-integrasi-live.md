# Mulai Sesi: Fase 0B Integrasi API Live Backend (Tech League 2026)

- **Tanggal:** 2027-01-01 12:12 WIB
- **Fase:** Fase 0B (Integrasi Live Lomba Tech League 2026)
- **Repo Target:** `YantUgli/flowkestra-ai` (branch `tugas/3.4-sambung-api-backend`)
- **Basis Commit Terakhir:** `f476cb8` di `origin/tugas/2.5-navigasi-data-tiruan`
- **Basis Log Selesai Terakhir:** `docs/migrasi/sesi/2026-12-31-selesai-fase-0-frontend.md`
- **Backend Live:** `https://flowkestra-api.vercel.app` (`FRONTEND_ORIGIN`: `http://localhost:3000`)

## Target Sesi Ini
- [ ] Buat `frontend/.env.local` (gitignored) dengan `NEXT_PUBLIC_API_URL=https://flowkestra-api.vercel.app`.
- [ ] Buat adapter murni `frontend/src/api/liveAdapter.ts` beserta `liveAdapter.test.ts` (mencakup `PROFIL_TIDAK_DITEMUKAN`, penanda `sumber: "perkiraan"`, pesan `HALAMAN_TIDAK_TERBACA`, `pilihan` chat AI, antrean, dan peta campaign).
- [ ] Sambungkan `AppContext.tsx` ke API live dengan fallback mode demo lokal yang tetap utuh.
- [ ] Perbarui layar MVP (`ProfilView`, `BerandaView`, `BriefView`, `CaptionView`, `TugasView`, `PenjualanView`, `EvaluasiView`, `PersetujuanView`, `RiwayatView`, `AppShell`, `CommandMenu`).
- [ ] Uji typecheck, lint, test, build, dan QA browser langsung di `http://localhost:3000`, lalu sync dan push `tugas/3.4-sambung-api-backend`.

## Acuan Kontrak & Backend
- `YantUgli/flowkestra-ai/kontrak/openapi.json` (40 endpoint)
- `YantUgli/flowkestra-docs/tugas/2.6-backend.md`
- `YantUgli/flowkestra-docs/produk/rancangan-teknis.md` (Bagian 8.3 dan 8.4)
