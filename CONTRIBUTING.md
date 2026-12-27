# Panduan kontribusi

## Alur

```bash
git switch main
git pull --ff-only
git switch -c tugas/3.4-layar-chat

# setelah commit, sebelum membuka pull request
git fetch origin
git merge origin/main
git push -u origin tugas/3.4-layar-chat
```

- Satu tugas, satu branch, satu pemegang. Usahakan selesai dalam satu hari.
- Kalau `git pull --ff-only` gagal, berarti ada commit di `main` lokal. Pindahkan ke branch, jangan dipaksa.
- Branch yang sudah di-push tidak di-rebase dan tidak di-force push.
- Pekerjaan paralel memakai `git worktree`, satu folder per branch.
- Perbaikan kecil tanpa nomor tugas memakai branch `perbaikan/<nama-singkat>`.

## Commit

Format mengikuti [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
feat(frontend): tambah layar chat (3.4)
```

| Jenis | Untuk |
|---|---|
| `feat` | Fitur baru |
| `fix` | Perbaikan kesalahan |
| `test` | Menambah atau memperbaiki tes |
| `refactor` | Merapikan kode tanpa mengubah perilaku |
| `docs` | Dokumentasi |
| `chore` | Konfigurasi, library, dan deploy |

Cakupan: `backend`, `frontend`, `kontrak`, atau `migrasi`. Angka di belakang adalah nomor tugas.

Satu commit punya satu penulis, jadi pesan commit tidak memuat `Co-authored-by`. Kalau tes `kebersihan` menemukannya, pindahkan perubahan ke branch baru dengan `git merge --squash`.

## Pull request

- Usahakan 100–300 baris, di luar berkas yang dihasilkan otomatis. Kalau lebih besar, pecah.
- Judul memakai format commit, karena menjadi pesan commit setelah digabung.
- Tes otomatis harus lulus. Digabung dengan **Squash and merge**, lalu branch dihapus.
- Respons review paling lambat 2 jam. Setelah itu, pembuat boleh menggabungkannya sendiri.
- Perubahan di `kontrak/`, `backend/migrasi/`, dan komponen bersama frontend selalu menunggu persetujuan satu orang lain.
- Pembuat pull request harus sudah membaca seluruh kodenya dan bisa menjelaskannya.

## Kalau terjadi konflik

1. Selesaikan di branch sendiri setelah `git merge origin/main`.
2. Kalau konfliknya di berkas milik orang lain, tanyakan pemegangnya. Jangan memilih salah satu sisi begitu saja.
3. Konflik di `kontrak/openapi.json` tidak disunting manual. Jalankan ulang `python skrip/buat_kontrak.py`.
4. Jalankan semua tes sebelum push.
