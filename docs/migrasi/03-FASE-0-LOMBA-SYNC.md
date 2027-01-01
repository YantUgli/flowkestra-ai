# Sync Operasional Fase 0 — Lomba Tech League 2026

Dokumen ini melacak pekerjaan **lomba (Fase 0)** yang berjalan terpisah di repo **`YantUgli/flowkestra-ai`** (kode) dan **`YantUgli/flowkestra-docs`** (keputusan & catatan tim).
Tujuannya agar migrasi penuh `flowkestra-v2` (Fase 1–5) **tidak mengganggu** target penguncian fitur lomba **3 Januari 2027**.

## Timeline Kritis

| Tanggal | Target |
| :--- | :--- |
| **31 Des 2026** *(hari ini)* | Tetapkan keputusan di `2026-12-30-adaptasi-growth-agent.md` + lanjutkan proses AI inti backend & sambungkan frontend branch `2.5`. |
| **2 Jan 2027 malam** | Satu alur demo utuh (`profil -> brief -> persetujuan -> caption -> pesan WA -> evaluasi`) berjalan di URL publik. |
| **3 Jan 2027 malam** | Skenario demo lulus 3 kali berturut-turut, lalu **fitur dikunci**. |
| **4 Jan 2027** | Batas akhir pendaftaran reguler (`league.gdgocipb.com`). |
| **4–5 Jan 2027** | Proposal Teknis (PDF ≤10 MB, TNR 14/12, spasi 1,5, margin 4-3-3-3 cm, maks. 10 hal isi), Poster (4:5, 1080×1350 px + QR tanpa login), Video Demo (90 dtk–3 mnt *one-take* ≥720p), Surat Orisinalitas (≤2 MB). |
| **6 Jan 2027, 23.59 WIB** | **Deadline Submission Preliminary** (terkunci otomatis, terlambat 1 menit = ditolak). |
| **11–19 Jan 2027** | Voting Juara Favorit (`@gdgoc.ipb`); live deployment & link QR wajib aktif s.d. 19 Jan. |
| **16 Jan 2027, 23.59 WIB** | Deadline unggah Pitch Deck (maks. 15 slide, PDF ≤20 MB). |
| **17 Jan 2027** | Presentasi Final & Live Demo (10 menit demo + 10 menit Q&A). |

## Status Keputusan Tim (`YantUgli/flowkestra-docs`)

| Dokumen / ID | Rekomendasi | Status / Tindak Lanjut |
| :--- | :--- | :--- |
| `2026-12-30-adaptasi-growth-agent` — Bagian 3 (tahapan fitur) | **Setuju (`Ya`)** — fitur *Setelah lomba* disembunyikan lewat Mode Fokus MVP | Menunggu ketuk palu tim |
| `2026-12-30-adaptasi-growth-agent` — Balasan otomatis AI mati selama lomba | **Setuju 100% (`Ya`)** — jaga `NFR-01` & rubrik *human-in-the-loop* | Menunggu ketuk palu tim |
| `T-03` — Batas diskon per perusahaan vs per produk | **Per perusahaan** untuk MVP lomba (`diskon_persen <= diskon_sales_maks_persen <= batas_diskon_persen`); per produk masuk roadmap pasca-lomba | Branch `2.5` Frontend sudah disesuaikan ke level perusahaan secara lokal (belum di-push) |
| Bagian 7 — `LICENSE` repo `joshhh22/flowkestra` (`Nico Rumagit`) | `Nico` adalah akun Josh di laptop kantor; pastikan bukan IP kantor, sesuaikan `LICENSE` / izin tertulis jika ada kode yang disalin, dan deklarasikan proyek lama + pemakaian AI di proposal & surat orisinalitas (Guidebook hal. 20) | Perlu diperbarui & dituliskan di `flowkestra-docs` |
| `K-01` s.d. `K-05` di PRD v0.4 | Masih `terbuka` sejak 28 Des 2026 | Segera tetapkan bareng tim malam ini |

## Progres Frontend Fase 0 (`YantUgli/flowkestra-ai`, lokal)

- Branch `tugas/2.5-navigasi-data-tiruan` sudah di-merge dengan `origin/main` (hanya menyentuh `frontend/`; nol perubahan di `backend/` dan `kontrak/`; belum di-commit atau di-push).
- **Selesai lokal & terverifikasi:**
  - Client FastAPI bertipe (`frontend/src/api/client.ts` + `client.test.ts`) untuk 28 endpoint `kontrak/openapi.json` termasuk SSE via `fetch` + `ReadableStream`.
  - Penyelarasan batas diskon **per perusahaan** (`T-03`) di `briefChatEngine.ts`, `AppContext.tsx`, dan `ProfilView.tsx`.
  - Mode Fokus MVP aktif secara default (`mvpFocusMode = true`) dengan 5 grup navigasi (`Beranda`, `Campaign`, `Studio`, `Pelanggan`, `Perusahaan`).
  - `FR-22` Antrean keputusan di `BerandaView.tsx`, `FR-21` Peta Campaign (TOFU/MOFU/BOFU) di `BriefView.tsx`, `FR-23` Pertanyaan Berpilihan di `BriefView.tsx` & `AiCopilotPanel.tsx`, serta pengingat `NFR-01` (AI tidak membalas pelanggan otomatis) di `PenjualanView.tsx` & `AiCopilotPanel.tsx`.
  - 2 perbaikan hasil QA browser: nilai kosong `Kanal` di `BriefView.tsx` menampilkan `"Belum diisi"`, dan reset posisi scroll `window.scrollTo({ top: 0, behavior: "instant" })` saat pindah rute di `AppShell.tsx`.
- **Menunggu Backend (`YantUgli`):** endpoint AI aktif (`susun_brief`, `buat_caption`, `buat_pesan`) dan penyambungan `NEXT_PUBLIC_API_URL` ke `AppContext.tsx` (saat ini berjalan dengan data demo sintetis berlabel).

## Urutan Prioritas Kerja Fase 0 (Sesuai Bagian 6 Usulan Backend)

1. Pemanggilan tool dan `susun_brief` (tugas `3.2` bagian 2, butuh `FIREWORKS_API_KEY`, `GEMINI_API_KEY`, `TAVILY_API_KEY`).
2. `buat_caption` (`4.3`), lalu `buat_pesan` (`5.2`).
3. Sambungkan `AppContext.tsx` di Frontend branch `2.5` ke `src/api/client.ts` setelah `NEXT_PUBLIC_API_URL` dan endpoint AI Backend siap. *(UI 5-menu MVP dan `T-03` sudah selesai lokal.)*
4. *Sudah selesai di sisi UI lokal:* pertanyaan berpilihan (`FR-23`), antrean keputusan (`FR-22`), peta campaign (`FR-21`).
5. *Opsional jika waktu tersisa:* halaman promo (`FR-16`) & pelajaran campaign (`FR-24`).

## Batas Repo Lomba (Wajib Dipatuhi)

- **Dilarang** menaruh `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/migrasi/`, atau log sesi di `YantUgli/flowkestra-ai`.
- **Dilarang** commit/push langsung ke `main` di `YantUgli/flowkestra-ai` (selalu lewat branch + PR).
- Catatan & log pemakaian AI untuk surat orisinalitas lomba wajib dicatat di `YantUgli/flowkestra-docs` (`peran/frontend/catatan/` & `peran/frontend/pemakaian-ai/`).
