# Flowkestra Browser Service

Layanan HTTP mandiri berbasis Node.js dan headless Chrome untuk membuka halaman web publik atas permintaan backend Flowkestra, meneruskan klik/ketikan/gulir, serta merender HTML menjadi PDF. Semua koneksi Chrome melewati proxy internal yang menolak alamat jaringan privat dan lokal.

## Menjalankan di laptop

```bash
cd browser-service
npm ci
npx playwright-core install chromium-headless-shell
BROWSER_SERVICE_SECRET="isi-rahasia-minimal-32-karakter-di-sini" npm start
```

Nilai `BROWSER_SERVICE_SECRET` harus sama dengan `BROWSER_SERVICE_SECRET` di backend.

## Environment variable

| Nama | Nilai bawaan | Isi |
|---|---|---|
| `BROWSER_SERVICE_SECRET` | wajib | Kunci bersama dengan backend, minimal 32 karakter. |
| `PORT` | `3216` | Port HTTP tempat layanan mendengarkan. |
| `HOST` | `127.0.0.1` | Alamat host tempat layanan mendengarkan. |
| `MAX_SESSIONS` | `4` | Jumlah maksimum sesi browser yang berjalan bersamaan. |
| `CHROME_SANDBOX` | aktif | Isi `off` untuk mematikan sandbox Chrome di host yang tidak mendukungnya. |
| `CHROME_PATH` | kosong | Jalur berkas eksekusi Chrome/Chromium khusus jika tidak memakai bawaan Playwright. |

## Deploy ke Vercel

Layanan ini berjalan sebagai container dari `Dockerfile`, di project Vercel tersendiri dengan Root Directory `browser-service`.

| Variabel di project ini | Nilai |
|---|---|
| `BROWSER_SERVICE_SECRET` | Kunci yang sama dengan backend |
| `PORT` | `8080`, sama dengan `Dockerfile` |
| `MAX_SESSIONS` | `2` untuk memori 2 GB |

Jangan mengisi kunci database atau kunci lain di project ini, karena layanan ini membuka situs yang tidak dipercaya. Sandbox Chrome berjalan di container Vercel, jadi `CHROME_SANDBOX` tidak perlu diisi.

## Melanjutkan sesi

Vercel bisa menjalankan beberapa container sekaligus dan mematikannya saat sepi, jadi sesi di memori tidak bisa diandalkan. Setiap jawaban `navigate` dan `act` memuat `resume`, catatan terenkripsi berisi alamat, riwayat, dan cookie situs. Klien mengirimkannya lagi di permintaan berikutnya, lalu container mana pun bisa membuka halaman itu kembali.

Isian formulir yang belum dikirim dan data `localStorage` situs tidak ikut dilanjutkan.

## Menjalankan tes

```bash
cd browser-service
npm test
```
