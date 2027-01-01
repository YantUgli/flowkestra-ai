# Sesi 2027-01-01: port UI 1:1 flowkestra

## Tujuan
Memindahkan seluruh antarmuka `joshhh22/flowkestra` ke `frontend/` (Next.js 16) tanpa dependensi Convex. Logika backend menyusul belakangan.

## Yang dikerjakan
- 649 file TS/TSX disalin apa adanya, `src/pages` diganti nama `src/views`.
- Lapisan adapter `src/compat/` menggantikan Convex. Query, mutation, dan action diarahkan ke FastAPI (`rpc-dispatcher.ts`) atau ke store lokal.
- Bentuk data adapter disamakan dengan yang diharapkan UI asli: room (`participants`), agent (`roleTitle`, `systemRole`), briefing marketing, status area sampel, room brain (`pendingRuleProposals`, dll), ringkasan memori perusahaan, directory meeting.
- Chat di panel kanan menyimpan pesan di store lokal. Balasan GIA masih placeholder.

## Verifikasi
- `npm run build` exit 0.
- Chrome headless (login lalu buka tiap rute) pada build produksi: 9 dari 9 rute tanpa layar error (Home, Marketing, Creative & Social, Sales & Ops, Back Office, Meeting, AI Team, Settings, Company Vault).
- Belum diuji: klik tombol, form, dan sub-tab satu per satu.

## Catatan
- Rute `/projects` dan `/vault` di URL itu memang tidak ada (404 dari router asli), bukan crash.
- Backend FastAPI belum menjalankan logika agent. Itu tahap berikutnya.
