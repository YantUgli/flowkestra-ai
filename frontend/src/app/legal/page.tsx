import Link from "next/link";
import { BrandMark } from "@/components/Icons";

export default function LegalPage() {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)]">
      <header className="flex h-16 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark className="h-7 w-7" />
          <span className="font-[family-name:var(--font-display)] text-lg font-semibold">
            Flowkestra
          </span>
        </Link>
        <Link href="/auth" className="fk-btn fk-btn-secondary fk-btn-sm">
          Kembali ke Aplikasi
        </Link>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-8">
        <header className="space-y-2 border-b border-[var(--border)] pb-6">
          <h1 className="text-3xl font-bold">Kebijakan Privasi & Ketentuan Layanan</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Mengacu pada UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP) dan PP No.
            33 Tahun 2026.
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">1. Data yang Diproses</h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Flowkestra menyimpan data akun (nama, alamat email, hash kata sandi), konfigurasi
            workspace, dokumen Knowledge Vault, memori perusahaan dan personal, aturan operasional,
            SOP, serta jejak audit keputusan (Decision Lineage). Flowkestra memblokir penyimpanan
            API key, token rahasia, dan nomor kartu pembayaran pada memori perusahaan secara
            otomatis.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">2. Hak Akses dan Isolasi Workspace</h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Setiap data diisolasi berdasarkan `workspace_id`. Dokumen dan memori mendukung cakupan
            akses `org`, `team`, dan `restricted`. Rekam bertanda `restricted` hanya dapat dibaca
            oleh pemilik (`owner`) dan administrator (`admin`) workspace.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">3. Transparansi Ekspor Kepatuhan (ROPA & DPIA)</h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Administrator dan anggota dapat mengekspor paket dokumentasi Record of Processing
            Activities (ROPA) dalam format CSV serta draf Data Protection Impact Assessment (DPIA)
            dalam format Markdown langsung dari tab Governance & Privacy di Company Hub.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold">4. Retensi dan Penghapusan Data</h2>
          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            Dokumen pengetahuan, memori perusahaan, memori personal, aturan, SOP, dan pemeriksaan
            kompetensi dapat ditarik kembali (`retract`) atau dihapus kapan saja oleh pengguna yang
            berwenang sesuai peran di workspace.
          </p>
        </section>

        <footer className="border-t border-[var(--border)] pt-6 text-xs text-[var(--text-subtle)]">
          Dokumen ini merupakan ringkasan kebijakan teknis untuk Flowkestra v2 Fase 1.
        </footer>
      </main>
    </div>
  );
}
