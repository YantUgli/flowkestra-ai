"""Isi awal ruang demo: profil usaha, campaign Desember yang sudah selesai, dan riwayat order pelanggan.

Semua nama, nomor, dan angkanya fiktif. Tanggal campaign tetap, sedangkan order pelanggan dihitung mundur dari
hari ruang dibuat supaya pengelompokan pelanggan selalu sesuai.
"""
import json
import secrets
import uuid
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.aturan.brief import BriefContent
from app.aturan.harga import promo_price
from app.aturan.profil import ProductInfo, ProfileContent

SERUM = ProductInfo(nama="Serum Contoh 30 ml", harga_normal=129_000)
MOISTURIZER = ProductInfo(nama="Pelembap Contoh 50 ml", harga_normal=89_000)

PROFILE = ProfileContent(
    nama="Brand Contoh",
    produk=[SERUM, MOISTURIZER],
    pembeli_utama="Perempuan 20-30 tahun dengan kulit kusam",
    gaya_bahasa="Ramah, singkat, menyapa dengan Kak",
    batas_diskon_persen=15,
    manfaat_boleh_diklaim=["membantu melembapkan kulit", "membuat kulit terasa halus"],
    kata_terlarang=["memutihkan", "menyembuhkan", "instan"],
    no_wa="6280000000099",
)

BRIEF = BriefContent(
    nama_campaign="Serum Desember",
    tujuan="Menaikkan penjualan serum menjelang akhir tahun",
    audiens="Perempuan 20-30 tahun dengan kulit kusam",
    produk=SERUM.nama,
    harga_normal=SERUM.harga_normal,
    diskon_persen=10,
    diskon_sales_maks_persen=15,
    kode_promo="SERUMDES",
    channel=["Instagram", "TikTok", "WhatsApp"],
    anggaran_rupiah=3_000_000,
    tanggal_mulai=date(2026, 12, 1),
    tanggal_selesai=date(2026, 12, 25),
    target_reach=20_000,
    target_klik_wa=300,
    target_order=60,
)

# (peran, tahap, judul, rincian)
TASKS = [
    ("marketing", "tofu", "Unggah foto serum di Instagram", "Satu unggahan di awal Desember, lengkap dengan kode promo."),
    ("marketing", "tofu", "Buat video pemakaian serum di TikTok", "Video 20 detik yang memperlihatkan cara pakai serum."),
    ("marketing", "mofu", "Pasang tautan WhatsApp di Instagram dan TikTok",
     "Pakai tautan terpisah supaya kliknya bisa dihitung."),
    ("sales", "bofu", "Balas chat dari tautan campaign", "Jawab pertanyaan dan sebutkan kode SERUMDES."),
    ("sales", "bofu", "Tawarkan promo ke pelanggan lama", "Kirim pesan satu per satu ke pelanggan yang mengizinkan."),
]

CAPTION = (
    "Kulit terasa kering belakangan ini, Kak? Serum Contoh 30 ml membantu melembapkan kulit dan membuat kulit"
    " terasa halus. Pakai kode SERUMDES untuk diskon 10%, dari Rp129.000 jadi Rp116.100."
    " Berlaku 1 sampai 25 Desember 2026. Pesan lewat tautan di bio ya, Kak."
)
# nama pelanggan -> (diskon, isi pesan)
MESSAGES = {
    "Dewi": (10, "Halo Kak Dewi, serumnya masih ada? Sampai 25 Desember 2026 ada diskon 10% untuk Serum Contoh 30 ml,"
                 " jadi Rp116.100 dengan kode SERUMDES. Mau kami siapkan satu, Kak?"),
    "Bagas": (15, "Halo Kak Bagas, lama tidak pesan. Khusus untuk Kakak, Serum Contoh 30 ml diskon 15% jadi Rp109.650"
                  " sampai 25 Desember 2026. Mau kami kirim ke alamat yang sama?"),
}

# nama, boleh dihubungi, produk, order berapa hari lalu (lama ke baru), order terakhir dikomplain
CUSTOMERS = [
    ("Dewi", True, SERUM, [118, 78, 38], False),
    ("Lia", True, SERUM, [122, 80, 40], False),
    ("Yudi", True, SERUM, [114, 76, 39], False),
    ("Bagas", True, SERUM, [150, 115, 80], False),
    ("Sinta", True, MOISTURIZER, [85, 45, 5], False),
    ("Tono", True, SERUM, [95, 65, 33], True),
    ("Maya", True, MOISTURIZER, [50, 20], False),
    ("Raka", False, SERUM, [93, 63, 33], False),
    ("Nina", False, MOISTURIZER, [92, 62, 32], False),
]

# Pembeli dari kode promo belum pernah ditanya izinnya, jadi tidak muncul di daftar pelanggan Sales
PROMO_BUYERS = [
    "Ayu", "Beni", "Citra", "Danu", "Eka", "Fitri", "Gilang", "Hana", "Irfan", "Joko", "Kiki", "Laras", "Mira", "Oki",
    "Putri", "Rani", "Sari", "Tari", "Umi", "Vina", "Wulan", "Yani", "Zahra", "Anisa", "Bella", "Dimas", "Erna",
    "Farah", "Gita", "Indah", "Kartika", "Melati",
]
PROMO_ORDER_COUNT = 64

# Jumlah orang yang melihat, satu angka untuk setiap hari campaign
DAILY_REACH = [
    1240, 1120, 980, 860, 790, 720, 680, 640, 610, 590, 560, 540, 520, 500, 480, 460, 440, 420, 400, 380, 350, 320, 290,
    160, 150,
]
CLICKS = {"Instagram": 186, "TikTok": 132}


def _wib(month: int, day: int, hour: int, minute: int) -> datetime:
    return datetime(2026, month, day, hour, minute, tzinfo=timezone(timedelta(hours=7)))


def _dump(value) -> str:
    return json.dumps(value, ensure_ascii=False, default=str)


def _build_orders(today: date) -> tuple[list[dict], list[dict]]:
    """Menyusun pelanggan dan order: pembeli lama dihitung dari hari ini, pembeli promo di tanggal campaign."""
    customers, orders = [], []

    def add_order(number: str, day: date, phone: str, product: ProductInfo, total: int, code=None, complained=False):
        orders.append({
            "nomor": number, "tanggal": day, "no_hp": phone, "produk": product.nama, "total": total,
            "kode_promo": code, "dikomplain": complained,
        })

    for index, (name, allowed, product, days_ago, complained) in enumerate(CUSTOMERS, 1):
        phone = f"62800000000{index:02d}"
        customers.append({"nama": name, "no_hp": phone, "boleh": allowed})
        for days in days_ago:
            add_order(f"BC-{len(orders) + 1:03d}", today - timedelta(days=days), phone, product, product.harga_normal,
                      complained=complained and days == days_ago[-1])

    promo_phones = []
    for index, name in enumerate(PROMO_BUYERS, 1):
        promo_phones.append(f"62800000001{index:02d}")
        customers.append({"nama": name, "no_hp": promo_phones[-1], "boleh": False})
    days = (BRIEF.tanggal_selesai - BRIEF.tanggal_mulai).days + 1
    for index in range(PROMO_ORDER_COUNT):
        add_order(f"SD-{index + 1:03d}", BRIEF.tanggal_mulai + timedelta(days=index * days // PROMO_ORDER_COUNT),
                  promo_phones[index % len(promo_phones)], SERUM, promo_price(SERUM.harga_normal, BRIEF.diskon_persen),
                  code=BRIEF.kode_promo)
    return customers, orders


def fill_demo_room(conn: Connection, company_id: uuid.UUID, users: dict[str, uuid.UUID], today: date) -> None:
    """Mengisi ruang yang baru dibuat. Setiap tabel ditulis dengan satu perintah supaya ruang cepat terbuka."""
    profile_id, campaign_id, brief_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    log: list[dict] = []

    def add_log(role: str, action: str, kind: str, object_id: uuid.UUID, at: datetime, before=None, after=None):
        log.append({"pengguna_id": users[role], "aksi": action, "objek": kind, "objek_id": object_id, "pada": at,
                    "sebelum": before, "sesudah": after})

    conn.execute(
        text(
            "insert into profil (id, perusahaan_id, versi, status, isi, sumber, dikonfirmasi_oleh, dikonfirmasi_pada)"
            " values (:id, :company_id, 1, 'dikonfirmasi', cast(:isi as jsonb), cast(:sumber as jsonb), :user_id,"
            " :pada)"
        ),
        {
            "id": profile_id, "company_id": company_id, "user_id": users["owner"], "pada": _wib(11, 20, 9, 30),
            "isi": _dump(PROFILE.model_dump(mode="json")),
            "sumber": _dump({field: "manual" for field, value in PROFILE if value is not None}),
        },
    )
    add_log("owner", "konfirmasi_profil", "profil", profile_id, _wib(11, 20, 9, 30),
            {"status": "draf"}, {"status": "dikonfirmasi"})

    conn.execute(
        text(
            "insert into campaign (id, perusahaan_id, nama, dibuat_oleh, dibuat_pada)"
            " values (:id, :company_id, :nama, :user_id, :pada)"
        ),
        {"id": campaign_id, "company_id": company_id, "nama": BRIEF.nama_campaign, "user_id": users["kreatif"],
         "pada": _wib(11, 24, 9, 10)},
    )
    add_log("kreatif", "buat_campaign", "campaign", campaign_id, _wib(11, 24, 9, 10),
            after={"nama": BRIEF.nama_campaign})

    conn.execute(
        text(
            "insert into brief (id, campaign_id, versi, profil_id, status, isi, diputuskan_oleh, diputuskan_pada,"
            " dibuat_pada)"
            " values (:id, :campaign_id, 1, :profile_id, 'disetujui', cast(:isi as jsonb), :user_id, :diputuskan,"
            " :dibuat)"
        ),
        {"id": brief_id, "campaign_id": campaign_id, "profile_id": profile_id, "user_id": users["owner"],
         "isi": _dump(BRIEF.model_dump(mode="json")), "diputuskan": _wib(11, 26, 15, 5), "dibuat": _wib(11, 24, 9, 10)},
    )
    add_log("kreatif", "ajukan_brief", "brief", brief_id, _wib(11, 26, 10, 30),
            {"status": "draf"}, {"status": "menunggu"})
    add_log("owner", "setujui_brief", "brief", brief_id, _wib(11, 26, 15, 5),
            {"status": "menunggu"}, {"status": "disetujui", "catatan": None})

    conn.execute(
        text(
            "insert into tugas (brief_id, peran, tahap, judul, rincian, status)"
            " select :brief_id, peran, tahap, judul, rincian, 'selesai'"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(peran text, tahap text, judul text, rincian text)"
        ),
        {"brief_id": brief_id, "rows": _dump([dict(zip(("peran", "tahap", "judul", "rincian"), t)) for t in TASKS])},
    )
    add_log("owner", "susun_tugas", "brief", brief_id, _wib(11, 26, 15, 10), after={
        role: sum(task[0] == role for task in TASKS) for role in ("marketing", "sales")})

    customers, orders = _build_orders(today)
    conn.execute(
        text(
            "insert into pelanggan (perusahaan_id, nama, no_hp, boleh_dihubungi)"
            " select :company_id, nama, no_hp, boleh"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(nama text, no_hp text, boleh boolean)"
        ),
        {"company_id": company_id, "rows": _dump(customers)},
    )
    conn.execute(
        text(
            "insert into pesanan"
            " (perusahaan_id, pelanggan_id, nomor, tanggal, produk, jumlah, total, kode_promo, dikomplain)"
            " select :company_id, g.id, r.nomor, r.tanggal, r.produk, 1, r.total, r.kode_promo, r.dikomplain"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(nomor text, tanggal date, no_hp text, produk text,"
            " total int, kode_promo text, dikomplain boolean)"
            " join pelanggan g on g.perusahaan_id = :company_id and g.no_hp = r.no_hp"
        ),
        {"company_id": company_id, "rows": _dump(orders)},
    )

    assets = [{"id": uuid.uuid4(), "peran": "marketing", "jenis": "caption", "no_hp": None,
               "diskon": BRIEF.diskon_persen, "isi": CAPTION, "pada": _wib(11, 27, 10, 0)}]
    phones = {customer["nama"]: customer["no_hp"] for customer in customers}
    for index, (name, (discount, content)) in enumerate(MESSAGES.items()):
        assets.append({"id": uuid.uuid4(), "peran": "sales", "jenis": "pesan", "no_hp": phones[name],
                       "diskon": discount, "isi": content, "pada": _wib(12, 2, 10 + index, 0)})
    conn.execute(
        text(
            "insert into aset (id, brief_id, jenis, pelanggan_id, isi, diskon_persen, status, disetujui_oleh,"
            " disetujui_pada, dibuat_pada)"
            " select r.id, :brief_id, r.jenis, g.id, r.isi, r.diskon, 'dipakai',"
            " case r.peran when 'marketing' then cast(:marketing as uuid) else cast(:sales as uuid) end,"
            " r.pada + interval '10 minutes', r.pada"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(id uuid, peran text, jenis text, no_hp text, isi text,"
            " diskon int, pada timestamptz)"
            " left join pelanggan g on g.perusahaan_id = :company_id and g.no_hp = r.no_hp"
        ),
        {"brief_id": brief_id, "company_id": company_id, "marketing": users["marketing"], "sales": users["sales"],
         "rows": _dump(assets)},
    )
    for asset in assets:
        role, asset_id, at = asset["peran"], asset["id"], asset["pada"]
        add_log(role, f"buat_{asset['jenis']}", "aset", asset_id, at,
                after={"isi": asset["isi"], "diskon_persen": asset["diskon"], "status": "lolos"})
        add_log(role, "setujui_aset", "aset", asset_id, at + timedelta(minutes=10),
                {"status": "lolos"}, {"status": "disetujui"})
        add_log(role, "tandai_aset_dipakai", "aset", asset_id, at + timedelta(minutes=25),
                {"status": "disetujui"}, {"status": "dipakai"})

    links = [{"id": uuid.uuid4(), "kode": secrets.token_hex(4), "kanal": channel, "klik": clicks}
             for channel, clicks in CLICKS.items()]
    conn.execute(
        text(
            "insert into tautan (id, campaign_id, kode, kanal, tujuan, url)"
            " select id, :campaign_id, kode, kanal, 'whatsapp', :url"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(id uuid, kode text, kanal text)"
        ),
        {"campaign_id": campaign_id, "url": f"https://wa.me/{PROFILE.no_wa}", "rows": _dump(links)},
    )
    for link in links:
        add_log("marketing", "buat_tautan", "tautan", link["id"], _wib(11, 27, 10, 30),
                after={"kanal": link["kanal"], "tujuan": "whatsapp", "kode": link["kode"]})
    # Klik dibagi rata dari pagi hari pertama sampai sebelum hari terakhir berakhir
    conn.execute(
        text(
            "insert into kunjungan (tautan_id, pada)"
            " select r.id, cast(:mulai as timestamptz) + (n - 1) * (make_interval(days => :hari) / r.klik)"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(id uuid, klik int), generate_series(1, r.klik) as n"
        ),
        {"mulai": _wib(12, 1, 8, 0), "hari": len(DAILY_REACH) - 1, "rows": _dump(links)},
    )

    conn.execute(
        text(
            "insert into metrik (campaign_id, tanggal, sumber, reach)"
            " select :campaign_id, cast(:mulai as date) + cast(n - 1 as int), 'csv', reach"
            " from unnest(cast(:reach as int[])) with ordinality as r(reach, n)"
        ),
        {"campaign_id": campaign_id, "mulai": BRIEF.tanggal_mulai, "reach": DAILY_REACH},
    )

    log.sort(key=lambda entry: entry["pada"])
    conn.execute(
        text(
            "insert into log_aksi (perusahaan_id, pengguna_id, aksi, objek, objek_id, sebelum, sesudah, pada)"
            " select :company_id, pengguna_id, aksi, objek, objek_id, sebelum, sesudah, pada"
            " from jsonb_to_recordset(cast(:rows as jsonb)) as r(pengguna_id uuid, aksi text, objek text, objek_id uuid,"
            " sebelum jsonb, sesudah jsonb, pada timestamptz)"
        ),
        {"company_id": company_id, "rows": _dump(log)},
    )
