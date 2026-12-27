-- Skema database Flowkestra, draf 0.1. Diuji di PostgreSQL.
-- Pengguna tidak dihapus satu per satu. Menghapus perusahaan membersihkan seluruh ruang demo.
-- Isi brief dan profil disimpan sebagai jsonb dan divalidasi Pydantic di backend.

create table perusahaan (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  contoh boolean not null default false,           -- true untuk data contoh yang disalin ke ruang demo
  dibuat_pada timestamptz not null default now()
);

create table pengguna (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  nama text not null,
  peran text not null check (peran in ('owner','kreatif','marketing','sales')),
  unique (perusahaan_id, peran)                    -- demo: satu akun untuk setiap peran
);

create table profil (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  versi int not null,
  status text not null default 'draf' check (status in ('draf','dikonfirmasi')),
  isi jsonb not null,
  sumber jsonb not null default '{}',              -- asal setiap informasi: URL atau 'manual'
  dikonfirmasi_oleh uuid references pengguna on delete cascade,
  dikonfirmasi_pada timestamptz,
  unique (perusahaan_id, versi),
  check (status = 'draf' or (dikonfirmasi_oleh is not null and dikonfirmasi_pada is not null))
);

create table campaign (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  nama text not null,
  dibuat_oleh uuid not null references pengguna on delete cascade,
  dibuat_pada timestamptz not null default now()
);

create table brief (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  versi int not null,
  profil_id uuid not null references profil on delete cascade,       -- versi profil yang dipakai saat brief disusun
  status text not null default 'draf'
    check (status in ('draf','menunggu','perlu_revisi','disetujui','ditolak','digantikan')),
  isi jsonb not null default '{}',
  catatan text,
  diputuskan_oleh uuid references pengguna on delete cascade,
  diputuskan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (campaign_id, versi),
  check (status in ('draf','menunggu') or (diputuskan_oleh is not null and diputuskan_pada is not null))
);
create unique index brief_satu_aktif on brief (campaign_id) where status = 'disetujui';
create unique index brief_satu_dikerjakan on brief (campaign_id) where status in ('draf','menunggu','perlu_revisi');

create table proses (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  campaign_id uuid references campaign on delete cascade,
  pengguna_id uuid not null references pengguna on delete cascade,
  jenis text not null check (jenis in ('ekstrak_profil','susun_brief','susun_tugas','jawab_chat',
                                       'buat_caption','buat_pesan','jelaskan_evaluasi')),
  status text not null default 'berjalan' check (status in ('berjalan','selesai','gagal')),
  model text,
  token_masuk int not null default 0,
  token_keluar int not null default 0,
  galat text,
  mulai timestamptz not null default now(),
  selesai timestamptz
);
create unique index proses_satu_berjalan on proses (pengguna_id) where status = 'berjalan';

create table langkah (
  id uuid primary key default gen_random_uuid(),
  proses_id uuid not null references proses on delete cascade,
  urutan int not null,
  nama text not null,
  masukan jsonb,
  keluaran jsonb,
  status text not null check (status in ('selesai','diulang','gagal')),
  durasi_ms int not null,
  unique (proses_id, urutan)
);

create table pesan (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  ruang text not null check (ruang in ('kreatif','marketing','sales')),
  pengguna_id uuid references pengguna on delete cascade,            -- null berarti pesan dari AI
  proses_id uuid references proses on delete cascade,
  isi text not null,
  dibuat_pada timestamptz not null default now()
);

create table temuan (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  proses_id uuid not null references proses on delete cascade,
  pernyataan text not null,
  kutipan text not null,
  url text not null
);

create table tugas (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references brief on delete cascade,
  peran text not null check (peran in ('marketing','sales')),
  judul text not null,
  rincian text not null,
  status text not null default 'belum' check (status in ('belum','selesai'))
);

create table pelanggan (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  nama text not null,
  no_hp text not null check (no_hp ~ '^62[0-9]{8,13}$'),
  boleh_dihubungi boolean not null default false,
  unique (perusahaan_id, no_hp)
);

create table pesanan (
  id uuid primary key default gen_random_uuid(),
  perusahaan_id uuid not null references perusahaan on delete cascade,
  pelanggan_id uuid not null references pelanggan on delete cascade,
  nomor text not null,
  tanggal date not null,
  produk text not null,
  jumlah int not null check (jumlah > 0),
  total int not null check (total >= 0),           -- rupiah setelah diskon
  kode_promo text,
  dikomplain boolean not null default false,
  unique (perusahaan_id, nomor, produk)            -- impor ulang tidak menggandakan data
);

create table aset (
  id uuid primary key default gen_random_uuid(),
  brief_id uuid not null references brief on delete cascade,
  jenis text not null check (jenis in ('caption','pesan')),
  pelanggan_id uuid references pelanggan on delete cascade,
  isi text not null,
  diskon_persen int not null check (diskon_persen between 0 and 100),
  status text not null check (status in ('lolos','ditahan','disetujui','dipakai','kedaluwarsa')),
  pelanggaran jsonb not null default '[]',
  disetujui_oleh uuid references pengguna on delete cascade,
  disetujui_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  check ((jenis = 'pesan') = (pelanggan_id is not null)),
  check (status <> 'ditahan' or pelanggaran <> '[]'),
  check (status not in ('disetujui','dipakai') or (disetujui_oleh is not null and pelanggaran = '[]'))
);

create table tautan (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  kode text not null unique,
  kanal text not null,
  tujuan text not null check (tujuan in ('whatsapp','halaman')),
  url text not null check (url like 'https://%')
);

create table kunjungan (
  id bigint generated always as identity primary key,
  tautan_id uuid not null references tautan on delete cascade,
  pada timestamptz not null default now()
);

create table metrik (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  tanggal date not null,
  sumber text not null check (sumber in ('csv','instagram')),
  reach int not null check (reach >= 0),
  unique (campaign_id, tanggal, sumber)
);

create table evaluasi (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaign on delete cascade,
  proses_id uuid not null references proses on delete cascade,
  angka jsonb not null,                            -- salinan hasil hitungan saat penjelasan dibuat
  penjelasan text not null,
  saran text not null,
  dibuat_pada timestamptz not null default now()
);

create table log_aksi (
  id bigint generated always as identity primary key,
  perusahaan_id uuid not null references perusahaan on delete cascade,
  pengguna_id uuid references pengguna on delete cascade,            -- null berarti dilakukan sistem
  aksi text not null,
  objek text not null,
  objek_id uuid not null,
  sebelum jsonb,
  sesudah jsonb,
  pada timestamptz not null default now()
);

create index on brief (campaign_id);
create index on pesan (campaign_id, ruang, dibuat_pada);
create index on aset (brief_id);
create index on pesanan (perusahaan_id, kode_promo);
create index on kunjungan (tautan_id);
create index on log_aksi (perusahaan_id, pada);
