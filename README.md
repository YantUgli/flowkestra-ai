# Flowkestra

Flowkestra adalah ruang kerja campaign untuk satu perusahaan. Tim Kreatif menyusun brief bersama AI, Owner menyetujuinya, lalu Marketing dan Sales bekerja dari brief yang sama. Caption dan pesan yang tidak sesuai brief ditahan sistem sebelum sampai ke pelanggan.

| | |
|---|---|
| Dokumentasi API | https://flowkestra-api.vercel.app/docs |
| Status API | https://flowkestra-api.vercel.app/api/v1/sehat |
| Alamat dasar API | `https://flowkestra-api.vercel.app/api/v1` |

<!-- 8.6-frontend: tambahkan alamat aplikasi di tabel di atas, lalu tangkapan layar di bawahnya. -->

## Fitur utama

- **Profil dari halaman web.** AI mengisi draf profil perusahaan dari satu alamat halaman. Nama dan harga yang tidak tertulis di halaman dibuang, dan profil baru dipakai setelah dikonfirmasi Owner.
- **Brief dari chat.** AI mencari di web, mengisi brief, lalu menanyakan bagian yang masih kosong. Temuan yang kutipannya tidak ada di sumber dibuang.
- **Persetujuan Owner.** Hanya Owner yang dapat menyetujui brief. Perubahan sesudahnya menjadi versi baru, dan semua keputusan tercatat.
- **Tugas dan peta campaign.** Brief yang disetujui dibagi menjadi tugas Marketing dan Sales, lalu ditampilkan per tahap TOFU, MOFU, dan BOFU.
- **Caption dan pesan yang diperiksa.** Diskon, harga, kode promo, tanggal, dan kata terlarang dicocokkan dengan brief. Yang melanggar ditahan beserta alasannya.
- **Pelanggan yang tepat waktu.** Riwayat order dari CSV dipakai untuk mengelompokkan pelanggan. Yang tidak mengizinkan dihubungi atau belum waktunya beli tidak dibuatkan pesan.
- **Tautan dan evaluasi.** Kunjungan tautan, reach, dan order dibandingkan dengan target, lalu AI menjelaskan hasilnya.
- **Modul bisnis.** CRM, studio konten, landing page, dokumen, ruang proyek, dan asisten AI memakai login dan database yang sama. Konten yang akan keluar tetap diperiksa terhadap brief yang disetujui.

Harga, diskon, segmen pelanggan, dan status target dihitung kode, bukan AI. AI juga tidak punya akses untuk menyetujui atau mengirim apa pun.

## Tech stack

| Bagian | Teknologi |
|---|---|
| Backend | Python 3.12, FastAPI, Pydantic, SQLAlchemy, Alembic |
| Database | PostgreSQL 18 (Neon) |
| Model AI utama | DeepSeek V4.1 Flash lewat Fireworks |
| Model AI cadangan | Gemini 3.5 Flash-Lite |
| Riset dan pembacaan halaman web | Tavily |
| Frontend | Next.js, React, TypeScript, Tailwind CSS |
| Hosting | Vercel |
| Tes | pytest, GitHub Actions |

Versi library dikunci di [backend/requirements.txt](backend/requirements.txt) dan [frontend/package.json](frontend/package.json).

```text
backend/
  app/main.py    titik masuk FastAPI
  app/api/       endpoint dan hak akses
  app/agen/      proses AI dan pencarian web
  app/aturan/    harga, pemeriksaan aset, segmen, dan evaluasi
  app/db/        koneksi database, catatan aksi, dan model modul bisnis
  app/domain/    aturan modul bisnis, termasuk penjaga brief
  migrasi/       migrasi database
  tests/
frontend/        aplikasi Next.js
browser-service/ layanan Chromium terpisah untuk live browser dan ekspor PDF
kontrak/         openapi.json, dihasilkan dari backend
```

## Yang perlu dipasang

- Git
- Python 3.12
- PostgreSQL 18, lewat Docker atau [Neon](https://neon.com). Versi yang lebih lama tidak bisa dipakai, karena impor CSV memerlukan fitur baru di versi 18.
- Node.js 22, untuk frontend

Kunci API hanya diperlukan untuk fitur AI. Endpoint lainnya tetap berjalan tanpa kunci.

## Environment variable

Backend membaca `backend/.env`, sedangkan frontend membaca `frontend/.env.local`. Jangan commit kedua berkas itu.

**Backend, wajib diisi**

| Nama | Isi |
|---|---|
| `DATABASE_URL` | Alamat PostgreSQL untuk aplikasi. Di Neon, pakai alamat dengan pooler. |
| `DATABASE_URL_UNPOOLED` | Alamat PostgreSQL untuk migrasi. Di Neon, pakai alamat tanpa pooler. Di laptop, samakan dengan `DATABASE_URL`. |
| `TOKEN_SECRET` | Teks acak minimal 32 karakter untuk menandatangani token. |

**Backend, untuk fitur AI**

| Nama | Isi |
|---|---|
| `FIREWORKS_API_KEY` | Kunci model utama, dari [Fireworks](https://fireworks.ai). |
| `GEMINI_API_KEY` | Kunci model cadangan, dari [Google AI Studio](https://aistudio.google.com). |
| `TAVILY_API_KEY` | Kunci pencarian dan pembacaan halaman web, dari [Tavily](https://tavily.com). |

Salah satu kunci model sudah cukup untuk menjalankan fitur AI. Kalau keduanya diisi, Gemini dipakai saat Fireworks gagal.

**Backend, opsional**

| Nama | Nilai bawaan | Isi |
|---|---|---|
| `FRONTEND_ORIGIN` | `http://localhost:3000` | Alamat frontend yang boleh memanggil API dari browser, tanpa garis miring di akhir. |
| `FIREWORKS_MODEL` | `accounts/fireworks/models/deepseek-v4p1-flash-1214` | Model utama. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Model cadangan. |
| `ROOM_PROCESS_LIMIT` | `40` | Batas proses AI per ruang demo. |
| `DAILY_PROCESS_LIMIT` | `500` | Batas proses AI seluruh aplikasi per 24 jam. |
| `DEMO_LIMIT_PER_VISITOR` | `20` | Batas ruang demo baru per pengunjung per jam. |
| `DEMO_LIMIT_DAILY` | `300` | Batas ruang demo baru seluruh aplikasi per 24 jam. |
| `DEMO_SAMPLE_DATA` | `true` | Mengisi ruang demo baru dengan data contoh. Isi `false` untuk ruang kosong. |
| `WORKSPACE_AI_DAILY_LIMIT` | `100` | Batas permintaan AI modul bisnis per workspace per 24 jam. |
| `WORKSPACE_FILES_LIMIT_MB` | `25` | Jumlah ukuran berkas yang boleh disimpan satu workspace. |
| `ADMIN_EMAIL` | kosong | Alamat email yang boleh menjadi super admin. Kosong berarti tidak ada. |
| `OPENAI_API_KEY` | kosong | Hanya dipakai kalau model OpenAI dipilih khusus untuk sebuah agen. |
| `BROWSER_SERVICE_URL` | kosong | Alamat layanan `browser-service/` tanpa garis miring di akhir. |
| `BROWSER_SERVICE_SECRET` | kosong | Rahasia bersama (`Bearer`) untuk memanggil `browser-service/`. |
| `WORKSPACE_BROWSER_HOURLY_LIMIT` | `120` | Batas pemakaian live browser dan ekspor PDF per workspace per jam. |
| `BROWSER_HOURLY_LIMIT` | `600` | Batas pemakaian live browser dan ekspor PDF seluruh aplikasi per jam. |

Fitur live browser dan unduhan PDF memerlukan `browser-service/` beserta `BROWSER_SERVICE_URL` dan `BROWSER_SERVICE_SECRET`. Tanpa layanan ini, seluruh fitur lainnya tetap berjalan normal.

**Frontend**

| Nama | Isi |
|---|---|
| `NEXT_PUBLIC_API_URL` | Alamat backend tanpa `/api/v1`, misalnya `http://localhost:8000`. |

## Menjalankan di laptop

Perintah berikut untuk Linux, macOS, dan WSL.

### 1. Ambil kode

```bash
git clone https://github.com/YantUgli/flowkestra-ai.git
cd flowkestra-ai
```

### 2. Siapkan database

```bash
docker run --name flowkestra-db -e POSTGRES_PASSWORD=lokal -p 5432:5432 -d postgres:18
```

Kalau memakai Neon, buat project baru dengan PostgreSQL 18, lalu pakai kedua alamat koneksinya di langkah berikut.

### 3. Siapkan backend

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
```

Buka `.env`, lalu isi tiga baris ini. `TOKEN_SECRET` diisi dengan hasil perintah terakhir di atas.

```dotenv
DATABASE_URL=postgresql://postgres:lokal@localhost:5432/postgres
DATABASE_URL_UNPOOLED=postgresql://postgres:lokal@localhost:5432/postgres
TOKEN_SECRET=
```

### 4. Buat tabel, lalu jalankan backend

```bash
alembic upgrade head
uvicorn app.main:app --reload
```

Buka http://localhost:8000/api/v1/sehat. Balasannya `{"status":"ok","database":"ok"}`. Semua endpoint dapat dicoba di http://localhost:8000/docs.

### 5. Jalankan frontend

<!-- 8.6-frontend: isi langkah menjalankan frontend. -->

### Menjalankan tes backend

```bash
cd backend
source .venv/bin/activate
pytest -q
```

Tes menulis ke database di `.env`, jadi jangan arahkan ke database production. Tes tidak memerlukan kunci API.

## Contoh penggunaan

Contoh ini membuat ruang demo, mengganti profil contohnya, lalu meminta AI menyusun brief.

```bash
API=http://localhost:8000/api/v1

# Ruang demo dengan empat akun
DEMO=$(curl -s -X POST $API/demo)
token() { echo "$DEMO" | python3 -c "import json, sys; print(next(a['token'] for a in json.load(sys.stdin)['akun'] if a['peran'] == '$1'))"; }
OWNER=$(token owner)
KREATIF=$(token kreatif)

# Owner mengganti profil contoh, lalu mengonfirmasinya
curl -s -X PATCH $API/profil -H "Authorization: Bearer $OWNER" -H "Content-Type: application/json" -d '{
  "nama": "Kopi Contoh",
  "produk": [{"nama": "Kopi Susu Aren 1 Liter", "harga_normal": 80000}],
  "pembeli_utama": "Pekerja kantoran yang minum kopi setiap hari",
  "gaya_bahasa": "Santai dan hangat",
  "batas_diskon_persen": 20,
  "manfaat_boleh_diklaim": ["praktis disimpan di kulkas"],
  "kata_terlarang": ["termurah"],
  "no_wa": "6281200000000"
}'
curl -s -X POST $API/profil/konfirmasi -H "Authorization: Bearer $OWNER"

# Kreatif membuat campaign
CAMPAIGN=$(curl -s -X POST $API/campaign -H "Authorization: Bearer $KREATIF" -H "Content-Type: application/json" \
  -d '{"nama": "Promo Januari"}' | python3 -c "import json, sys; print(json.load(sys.stdin)['id'])")

# Kreatif meminta AI menyusun brief (memerlukan kunci API)
curl -sN -X POST $API/campaign/$CAMPAIGN/pesan -H "Authorization: Bearer $KREATIF" -H "Content-Type: application/json" \
  -d '{"isi": "Cari tren kopi susu literan, lalu usulkan audiens untuk promo diskon 10 persen."}'
```

Balasan proses AI dikirim bertahap:

```text
event: mulai
data: {"proses_id": "...", "jenis": "susun_brief"}

event: langkah
data: {"urutan": 2, "nama": "cari_web", "ringkasan": "Mencari \"tren kopi susu literan Indonesia\": 5 sumber", "status": "selesai"}

event: selesai
data: {"proses_id": "...", "hasil": {"brief_id": "...", "pesan": "Brief sudah terisi ..."}}
```

Kalau gagal, event terakhirnya `gagal` dengan kode dan pesan kesalahan.

Alur berikutnya:

1. Kreatif melengkapi brief, lalu mengajukannya.
2. Owner menyetujui brief dan membaginya menjadi tugas.
3. Marketing membuat caption dan tautan campaign.
4. Sales mengimpor order, lalu menyiapkan pesan WhatsApp.
5. Owner membaca hasil evaluasi.

Bentuk lengkap setiap permintaan dan balasan ada di [kontrak/openapi.json](kontrak/openapi.json).

## Akun demo

Tidak perlu mendaftar atau memakai kata sandi. `POST /demo` membuat ruang baru yang terpisah dari ruang pengunjung lain, lengkap dengan token untuk empat akun:

| Akun | Yang dapat dilakukan |
|---|---|
| Owner | Mengisi dan mengonfirmasi profil, menyetujui brief, membagi tugas, dan meminta penjelasan evaluasi |
| Tim Kreatif | Membuat campaign, lalu menyusun dan mengajukan brief |
| Tim Marketing | Membuat caption dan tautan campaign, serta mengimpor reach |
| Tim Sales | Mengimpor order, melihat pelanggan, dan menyiapkan pesan WhatsApp |

Ruang demo langsung berisi data contoh yang seluruhnya fiktif: profil usaha skincare yang sudah dikonfirmasi, campaign "Serum Desember" yang sudah selesai beserta hasilnya, dan riwayat order pelanggan. Tanggal order dihitung dari hari ruang dibuat, jadi pengelompokan pelanggannya selalu sesuai. Isinya ada di [backend/app/db/demo_data.py](backend/app/db/demo_data.py).

Di http://localhost:8000/docs atau [dokumentasi API publik](https://flowkestra-api.vercel.app/docs), jalankan `POST /api/v1/demo`, salin salah satu `token`, lalu tempel lewat tombol **Authorize**.

<!-- 8.6-frontend: jelaskan cara masuk dan berganti akun dari aplikasi. -->

## Lisensi dan ucapan terima kasih

Lisensi proyek ini belum ditetapkan.

Flowkestra dibuat untuk bidang Software Development di Tech League 2026, yang diselenggarakan GDGoC IPB. Terima kasih kepada pembuat proyek dan layanan di bagian [Tech stack](#tech-stack).

Cara berkontribusi ada di [CONTRIBUTING.md](CONTRIBUTING.md).
