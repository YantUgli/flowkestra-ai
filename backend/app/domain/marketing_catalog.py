"""1:1 port of built-in Fase 2 marketing catalogs, helpers & social review logic.

Sources:
- convex/lib/campaign_funnel.ts
- convex/lib/campaign_templates.ts
- convex/lib/brief_templates.ts
- convex/lib/foundation_cards.ts
- convex/lib/growth_checklist.ts
- convex/lib/strategy_sessions.ts
- convex/social_review.ts
"""
from copy import deepcopy
from datetime import datetime, timezone
import re
from typing import Any

DAY_KEY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

GROWTH_PILLARS: list[dict[str, str]] = [
    {"id": "groundworks", "letter": "G", "title": "Groundworks", "tagline": "Foundation, Positioning & Offer"},
    {"id": "reach", "letter": "R", "title": "Reach", "tagline": "Awareness, Demand Gen & Traffic"},
    {"id": "acquisition", "letter": "A", "title": "Acquisition", "tagline": "Lead Capture, CRM Ops & Outreach"},
    {"id": "conversion", "letter": "C", "title": "Conversion", "tagline": "Closing, Onboarding, Retention & Advocacy"},
    {"id": "expansion", "letter": "E", "title": "Expansion", "tagline": "Analytics, Experimentation & Growth Ops"},
]

GROWTH_CHECKLIST_SECTIONS: list[dict[str, str]] = [
    {"id": "gw_discovery", "pillar": "groundworks", "title": "1.1 Business Discovery & Baseline", "phase": "groundwork"},
    {"id": "gw_diagnostic", "pillar": "groundworks", "title": "1.2 Growth Diagnostic & Goal Alignment", "phase": "strategy"},
    {"id": "gw_positioning", "pillar": "groundworks", "title": "1.3 Core Positioning & Brand Identity", "phase": "groundwork"},
    {"id": "gw_pmf_offer", "pillar": "groundworks", "title": "1.4 ICP, Offer & Validation", "phase": "strategy"},
    {"id": "rc_inbound", "pillar": "reach", "title": "2.1 Inbound Marketing & Organic Discovery", "phase": "tactics"},
    {"id": "rc_paid", "pillar": "reach", "title": "2.2 Paid Media, Outbound Ads & Creators", "phase": "tactics"},
    {"id": "rc_pr_events", "pillar": "reach", "title": "2.3 PR, Events & Brand Experiences", "phase": "tactics"},
    {"id": "aq_revops", "pillar": "acquisition", "title": "3.1 Lead Capture, Scoring & CRM Ops", "phase": "groundwork"},
    {"id": "aq_sales", "pillar": "acquisition", "title": "3.2 Outbound Outreach & Lead Qualification", "phase": "tactics"},
    {"id": "cv_closing", "pillar": "conversion", "title": "4.1 Sales Closing & Commercial Execution", "phase": "tactics"},
    {"id": "cv_onboarding", "pillar": "conversion", "title": "4.2 Customer Onboarding & Time-to-Value", "phase": "groundwork"},
    {"id": "cv_retention", "pillar": "conversion", "title": "4.3 Account Management & Retention", "phase": "evaluation"},
    {"id": "cv_advocacy", "pillar": "conversion", "title": "4.4 Advocacy, Social Proof & Referrals", "phase": "tactics"},
    {"id": "ex_analytics", "pillar": "expansion", "title": "5.1 Growth Analytics, Attribution & Reporting", "phase": "evaluation"},
    {"id": "ex_cro", "pillar": "expansion", "title": "5.2 Experimentation & Conversion Optimization", "phase": "evaluation"},
    {"id": "ex_ops", "pillar": "expansion", "title": "5.3 Growth Tech Stack & Data Governance", "phase": "groundwork"},
]

CORE_FOUNDATION_STAGE_IDS = ["gw_discovery", "gw_positioning", "gw_pmf_offer", "aq_revops"]

FOUNDATION_CARD_DEFS: list[dict[str, str]] = [
    {"cardKey": "gw_company_profile", "stageId": "gw_discovery", "title": "Company & Team Profile", "hint": "Siapa Anda, bisnis apa yang dijalankan, dan penanggung jawab tiap area.", "segment": "all"},
    {"cardKey": "gw_offer_snapshot", "stageId": "gw_discovery", "title": "Value Proposition & Offer Snapshot", "hint": "Produk utama, rentang harga, dan manfaat inti bagi pembeli.", "segment": "all"},
    {"cardKey": "gw_market_snapshot", "stageId": "gw_discovery", "title": "Market Overview & Competitors", "hint": "Kondisi pasar saat ini dan alternatif yang dibandingkan pelanggan.", "segment": "all"},
    {"cardKey": "gw_b2c_buying_journey", "stageId": "gw_discovery", "title": "Consumer Buying Triggers", "hint": "Pemicu pembelian konsumen sehari-hari dan cara mereka membandingkan.", "segment": "b2c"},
    {"cardKey": "gw_value_proposition", "stageId": "gw_positioning", "title": "Positioning Statement", "hint": "Satu kalimat jelas bagaimana pelanggan mengingat brand Anda.", "segment": "all"},
    {"cardKey": "gw_moat_strategy", "stageId": "gw_positioning", "title": "Unique Selling Point", "hint": "Keunggulan utama yang sulit ditiru pesaing.", "segment": "all"},
    {"cardKey": "gw_brand_voice", "stageId": "gw_positioning", "title": "Brand Voice", "hint": "Gaya bahasa komunikasi dan daftar kata yang wajib dihindari.", "segment": "all"},
    {"cardKey": "gw_buying_committee", "stageId": "gw_positioning", "title": "Decision-Makers & Approvals", "hint": "Pihak yang menyetujui anggaran pembelian B2B.", "segment": "b2b"},
    {"cardKey": "gw_icp_firmographic", "stageId": "gw_pmf_offer", "title": "Target Customer Profile", "hint": "Profil pembeli ideal berdasarkan usia, peran, lokasi, atau skala usaha.", "segment": "all"},
    {"cardKey": "gw_icp_psychographic", "stageId": "gw_pmf_offer", "title": "Main Problem & Mindset", "hint": "Masalah terbesar yang paling mendorong pembeli mencari solusi.", "segment": "all"},
    {"cardKey": "gw_core_pricing", "stageId": "gw_pmf_offer", "title": "Pricing & Revenue Streams", "hint": "Model pendapatan, paket harga, dan skema promo utama.", "segment": "all"},
    {"cardKey": "gw_risk_reversal", "stageId": "gw_pmf_offer", "title": "Main Promise & Guarantees", "hint": "Janji layanan, garansi, atau kebijakan retur untuk menurunkan keraguan.", "segment": "all"},
    {"cardKey": "gw_competitor_matrix", "stageId": "gw_pmf_offer", "title": "Biggest Opportunity", "hint": "Celah pasar terbesar yang belum digarap pesaing.", "segment": "all"},
    {"cardKey": "aq_forms_rotators", "stageId": "aq_revops", "title": "Channels & Lead Capture", "hint": "Kanal utama penangkap lead: formulir, tautan WhatsApp, atau chatbot.", "segment": "all"},
    {"cardKey": "aq_pipeline_stages", "stageId": "aq_revops", "title": "Sales Pipeline Stages", "hint": "Tahapan deal dari prospek baru sampai transaksi selesai.", "segment": "all"},
    {"cardKey": "cv_proposals_slas", "stageId": "cv_closing", "title": "Quotes, Proposals & Approvals", "hint": "Aturan penawaran harga, masa berlaku, dan batas persetujuan diskon.", "segment": "all"},
    {"cardKey": "ex_tags_utms", "stageId": "ex_analytics", "title": "Tracking Links & Pixels", "hint": "Aturan penamaan UTM dan tautan pelacak kampanye.", "segment": "all"},
    {"cardKey": "ex_privacy_consent", "stageId": "ex_ops", "title": "Privacy & Opt-In Rules", "hint": "Aturan persetujuan kontak dan kepatuhan UU PDP.", "segment": "all"},
]

FOUNDATION_CARD_MAP = {c["cardKey"]: c for c in FOUNDATION_CARD_DEFS}

CAMPAIGN_FUNNEL_BLUEPRINTS: list[dict[str, Any]] = [
    {
        "key": "ig_wa_bridge",
        "title": "IG / FB ke WhatsApp",
        "summary": "Reel hook -> Landing page / Form -> Follow-up WA -> Transaksi.",
        "popular": True,
        "defaultGoal": "Mengubah audiens media sosial menjadi percakapan WhatsApp yang terukur.",
        "defaultOffer": "Konsultasi cepat atau penawaran promo khusus lewat WhatsApp.",
        "defaultAudience": "Pengikut hangat dan calon pembeli dari Instagram Reels atau Facebook.",
        "stages": [
            {"id": "attract", "label": "1. Attract", "cards": [
                {"id": "reel_hook", "code": "IG", "title": "Reel / Carousel Hook Post", "assetKind": "social_post", "toolLabel": "Media Studio", "goal": "Menarik perhatian dalam 2 detik pertama.", "hook": "Masih membalas pesan calon pembeli satu per satu tiap malam?", "draftBrief": "Format vertikal 9:16 atau carousel 5 slide dengan ajakan ke tautan bio.", "cta": "Komentar PROMO atau klik tautan di bio"},
                {"id": "launch_ad", "code": "AD", "title": "Launch Ad / Boost Slot", "assetKind": "external_ad", "toolLabel": "Meta Ads (External)", "goal": "Retargeting audiens 30 hari terakhir.", "hook": "Dapatkan penawaran sesuai kebutuhan langsung lewat WhatsApp.", "draftBrief": "Siapkan 1 visual statis dan 1 potongan video pendek.", "cta": "Kirim Pesan WhatsApp"},
            ]},
            {"id": "capture", "label": "2. Capture", "cards": [
                {"id": "landing_page", "code": "LP", "title": "Offer Landing Page", "assetKind": "landing_page", "toolLabel": "Landing Pages", "goal": "Menjelaskan penawaran dengan ringkas di layar ponsel.", "hook": "Jawaban jelas dan harga transparan dalam satu halaman.", "draftBrief": "Fokus 1 tombol utama di atas lipatan layar, 3 bukti nyata, dan FAQ singkat.", "cta": "Minta Penawaran"},
                {"id": "quote_form", "code": "FM", "title": "Quote Form / WA Link", "assetKind": "lead_form", "toolLabel": "Forms", "goal": "Mengumpulkan nama, nomor WhatsApp, dan kebutuhan utama.", "hook": "3 pertanyaan singkat untuk rekomendasi paling pas.", "draftBrief": "Arahkan hasil kirim ke WhatsApp dengan teks terisi.", "cta": "Kirim ke WhatsApp Saya"},
            ]},
            {"id": "nurture", "label": "3. Nurture", "cards": [
                {"id": "quiet_capture", "code": "QC", "title": "Quiet Campaign Capture", "assetKind": "quiet_capture", "toolLabel": "Quiet Capture", "goal": "Menyaring balasan kata kunci promo sebelum masuk Inbox utama.", "hook": "Balasan sambutan dengan tombol pilihan cepat.", "draftBrief": "Sediakan tombol Cek Harga dan Tanya Tim.", "cta": "Cek Harga / Tanya Tim"},
                {"id": "follow_up_broadcast", "code": "BC", "title": "Follow-Up Broadcast", "assetKind": "broadcast", "toolLabel": "Broadcasts", "goal": "Menghubungi ulang prospek yang belum membalas dalam 48 jam.", "hook": "Masih membandingkan pilihan untuk bulan ini?", "draftBrief": "1 pesan ramah dengan tautan tanya jawab singkat.", "cta": "Balas SIAP untuk jadwal"},
            ]},
            {"id": "convert", "label": "4. Convert", "cards": [
                {"id": "pipeline_revenue", "code": "$$", "title": "Pipeline & Won Revenue", "assetKind": "pipeline", "toolLabel": "Pipeline", "goal": "Mencatat deal dan omzet berdasarkan UTM kampanye.", "hook": "Pantau omzet nyata tanpa rekap manual.", "draftBrief": "Semua prospek berlabel UTM kampanye masuk ke papan penjualan.", "cta": "Buka Pipeline"},
            ]},
        ],
    },
    {
        "key": "quote_calculator",
        "title": "Quote Calculator",
        "summary": "Konten harga -> Landing page -> Form estimasi -> Follow-up WA -> Proposal.",
        "defaultGoal": "Menyaring prospek berniat tinggi dengan estimasi harga instan.",
        "defaultOffer": "Estimasi biaya transparan dalam 60 detik.",
        "defaultAudience": "Calon pembeli yang sedang membandingkan harga dan ruang lingkup.",
        "stages": [
            {"id": "attract", "label": "1. Attract", "cards": [
                {"id": "teaser_post", "code": "IG", "title": "Pricing Breakdown Post", "assetKind": "social_post", "toolLabel": "Media Studio", "goal": "Menjelaskan komponen biaya utama.", "hook": "Faktor apa saja yang memengaruhi harga akhir?", "draftBrief": "Ulas 3 faktor penentu biaya lalu arahkan ke kalkulator.", "cta": "Hitung estimasi sekarang"},
            ]},
            {"id": "capture", "label": "2. Capture", "cards": [
                {"id": "calc_page", "code": "LP", "title": "Estimate Landing Page", "assetKind": "landing_page", "toolLabel": "Landing Pages", "goal": "Mengarahkan pengunjung ke formulir estimasi.", "hook": "Dapatkan kisaran biaya dalam 3 langkah.", "draftBrief": "Tekankan kecepatan dan transparansi tanpa kewajiban beli.", "cta": "Mulai Hitung"},
                {"id": "calc_form", "code": "FM", "title": "Instant Quote Form", "assetKind": "lead_form", "toolLabel": "Forms", "goal": "Mencatat ruang lingkup dan nomor WhatsApp.", "hook": "Pilih paket untuk melihat estimasi awal.", "draftBrief": "Tambahkan harga per opsi di Forms.", "cta": "Lihat Estimasi"},
            ]},
            {"id": "nurture", "label": "3. Nurture", "cards": [
                {"id": "wa_followup", "code": "BC", "title": "Quote Follow-Up Broadcast", "assetKind": "broadcast", "toolLabel": "Broadcasts", "goal": "Menanyakan apakah estimasi perlu disesuaikan.", "hook": "Mau kami sesuaikan rincian estimasi Anda?", "draftBrief": "Pesan 2 kalimat menawarkan penyesuaian paket.", "cta": "Balas untuk revisi"},
            ]},
            {"id": "convert", "label": "4. Convert", "cards": [
                {"id": "pipeline_revenue", "code": "$$", "title": "Pipeline & Won Revenue", "assetKind": "pipeline", "toolLabel": "Pipeline", "goal": "Melacak rasio penawaran menjadi transaksi.", "hook": "Setiap estimasi tercatat ke papan penjualan.", "draftBrief": "Pantau nilai penawaran dan deal berhasil.", "cta": "Buka Pipeline"},
            ]},
        ],
    },
    {
        "key": "ctwa_express",
        "title": "Click-to-WA Ad",
        "summary": "Iklan IG/FB -> Percakapan WA 72 jam -> Tombol cepat -> Tim Sales.",
        "defaultGoal": "Memulai chat WhatsApp berintent tinggi langsung dari iklan.",
        "defaultOffer": "Balasan cepat dengan pilihan paket dan harga di WhatsApp.",
        "defaultAudience": "Pengguna ponsel yang lebih suka langsung bertanya lewat chat.",
        "stages": [
            {"id": "attract", "label": "1. Attract", "cards": [
                {"id": "ctwa_ad", "code": "AD", "title": "Click-to-WhatsApp Ad", "assetKind": "external_ad", "toolLabel": "Meta Ads (External)", "goal": "Mendorong klik chat langsung dari iklan.", "hook": "Ada pertanyaan sebelum pesan? Chat langsung di WhatsApp.", "draftBrief": "Siapkan pesan pembuka terisi untuk pelacakan kampanye.", "cta": "Kirim Pesan"},
            ]},
            {"id": "capture", "label": "2. Capture", "cards": [
                {"id": "wa_rotator", "code": "WA", "title": "Tracked WhatsApp Link", "assetKind": "rotator_link", "toolLabel": "Links", "goal": "Membagi klik ke admin aktif dengan UTM.", "hook": "Terhubung langsung ke tim yang tepat.", "draftBrief": "Aktifkan distribusi bergilir antar admin.", "cta": "Chat WhatsApp"},
            ]},
            {"id": "nurture", "label": "3. Nurture", "cards": [
                {"id": "reminder_bc", "code": "BC", "title": "24h Window Reminder", "assetKind": "broadcast", "toolLabel": "Broadcasts", "goal": "Mengingatkan sebelum jendela balasan berakhir.", "hook": "Masih ada pertanyaan seputar slot promo?", "draftBrief": "Singkat, jelas, mudah dibalas satu kata.", "cta": "Balas untuk lanjut"},
            ]},
            {"id": "convert", "label": "4. Convert", "cards": [
                {"id": "pipeline_revenue", "code": "$$", "title": "Pipeline & Won Revenue", "assetKind": "pipeline", "toolLabel": "Pipeline", "goal": "Mengukur omzet langsung dari iklan chat.", "hook": "Lihat hasil nyata setiap iklan Click-to-WA.", "draftBrief": "Tandai setiap deal dengan UTM iklan.", "cta": "Buka Pipeline"},
            ]},
        ],
    },
    {
        "key": "free_guide_nurture",
        "title": "Free Guide Nurture",
        "summary": "Konten -> Halaman unduh panduan -> Broadcast -> Jadwal konsultasi.",
        "defaultGoal": "Membangun kepercayaan lewat panduan praktis sebelum penawaran.",
        "defaultOffer": "Checklist PDF praktis gratis sesuai masalah utama audiens.",
        "defaultAudience": "Calon pembeli tahap riset yang ingin bukti kejelasan.",
        "stages": [
            {"id": "attract", "label": "1. Attract", "cards": [
                {"id": "guide_post", "code": "IG", "title": "Guide Teaser Post", "assetKind": "social_post", "toolLabel": "Media Studio", "goal": "Mengajak audiens menyimpan dan meminta panduan.", "hook": "Kami merangkum langkah praktis dalam 2 halaman checklist.", "draftBrief": "Tampilkan pratinjau halaman pertama panduan.", "cta": "Ambil panduan gratis"},
            ]},
            {"id": "capture", "label": "2. Capture", "cards": [
                {"id": "optin_page", "code": "LP", "title": "Guide Opt-In Page", "assetKind": "landing_page", "toolLabel": "Landing Pages", "goal": "Mengonversi pembaca menjadi kontak WhatsApp/email.", "hook": "Panduan dikirim langsung ke WhatsApp Anda.", "draftBrief": "Tampilkan 3 poin isi panduan dan formulir singkat.", "cta": "Kirim Panduan"},
            ]},
            {"id": "nurture", "label": "3. Nurture", "cards": [
                {"id": "nurture_bc", "code": "BC", "title": "Follow-Up Value Broadcast", "assetKind": "broadcast", "toolLabel": "Broadcasts", "goal": "Menanyakan progres baca dan mengundang diskusi.", "hook": "Bagian mana yang paling relevan untuk tim Anda?", "draftBrief": "Kirim 1 tips tambahan dan opsi jadwal panggilan.", "cta": "Balas DISKUSI"},
            ]},
            {"id": "convert", "label": "4. Convert", "cards": [
                {"id": "pipeline_revenue", "code": "$$", "title": "Pipeline & Won Revenue", "assetKind": "pipeline", "toolLabel": "Pipeline", "goal": "Melacak pembaca yang menjadi pelanggan.", "hook": "Setiap panggilan terjadwal terhubung ke pipeline.", "draftBrief": "Monitor konversi dari lead magnet.", "cta": "Buka Pipeline"},
            ]},
        ],
    },
]

CAMPAIGN_FUNNEL_BLUEPRINT_MAP = {bp["key"]: bp for bp in CAMPAIGN_FUNNEL_BLUEPRINTS}

BUILT_IN_CAMPAIGN_TEMPLATES: list[dict[str, Any]] = [
    {
        "slug": "lead_gen_sprint",
        "title": "Lead-Gen Sprint",
        "summary": "Kampanye cepat untuk menangkap lead dengan satu penawaran fokus.",
        "defaultGoal": "Menangkap prospek berkualitas lewat halaman penawaran dan follow-up WA.",
        "deliverables": [
            {"title": "Offer & Hook One-Pager", "folder": "offer", "description": "Audiens target, masalah utama, janji penawaran, dan target angka."},
            {"title": "Landing Page Brief", "folder": "funnel", "description": "Struktur hero, bukti, FAQ, dan tombol aksi utama."},
            {"title": "Lead Form Copy", "folder": "funnel", "description": "Pertanyaan kualifikasi singkat dan pesan terima kasih."},
            {"title": "WhatsApp Follow-Up Message", "folder": "messaging", "description": "Balasan pertama dan pesan pengingat ramah."},
            {"title": "Paid & Organic Ad Angles", "folder": "content", "description": "3 sampai 5 sudut pembuka konten dan teks iklan."},
        ],
    },
    {
        "slug": "product_launch",
        "title": "Product / Service Launch",
        "summary": "Paket peluncuran terstruktur dari positioning sampai FAQ keberatan.",
        "defaultGoal": "Memperkenalkan produk baru dan mendorong pembeli pertama.",
        "deliverables": [
            {"title": "Launch Positioning Brief", "folder": "positioning", "description": "Pembeda utama dan jadwal peluncuran."},
            {"title": "Hero Landing Page Copy", "folder": "funnel", "description": "Headline nilai, manfaat, harga, dan tombol pesan."},
            {"title": "Announcement Social Posts", "folder": "content", "description": "Teaser, hari peluncuran, dan cerita di balik layar."},
            {"title": "Launch Broadcast Sequence", "folder": "messaging", "description": "Pesan akses awal, hari H, dan pengingat terakhir."},
            {"title": "FAQ & Objection Sheet", "folder": "offer", "description": "Jawaban singkat atas pertanyaan harga dan garansi."},
        ],
    },
    {
        "slug": "promo_blast",
        "title": "Promo / Holiday Blast",
        "summary": "Sprint promo berjangka waktu singkat untuk mendorong pesanan cepat.",
        "defaultGoal": "Meningkatkan konversi pada jendela promo terbatas.",
        "deliverables": [
            {"title": "Offer Terms & Hook", "folder": "offer", "description": "Syarat promo, batas diskon, dan periode berlaku."},
            {"title": "Teaser Message", "folder": "messaging", "description": "Pemberitahuan awal sebelum promo dibuka."},
            {"title": "Main Promo Broadcast", "folder": "messaging", "description": "Pesan utama promo dan tombol balas cepat."},
            {"title": "Last-Call Reminder", "folder": "messaging", "description": "Pengingat jam terakhir sebelum promo selesai."},
            {"title": "Promo Banner & Caption", "folder": "content", "description": "Teks banner visual dan caption media sosial."},
        ],
    },
    {
        "slug": "webinar_event",
        "title": "Webinar / Event Push",
        "summary": "Rangkaian kampanye pendaftaran acara sampai follow-up rekaman.",
        "defaultGoal": "Mengisi kursi acara dan mengonversi peserta ke sesi konsultasi.",
        "deliverables": [
            {"title": "Event Hook & Agenda", "folder": "campaign", "description": "Janji acara, pembicara, dan jadwal sesi."},
            {"title": "Registration Page Brief", "folder": "funnel", "description": "Manfaat hadir dan formulir pendaftaran ringkas."},
            {"title": "Invite Social Posts", "folder": "content", "description": "Pengumuman tanggal, highlight topik, dan pengingat H-1."},
            {"title": "Reminder Sequence", "folder": "messaging", "description": "Konfirmasi daftar serta pengingat 24 jam dan 1 jam."},
            {"title": "Post-Event Replay Follow-Up", "folder": "messaging", "description": "Ucapan terima kasih, tautan rekaman, dan langkah lanjutan."},
        ],
    },
]

BUILT_IN_BRIEF_TEMPLATES: list[dict[str, Any]] = [
    {
        "slug": "landing_page",
        "briefType": "landing_page",
        "title": "Landing Page",
        "summary": "Janji utama, masalah pembeli, penawaran, bukti, dan tombol aksi.",
        "groups": [
            {"heading": "Hero & Promise", "hint": "Yang dibaca pengunjung dalam 5 detik pertama", "cards": [
                {"cardId": "lp_headline", "title": "Headline & Opening Promise", "hint": "Satu kalimat janji utama.", "foundationCardKey": "gw_value_proposition", "segment": "all"},
                {"cardId": "lp_audience", "title": "Who It's For", "hint": "Profil pengunjung utama.", "foundationCardKey": "gw_icp_firmographic", "segment": "all"},
                {"cardId": "lp_pain", "title": "Problem We Solve", "hint": "Masalah utama yang diselesaikan.", "foundationCardKey": "gw_icp_psychographic", "segment": "all"},
            ]},
            {"heading": "Story & Proof", "hint": "Penawaran inti dan alasan percaya", "cards": [
                {"cardId": "lp_offer", "title": "Main Offer & Pricing", "hint": "Paket dan kisaran harga.", "foundationCardKey": "gw_offer_snapshot", "segment": "all"},
                {"cardId": "lp_proof", "title": "Proof & Guarantees", "hint": "Janji layanan atau garansi.", "foundationCardKey": "gw_risk_reversal", "segment": "all"},
            ]},
            {"heading": "Action & Notes", "hint": "CTA dan gaya bahasa", "cards": [
                {"cardId": "lp_cta", "title": "Call to Action", "hint": "Label tombol utama dan tujuan klik.", "segment": "all"},
                {"cardId": "lp_notes", "title": "Brand Voice & Design Notes", "hint": "Nada bicara dan arahan visual.", "foundationCardKey": "gw_brand_voice", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "campaign_broadcast",
        "briefType": "campaign_broadcast",
        "title": "Campaign / Broadcast",
        "summary": "Brief pesan promo WhatsApp/email dengan urutan kirim dan CTA.",
        "groups": [
            {"heading": "Offer & Audience", "hint": "Penerima pesan dan penawaran", "cards": [
                {"cardId": "cb_audience", "title": "Who It's For", "hint": "Segmen penerima.", "foundationCardKey": "gw_icp_firmographic", "segment": "all"},
                {"cardId": "cb_offer", "title": "Main Offer & Hook", "hint": "Alasan bertindak sekarang.", "foundationCardKey": "gw_offer_snapshot", "segment": "all"},
            ]},
            {"heading": "Message Sequence", "hint": "Isi pesan singkat", "cards": [
                {"cardId": "cb_teaser", "title": "Opening Teaser", "hint": "Pembuka 1 sampai 2 kalimat.", "segment": "all"},
                {"cardId": "cb_main", "title": "Main Copy & CTA", "hint": "Isi inti dan cara membalas.", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "social_posts",
        "briefType": "social_posts",
        "title": "Social Posts",
        "summary": "Paket konten media sosial lengkap dengan hook, caption, dan CTA.",
        "groups": [
            {"heading": "Direction", "hint": "Arah visual dan gaya bahasa", "cards": [
                {"cardId": "sp_angle", "title": "Core Angle & Hook", "hint": "Sudut bahasan utama.", "foundationCardKey": "gw_value_proposition", "segment": "all"},
                {"cardId": "sp_voice", "title": "Brand Voice", "hint": "Gaya bahasa dan larangan kata.", "foundationCardKey": "gw_brand_voice", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "pitch_deck",
        "briefType": "pitch_deck",
        "title": "Pitch Deck",
        "summary": "Kerangka presentasi solusi untuk klien atau mitra bisnis.",
        "groups": [
            {"heading": "Narrative", "hint": "Masalah, solusi, dan pembeda", "cards": [
                {"cardId": "pd_problem", "title": "Buyer Problem", "hint": "Tantangan klien.", "foundationCardKey": "gw_icp_psychographic", "segment": "all"},
                {"cardId": "pd_usp", "title": "Why Us", "hint": "Keunggulan utama.", "foundationCardKey": "gw_moat_strategy", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "blog_article",
        "briefType": "blog_article",
        "title": "Blog Article",
        "summary": "Brief artikel edukasi SEO dengan fokus niat pencari.",
        "groups": [
            {"heading": "Topic & Outline", "hint": "Kata kunci dan struktur bacaan", "cards": [
                {"cardId": "ba_audience", "title": "Target Reader", "hint": "Pembaca utama artikel.", "foundationCardKey": "gw_icp_firmographic", "segment": "all"},
                {"cardId": "ba_points", "title": "Key Takeaways", "hint": "3 sampai 5 poin inti.", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "youtube_script",
        "briefType": "youtube_script",
        "title": "YouTube Script",
        "summary": "Alur naskah video panjang dari hook sampai ajakan aksi.",
        "groups": [
            {"heading": "Script Blocks", "hint": "Pembuka, isi, dan penutup", "cards": [
                {"cardId": "yt_hook", "title": "Opening Hook (30s)", "hint": "Alasan penonton bertahan.", "segment": "all"},
                {"cardId": "yt_cta", "title": "Outro & Next Step", "hint": "Ajakan klik atau komentar.", "segment": "all"},
            ]},
        ],
    },
]

BUILT_IN_STRATEGY_TEMPLATES: list[dict[str, Any]] = [
    {
        "slug": "competitor_map",
        "title": "Competitor & Positioning Map",
        "summary": "Peta pesaing nyata, penawaran/harga, kelemahan, dan celah pembeda.",
        "shelf": "research",
        "cycleStage": "research",
        "scope": "company",
        "defaultSchedule": "quarterly",
        "groups": [
            {"heading": "1. Market & Rivals", "hint": "Alternatif yang dibandingkan pembeli", "cards": [
                {"cardId": "comp_market", "title": "Market Snapshot", "hint": "Kondisi pasar terkini.", "foundationCardKey": "gw_market_snapshot", "memoryKind": "client_fact", "segment": "all"},
                {"cardId": "comp_rivals", "title": "Top 3-5 Rivals", "hint": "Nama pesaing, harga, dan pesan inti.", "memoryKind": "client_fact", "segment": "all"},
            ]},
            {"heading": "2. Weak Spots & Wedge", "hint": "Celah yang bisa dimenangkan", "cards": [
                {"cardId": "comp_wedge", "title": "Your Sharpest Wedge", "hint": "Posisi pembeda utama.", "foundationCardKey": "gw_competitor_matrix", "memoryKind": "decision", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "growth_roadmap_90d",
        "title": "90-Day Growth Roadmap",
        "summary": "Rencana prioritas 90 hari dari target utama hingga eksekusi mingguan.",
        "shelf": "planning",
        "cycleStage": "strategy",
        "scope": "company",
        "defaultSchedule": "quarterly",
        "groups": [
            {"heading": "1. Goal & Focus", "hint": "Target kuartal ini", "cards": [
                {"cardId": "rm_goal", "title": "Top 90-Day Goal", "hint": "Satu metrik paling penting.", "memoryKind": "decision", "segment": "all"},
                {"cardId": "rm_channels", "title": "Priority Channels", "hint": "Kanal utama bulan 1 sampai 3.", "foundationCardKey": "aq_forms_rotators", "memoryKind": "decision", "segment": "all"},
            ]},
        ],
    },
    {
        "slug": "weekly_report",
        "title": "Weekly Growth Pulse",
        "summary": "Evaluasi mingguan angka lead, konversi, dan eksperimen berikutnya.",
        "shelf": "reporting",
        "cycleStage": "reporting",
        "scope": "company",
        "defaultSchedule": "weekly",
        "groups": [
            {"heading": "1. Scoreboard", "hint": "Ringkasan hasil minggu ini", "cards": [
                {"cardId": "wr_wins", "title": "What Worked", "hint": "Konten atau kampanye dengan hasil terbaik.", "memoryKind": "client_fact", "segment": "all"},
                {"cardId": "wr_next", "title": "Next Week Actions", "hint": "Tiga fokus tindakan minggu depan.", "memoryKind": "decision", "segment": "all"},
            ]},
        ],
    },
]


def strip_markdown_snippet(raw: str | None) -> str:
    if not raw:
        return ""
    text = raw.replace("\r\n", "\n")
    text = re.sub(r"```[^\n]*\n?([\s\S]*?)```", r"\1", text)
    text = re.sub(r"^\s{0,3}#{1,6}\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\s*>\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"^\s*(?:[-*+•]|\d+[.)])\s+", "", text, flags=re.MULTILINE)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"`([^`\n]+)`", r"\1", text)
    text = re.sub(r"\*{1,3}([^*\n]+)\*{1,3}", r"\1", text)
    text = re.sub(r"__([^_\n]+)__", r"\1", text)
    text = re.sub(r"[`*]+", "", text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_utm_slug(raw: str | None) -> str:
    if not raw:
        return ""
    cleaned = re.sub(r"[^a-z0-9]+", "_", raw.strip().lower())
    return cleaned.strip("_")


def slugify_campaign_name(raw: str) -> str:
    slug = normalize_utm_slug(raw)[:48].rstrip("_")
    return slug or f"campaign_{int(datetime.now(timezone.utc).timestamp())}"


def card_matches_customer_focus(card_segment: str, customer_type: str = "both") -> bool:
    if customer_type == "both" or card_segment == "all":
        return True
    return card_segment == customer_type


def build_synced_foundation_markdown(stage_title: str, cards: list[dict[str, str]]) -> str:
    lines = [f"# {stage_title}", ""]
    for card in cards:
        content = (card.get("content") or "").strip()
        if not content:
            continue
        lines.append(f"## {card['title']}")
        lines.append(content)
        lines.append("")
    return "\n".join(lines).strip()


def build_initial_funnel_state(
    blueprint_key: str,
    campaign_name: str,
    utm_slug: str,
    goal: str | None = None,
    offer: str | None = None,
) -> dict[str, Any]:
    bp = CAMPAIGN_FUNNEL_BLUEPRINT_MAP.get(blueprint_key)
    if bp:
        stages = deepcopy(bp["stages"])
        for stage in stages:
            for card in stage["cards"]:
                card["status"] = "live" if card["assetKind"] == "pipeline" else "not_started"
                card["owner"] = "Sales Team" if card["assetKind"] == "pipeline" else "Unassigned"
                card["dueDate"] = ""
                if card["assetKind"] == "pipeline":
                    card["linkedAssetTitle"] = f"Tracking utm: {utm_slug}"
                    card["linkedAssetMode"] = "campaign_owned"
        return {
            "funnel_blueprint": bp["key"],
            "master_brief": {
                "goal": (goal or "").strip() or bp["defaultGoal"],
                "audience": bp["defaultAudience"],
                "offer": (offer or "").strip() or bp["defaultOffer"],
                "guardrails": "Bahasa jelas, ramah, tanpa janji berlebihan.",
                "timeline": "Bulan ini",
                "budget": "Akan dikonfirmasi",
                "owner": "Tim internal",
                "dueDate": "",
                "briefStatus": "draft",
            },
            "funnel_steps": stages,
        }
    return {
        "funnel_blueprint": "custom",
        "master_brief": {
            "goal": (goal or "").strip() or f"Rencana dan evaluasi {campaign_name}.",
            "audience": "Tentukan segmen pembeli utama.",
            "offer": (offer or "").strip() or "Jelaskan penawaran utama kampanye.",
            "guardrails": "Sesuai gaya bahasa brand.",
            "timeline": "Bulan ini",
            "budget": "Akan dikonfirmasi",
            "owner": "Tim internal",
            "dueDate": "",
            "briefStatus": "draft",
        },
        "funnel_steps": [
            {"id": "attract", "label": "1. Attract", "cards": [{"id": "hook_post", "code": "IG", "title": "Main Traffic Post", "assetKind": "social_post", "toolLabel": "Media Studio", "status": "not_started", "goal": "Menarik klik awal.", "hook": "", "draftBrief": "", "cta": "", "owner": "Unassigned", "dueDate": ""}]},
            {"id": "capture", "label": "2. Capture", "cards": [{"id": "capture_page", "code": "LP", "title": "Offer Landing Page", "assetKind": "landing_page", "toolLabel": "Landing Pages", "status": "not_started", "goal": "Menjelaskan penawaran.", "hook": "", "draftBrief": "", "cta": "", "owner": "Unassigned", "dueDate": ""}]},
            {"id": "nurture", "label": "3. Nurture", "cards": [{"id": "nurture_followup", "code": "BC", "title": "Follow-Up Message", "assetKind": "broadcast", "toolLabel": "Broadcasts", "status": "not_started", "goal": "Menindaklanjuti lead.", "hook": "", "draftBrief": "", "cta": "", "owner": "Unassigned", "dueDate": ""}]},
            {"id": "convert", "label": "4. Convert", "cards": [{"id": "pipeline_revenue", "code": "$$", "title": "Pipeline & Won Revenue", "assetKind": "pipeline", "toolLabel": "Pipeline", "status": "live", "goal": "Melacak omzet kampanye.", "hook": "", "draftBrief": "", "cta": "Buka Pipeline", "owner": "Sales Team", "dueDate": "", "linkedAssetTitle": f"Tracking utm: {utm_slug}", "linkedAssetMode": "campaign_owned"}]},
        ],
    }


def validate_day_key(raw: str) -> str | None:
    trimmed = (raw or "").strip()
    if not DAY_KEY_RE.match(trimmed):
        return None
    try:
        datetime.strptime(trimmed, "%Y-%m-%d")
        return trimmed
    except ValueError:
        return None


def classify_post_review_bucket(status: str, review_note: str | None, reviewed_at: str | None) -> str:
    has_note = bool((review_note or "").strip())
    if status == "needs_review" and has_note:
        return "changes_requested"
    if status in {"approved", "published"} or (status == "scheduled" and bool(reviewed_at) and not has_note):
        return "approved"
    return "waiting"


def is_post_in_review_link_scope(post: dict[str, Any], link: dict[str, Any]) -> bool:
    if post.get("status") == "failed":
        return False
    if link.get("campaign_id") and post.get("campaign_id") != link.get("campaign_id"):
        return False
    if not link.get("include_ideas") and post.get("status") == "idea":
        return False
    start_date = link.get("start_date")
    end_date = link.get("end_date")
    if start_date or end_date:
        raw_date = post.get("scheduled_at") or (
            post.get("published_at") if post.get("status") == "published" else None
        )
        day_key = (raw_date or "")[:10]
        if not DAY_KEY_RE.match(day_key):
            return False
        if start_date and day_key < start_date:
            return False
        if end_date and day_key > end_date:
            return False
    return True


def compute_review_counts(posts: list[dict[str, Any]]) -> dict[str, int]:
    waiting = 0
    approved = 0
    changes = 0
    for p in posts:
        bucket = classify_post_review_bucket(
            p.get("status") or "draft", p.get("review_note"), p.get("reviewed_at")
        )
        if bucket == "approved":
            approved += 1
        elif bucket == "changes_requested":
            changes += 1
        else:
            waiting += 1
    return {
        "total": len(posts),
        "waiting": waiting,
        "approved": approved,
        "changes_requested": changes,
    }


def prefill_brief_groups(
    template_groups: list[dict[str, Any]],
    foundation_values: dict[str, str],
) -> tuple[list[dict[str, Any]], list[str]]:
    groups_out: list[dict[str, Any]] = []
    sources: list[str] = []
    for grp in template_groups:
        cards_out: list[dict[str, Any]] = []
        for card in grp.get("cards", []):
            fkey = card.get("foundationCardKey")
            prefill_val = (foundation_values.get(fkey, "") if fkey else "").strip()
            if prefill_val and fkey and fkey not in sources:
                sources.append(fkey)
            cards_out.append(
                {
                    "cardId": card["cardId"],
                    "title": card["title"],
                    "hint": card.get("hint", ""),
                    "placeholder": card.get("placeholder", ""),
                    "foundationCardKey": fkey,
                    "segment": card.get("segment", "all"),
                    "content": prefill_val,
                    "prefilledFromFoundation": bool(prefill_val),
                }
            )
        groups_out.append({"heading": grp["heading"], "hint": grp.get("hint", ""), "cards": cards_out})
    return groups_out, sources
