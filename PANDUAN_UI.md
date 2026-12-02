# PANDUAN_UI.md — Blueprint UI/UX, Arsitektur Menu, & Spesifikasi Redesign Website FieldOps IT (v1.3.5)

Dokumen ini adalah cetak biru (*blueprint*) resmi antarmuka pengguna, hierarki menu, rincian subtab, modal, tombol aksi, aturan hak akses, serta standar visual **FieldOps IT (`v1.3.5`)**—termasuk seluruh alur **Stok Kabel Roll & Meter (`roll_meter`)**, **Search Bar Global di Header**, tab **Checklist Tas** khusus pengecekan isi tas, menu terpadu **Laporan & Aktifitas**, navbar mobile **Input** di tengah, dan **Integrasi Tiket Dual Route**.

Selain menjadi peta dokumentasi menu saat ini, dokumen ini dirancang sebagai **spesifikasi siap-pakai untuk melakukan *UI Redesign* website** agar perombakan tampilan, layout, atau tema oleh desainer, pengembang frontend, maupun asisten AI tidak menghilangkan fungsi operasional, validasi keamanan, atau pembagian hak akses peran.

---

## 🎯 Prinsip Dasar Saat Melakukan Redesign UI

Agar proses desain ulang aman dan terstruktur, pisahkan dengan tegas dua aspek berikut:

| Aspek yang **Bebas Dirombak** Secara Visual (UI/Layout) | Kontrak Fungsional yang **Wajib Utuh** (Tidak Boleh Hilang) |
| :--- | :--- |
| Kerangka navigasi desktop (*Topbar dengan Search Global* atau *Left Collapsible Sidebar + Breadcrumb Topbar*), gaya kartu/tabel, spasi, transisi mikro ($\le 200\text{ ms}$), dan hierarki visual. | **5 Menu Utama** (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting`), **Menu Tools Harian**, **Search Bar Global di Header**, **Menu Tengah `Input` Mobile**, dan **8 Kartu Setting** yang terpetakan ke **`19 FeatureKey`**. |
| Pembaruan komponen form, drawer, tabel responsif, dan ikonografi fungsional. | Seluruh **alur Kabel Roll (`roll_meter`)**: input multi-roll, potong FIFO cm-presisi, koreksi **1 atau 2+ roll simultan**, panel defisit Dashboard, & pesan WA detail roll. |
| Pengaturan palet netral terang/gelap dan tipografi display/isi. | **Konfirmasi Keamanan Bertingkat (Tier 0–3)** (`approve`, `delete`, target + re-auth sandi 15 menit), angka **`tabular-nums`**, zona waktu **`WIB`**, ekspor **CWE-1236**, dan isolasi **cetak A4 (`210×296 mm`)**. |

> **Catatan Arsitektur Tersederhana (Sejak v1.3.5)**:
> - Fitur **Request & Alat**, **Migrasi Data Kabel Lama**, dan **penanda database/kantor (`MariaDB` / `Kantor Pusat ISP` / `Satu Kantor Tunggal`) di header & footer** telah dihapus agar alur kerja lebih cepat dan bersih. Keterangan serta pengaturan koneksi database hanya tampil di **Setting → Database MariaDB & Backup**.
> - Pencarian lokal di Katalog, Laporan, dan Log Aktifitas Barang Masuk/Keluar telah digabungkan ke **satu Search Bar Global di Header** (filter langsung tab aktif + dropdown hasil cepat lintas menu).
> - Fitur **Laporan** dan **Masuk/Keluar** disatukan menjadi menu tunggal **`Laporan & Aktifitas`** (2 tab internal: **Laporan** & **Log Aktifitas**), dan pada tampilan mobile menu **`Setting`** dipindahkan ke **Dropdown Menu Header** agar slot tengah navbar bawah mobile diisi oleh tombol aksi cepat **`Input`** (*Input & Scan*). Transisi UI mempertahankan pustaka **`motion`** (`^12.23.24`) tanpa GSAP.

---

## 🧱 1. Fondasi Desain UI/UX, Token Visual, & Kontrak Keamanan

### A. Pilihan Pola Layout Shell untuk Redesign

1. **Opsi A — Left Collapsible Sidebar + Breadcrumb & Global Search Topbar *(Direkomendasikan untuk Redesign Desktop `1440px`)*:**
   - **Sidebar Kiri (`240px–264px`)**: Logo & nama aplikasi, 5 menu utama (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting`) + indikator jumlah peringatan stok, serta pintasan `Tools` (*Akses HP & QR*, *Ekspor Excel*, *Cetak Label A4*).
   - **Topbar Tipis (1 Baris)**: *Breadcrumb* lokasi aktif (contoh: `Katalog / Produk & Varian`), **Search Bar Global + dropdown hasil cepat lintas menu**, maksimal 1–2 tombol aksi primer di kanan (`whitespace-nowrap shrink-0`), pemilih tema (*Terang / Gelap / Sistem*), serta menu profil akun.
2. **Opsi B — Single-Row Top Navbar + Global Search Header *(Pola Eksisting v1.3.5)*:**
   - **Zona Kiri**: Logo + Tombol Dropdown Induk 4 kelompok lipat (*Dashboard*, *Stok & Tas*, *Laporan & Setting*, *Alat & Ekspor*, *Akun & Sesi*).
   - **Zona Tengah**: 5 tautan menu utama satu baris (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting` — Teknisi melihat 4 menu karena `Setting` disembunyikan) + **Search Bar Global** (*inline* di desktop `md+`, tombol toggle ekspansi di mobile `< md`) yang memfilter tab aktif secara langsung sekaligus menampilkan dropdown hasil cepat lintas menu (*Produk/Varian*, *Storage Box*, *Log Aktifitas Masuk/Keluar*, *Laporan Mingguan*).
   - **Zona Kanan**: Tombol pasang PWA (bila tersedia), dropdown `Tools`, pemilih tema, dan profil pengguna (**tanpa** badge lokasi kantor ataupun badge database di header maupun footer).
3. **Navigasi Mobile PWA (`< 768px`, Wajib di Kedua Opsi)**:
   - Bilah navigasi bawah tetap (*Bottom Navigation Bar*) menampilkan **5 tombol seimbang** dengan **`Input`** (*Input & Scan*) tepat di **tengah**: **`Dashboard`** · **`Katalog`** · **[`Input`]** · **`Cek Tas`** · **`Laporan`**.
   - Menu **`Setting`** pada mobile dipindahkan dari bottom bar ke **Dropdown Menu di Header** (*Master Dropdown Aplikasi* di logo kiri atas & *User Profile Dropdown* di kanan atas) agar slot tengah bottom bar fokus untuk tombol cepat **Input & Scan** (`MobileInputScanSheet` — opsi *Input Barang Masuk + Scan SN*, *Catat Barang Keluar + Scan*, dan *Scan Barcode/QR Cari Barang & Box* untuk semua peran).
   - Tinggi total elemen fixed/sticky (header + bottom bar) dijaga **$\le 15\%$ tinggi viewport mobile**, dengan ukuran target sentuh minimal **`44×44 px`**, `padding-bottom` memadai pada `<main>`, dan **bebas dari footer database/kantor**.

### B. Sistem Warna, Tema Gelap/Terang, Tipografi, & Disiplin Visual

- **Proporsi Warna 60-30-10**:
  - **60% Kanvas Netral**: Light `#f8fafc` (`bg-slate-50`) / Dark `#020617`–`#0f172a` (`bg-slate-950` / `bg-slate-900`).
  - **30% Permukaan Struktural**: Kartu 1-level elevasi (*single-elevation*), Light `bg-white border-slate-200`, Dark `dark:bg-slate-900 dark:border-slate-800` teks `dark:text-slate-100`/`dark:text-slate-200`.
  - **10% Aksen Semantik**:
    - `emerald` (aksi primer, status `Aman`, roll `UTUH`, sukses).
    - `amber` (status `Menipis`, roll `TERBUKA`, peringatan).
    - `rose` (status `Habis` / `Rusak` / `Defisit` / `stok_minus`, aksi destruktif).
    - `blue` / `indigo` (aksi sekunder, informasi, navigasi aktif).
  - *Aturan Aksesibilitas*: Kontras teks minimal **WCAG AA (`4.5:1`)** dan **tidak pernah menyampaikan status lewat warna saja**—selalu sertai label teks atau ikon penjelas.
- **Konfigurasi Dual-Theme Tailwind v4**:
  - Wajib mempertahankan `@custom-variant dark (&:where(.dark, .dark *));` tepat di bawah `@import "tailwindcss";` pada stylesheet global, memadukan pasangan kelas terang/gelap pada setiap permukaan/teks/border, serta melarang trik override `!important`.
- **Tipografi & Angka Tabular**:
  - Gunakan font display/UI geometris yang bersih (`Plus Jakarta Sans`, `Outfit`, atau `DM Sans`) dengan maksimal 2 bobot aktif utama (`400` dan `600`/`700`), serta wajib `font-mono tabular-nums` pada **seluruh metrik stok, sisa meter kabel (`920.5 m`), harga, kode SKU/SN, nomor tiket, dan timestamp `WIB`**.
- **Disiplin *Zero-Pill* & *Anti-AI Slop***:
  - **Metadata statis** (tanggal, kategori, unit, nama pelaku, jumlah varian) ditampilkan sebagai teks polos berpemisah `·` atau `/`, bukan *pill badge* penuh warna yang bertumpuk (*badge sandwich*).
  - Kontrol filter/tab interaktif boleh memakai tombol segmented yang rapi dan tetap **1 baris (`whitespace-nowrap shrink-0`)**.
  - **Dilarang**: kartu bersarang di dalam kartu (*card-in-card*), garis aksen kiri tebal (`border-l-4`), border putih mencolok pada item navigasi tema gelap, titik hijau berkedip dekoratif (`animate-pulse`), prefix kode semu (`// 01_PANEL`), watermark teks samar, atau ticker telemetri / status database di header maupun footer.
- **Dialog In-App & 4 Keadaan Layar**:
  - **Dilarang memakai `window.alert`, `window.confirm`, atau `window.prompt`** (tidak kompatibel iFrame & tema)—seluruhnya wajib menggunakan `ToastContext` dan modal konfirmasi in-app.
  - Setiap tampilan data (tabel, daftar roll, log, riwayat) wajib memiliki **4 state lengkap**: *Populated* (terisi), *Empty* (penjelasan + tombol aksi pertama), *Loading* (skeleton berdimensi stabil), dan *Filtered/Error* (pesan jelas + tombol coba lagi/reset filter).
- **Zona Waktu & Isolasi Cetak A4**:
  - Penyimpanan server selalu UTC, namun seluruh input waktu, filter laporan mingguan (**Senin 00:00 – Minggu 23:59 WIB**), dan tampilan UI wajib berformat **`WIB (Asia/Jakarta)`**.
  - Halaman cetak dokumen & label QR batch memakai `@media print` berlatar putih bersih, menyembunyikan elemen `.no-print`, dan menjaga `.print-sheet` tepat **`210mm × 296mm`** (label `190 × 89 mm`).

### C. Matriks Konfirmasi Keamanan Bertingkat (Tier 0–3)

Setiap aksi berisiko di UI wajib memanggil modal konfirmasi sesuai tingkatan server (`ConfirmationService`, token TTL 120 detik):

| Tingkat | Mekanisme UI Wajib | Contoh Aksi di Aplikasi |
| :---: | :--- | :--- |
| **Tier 0** | Eksekusi langsung tanpa dialog khusus | Pindah box tunggal, pembaruan catatan ringkas. |
| **Tier 1** | Dialog konfirmasi standar (*Ya / Batal*) | Output barang tunggal, restore tunggal dari arsip. |
| **Tier 2** | Modal konfirmasi wajib mengetik kata **`approve`** | Input/output stok massal, **penyesuaian/koreksi roll kabel (1 atau 2+ roll simultan)**. |
| **Tier 3 (Hapus)** | Modal wajib mengetik **`delete`** + **re-autentikasi kata sandi** (bila sesi lewat 15 menit) | Hapus tunggal/massal Kategori, Produk, Tipe, Storage Box, Item Ber-ID, Stok Non-SN, maupun hapus permanen dari Kotak Sampah. |
| **Tier 3 (Non-Hapus)** | Modal wajib mengetik **nilai target/konfirmasi** + **re-autentikasi kata sandi** | Ubah aturan ID tipe yang terkunci, koreksi ID item, ubah peran akun. |

---

## 🗺️ 2. Peta Arsitektur Menu & Navigasi Global

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     GERBANG MASUK (BELUM TERAUTENTIKASI)                     │
│          Layar Login Tunggal (Username/Sandi + Lupa Kata Sandi)              │
│                *Registrasi publik ditutup total (HTTP 403)*                  │
└───────────────────────────────────────┬──────────────────────────────────────┘
                                        │ Sesi Cookie HttpOnly Valid
                                        ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│       SHELL NAVIGASI GLOBAL (TOPBAR + SEARCH GLOBAL + MOBILE BOTTOM BAR)     │
│ [1. Brand & Menu Lipat] ─ [2. 5 Tab Utama] ─ [3. Search Global] ─ [4. Tools] │
└────┬────────────┬──────────────┬────────────────────────┬────────────────────┘
     │            │              │                        │
     ▼            ▼              ▼                        ▼
┌─────────┐ ┌───────────┐ ┌────────────┐ ┌─────────────────────────┐ ┌────────┐
│Dashboard│ │  Katalog  │ │ChecklistTas│ │   Laporan & Aktifitas   │ │Setting │
├─────────┤ ├───────────┤ ├────────────┤ ├────────────┬────────────┤ ├────────┤
│• 3 KPI  │ │4 Subtab:  │ │3 Subtab:   │ │Tab 1:      │Tab 2:      │ │8 Kartu │
│• Filter │ │1.Produk & │ │1.Cek Isi   │ │Laporan     │Log Aktifit.│ │Inline: │
│  7/14/30│ │  Varian   │ │  Tas       │ │• Minggu WIB│• Filter IN/│ │(Mobile:│
│• 3 Grafk│ │2.Jelajah  │ │2.Kelola Tas│ │• Kop & 3   │  OUT/TRANS │ │ di Menu│
│• Panel  │ │  Kategori │ │  Kantor    │ │  Tanda Tgn │• Koreksi   │ │ Dropdn)│
│  Defisit│ │3.Storage  │ │3.Riwayat   │ │• Ekspor    │  Audit     │ │1.Cek   │
│  Kabel  │ │  Box      │ │  Cek Tas   │ │  ExcelJS   │• Cetak     │ │2.DB    │
│  (Admin/│ │4.Kelola & │ │*Tanpa      │ │• Cetak A4  │  Dokumen   │ │3.Tunnel│
│  Dev)   │ │  Pengatur │ │ potong     │ │• Label QR  │• Modal:    │ │4.WA    │
│         │ │*Terhubung │ │ stok       │ │            │  Input/Out │ │5.Tiket │
│         │ │ ke Search │ │ gudang!*   │ │            │  & Multi-  │ │6.Akun  │
│         │ │ Global    │ │            │ │            │  Roll Kabel│ │7.PolaSN│
│         │ │           │ │            │ │            │            │ │8.Audit │
└─────────┘ └───────────┘ └────────────┘ └────────────┴────────────┘ └────────┘

Mobile Bottom Bar (< md): [Dashboard] [Katalog] [ INPUT (Tengah) ] [Cek Tas] [Laporan]
                          └─ Ketuk [INPUT] -> Sheet: Input Masuk / Keluar / Scan Cari Barang
```

### Rincian Item Menu Global pada Shell

1. **Search Bar Global di Header (Tengah / Atas)**:
   - **Desktop (`md+`)**: Input pencarian satu-satunya di header web (`Cari barang, box, mutasi, atau laporan...`, lengkap dengan tombol bersihkan `X` dan shortcut ESC).
   - **Mobile (`< md`)**: Tombol ikon pencarian (`44×44 px`) yang membuka baris pencarian ringkas tepat di bawah bar header agar topbar tetap padat.
   - **Perilaku Dual-Mode**:
     1. **Filter Langsung Tab Aktif**: Saat pengguna berada di **Katalog** (subtab *Produk*, *Jelajah Kategori*, *Storage Box*, maupun *Kelola* Kartu 01 & 03) atau **Laporan & Aktifitas** (baik Tab **Laporan** maupun Tab **Log Aktifitas**), ketikan di header langsung menyaring tabel/kartu aktif (disertai banner penanda pencarian aktif + tombol `Reset`).
     2. **Dropdown Hasil Cepat Lintas Menu**: Menampilkan hingga 4 grup hasil cepat secara real-time (**Produk & Varian**, **Storage Box**, **Riwayat Masuk / Keluar**, dan **Laporan Mingguan**) — klik hasil otomatis berpindah ke tab & sub-tab/box terkait!
2. **Dropdown Menu Merek (Kiri Atas)** — berisi kelompok lipat (*collapsible*):
   - **Dashboard Utama**: Pintasan ke tab `Dashboard`.
   - **Kelompok Stok & Tas**: `Katalog Inventaris` (+ lencana jumlah alert), `Checklist Isi Tas Kerja`.
   - **Kelompok Laporan & Setting**: `Laporan Pergerakan Mingguan` *(Tab Laporan)*, `Log Aktifitas Masuk / Keluar` *(Tab Log Aktifitas)*, `Setting Sistem & Pengaturan` *(akses utama Setting pada mode Mobile)*.
   - **Kelompok Alat & Ekspor**: `Akses HP & QR Code PWA`, `Ekspor Katalog Excel (.xlsx)`, `Cetak Label Batch A4`, `Download Source Code (.ZIP)`.
   - **Akun & Keamanan Sesi**: Kartu ringkas info akun + tombol `Kelola Akun (Setting)` / `Matriks Hak Akses` + tombol `Keluar (Logout Sesi)`.
    - **Footer Dropdown**: Pemilih Tema (`Terang`/`Gelap`/`Sistem`), lencana versi aktif (`v1.3.5` -> membuka Modal Status Go-Live), dan tombol `Refresh` sinkronisasi server.
3. **Menu `Tools` (Kanan Atas — Operasional Harian untuk Semua Peran Terotorisasi)**:
   - `Akses HP & QR Code`: Membuka Modal QR Code URL lokal/Cloudflare Tunnel untuk akses PWA HP.
   - `Ekspor Katalog Excel (.xlsx)`: Mengunduh seluruh data barang ke Excel tersanitasi CWE-1236 (izin `reports_export`).
   - `Cetak Label Batch A4`: Membuka Modal pemilihan label produk/box untuk dicetak pada kertas A4 presisi (`reports_view`).
4. **Menu Profil Akun (Kanan Atas)**:
   - Ringkasan nama, departemen, status akun, pemilih tema ringkas, pintasan ke `Setting Sistem & Pengaturan` (bila berizin), `Kelola Akun` / `Matriks Wewenang Akun`, `Ekspor Katalog Excel`, `Download ZIP Project`, dan `Keluar (Logout)` (**tanpa** keterangan database/server di bawah menu).
5. **Footer Global**:
   - Identitas **FieldOps IT**, lencana versi `v1.3.5`, tautan `Download Source Code (.ZIP)`, dan zona waktu `WIB (Asia/Jakarta)` (**tanpa** penanda database MariaDB atau label kantor).

---

## 📱 3. Spesifikasi Detail Setiap Layar & Menu

### 0. Gerbang Masuk (`LoginScreen`)
- **Peran Akses**: Publik sebelum terautentikasi.
- **Komponen & Kontrol**:
  - Tab/mode internal hanya **Masuk (Login)** dan **Lupa Kata Sandi / Reset Sandi**.
  - **Larangan Mutlak**: Tidak ada tab *Daftar Akun* atau tautan registrasi publik (`POST /api/auth/register` selalu ditolak `HTTP 403`).
  - Field: `Username`, `Kata Sandi` (toggle intip sandi), serta tombol `Masuk`.
  - State: Loading saat verifikasi PBKDF2 + sesi server, pesan galat jelas jika kredensial salah atau akun `PENDING_APPROVAL`/`INACTIVE`.

---

### 1. Menu Utama: `Dashboard`
- **Feature Key**: `dashboard` (`Developer`, `Admin`, `Teknisi`).
- **Tujuan**: Ringkasan kesehatan inventori real-time, tren pergerakan WIB, dan pusat peringatan defisit stok kabel.
- **Zona & Komponen Tata Letak**:
  1. **Baris Aksi & Filter Rentang**: Pemilih rentang waktu **`7 Hari` / `14 Hari` / `30 Hari` (WIB)** serta tombol pintas `Catat Barang Keluar` (Admin/Developer) & `Cek Tas Lapangan` (mengarahkan ke tab `Checklist Tas`).
  2. **3 Kartu KPI Utama**:
     - Total Produk & Varian Aktif.
     - Total Stok Tersedia (unit + ringkasan meter kabel).
     - Status Peringatan (*Menipis* & *Habis*, klik untuk lompat ke filter Katalog).
  3. **Panel Peringatan Defisit Stok Kabel (`stok_minus`, Khusus `Admin` & `Developer`)**:
     - Muncul otomatis ketika terdapat transaksi kabel dengan stok fisik tidak mencukupi (`stok_minus = 1`, `deficit_meters > 0`).
     - Menampilkan nama produk/varian kabel, nomor referensi/tiket, jumlah meter diminta, besar **defisit (`-X m`)**, nama teknisi/pelaku, dan waktu WIB.
     - **Tombol Aksi**: `Tandai Selesai` (`resolve`) untuk menutup alert setelah stok fisik disesuaikan/diisi ulang.
  4. **Grid Analitik 3 Grafik**:
     - *Area Chart* Tren Barang Masuk vs Keluar harian (WIB).
     - *Bar Chart* Barang Paling Sering Bergerak (*Top Moving Items*).
     - *Donut Chart* Sebaran Stok per Kategori.

---

### 2. Menu Utama: `Katalog` (Katalog Data Barang & Manajemen Roll Kabel)
- **Feature Key**: `catalog_view` (lihat), `catalog_manage` (ubah/hapus), `catalog_import` (impor), `stock_in_out` (mutasi/roll).
- **Kontrol Tampilan Bersama (Toolbar di Semua Subtab)**:
  - **Pencarian Terpusat**: Seluruh subtab (`Produk & Varian`, `Jelajah Kategori`, `Storage Box`, serta `Kelola & Pengaturan` Kartu 01 & 03) terhubung langsung ke **Search Bar Global di Header** (tanpa search bar lokal berulang; hanya pemilih anggota manual di Kartu 02 yang mempertahankan filter pemilihan lokalnya).
  - **Mode Data Display**: Pengalih 3 mode (**`Kartu`**, **`Tabel Padat`**, **`Daftar Ringkas`**) tersimpan per subtab di `localStorage`.
  - **Batch Pagination**: Pemilih jumlah data per halaman **`10` / `25` / `50` / `100`** + navigasi halaman *Sebelumnya / Berikutnya*.

#### Subtab 2.1 — `Produk & Varian`
- **Filter**: Kartu filter cepat (`Semua`, `Aman`, `Menipis`, `Habis`), filter `Kategori (Jenis)`, filter `Sifat Pergerakan` (`fast_moving`/`slow_moving`), filter `Kategori Barang` (`Alat` vs `Barang Habis Pakai`), serta pencarian produk/varian/prefix ID melalui Search Bar Global di header.
- **Tombol Header**: `+ Tambah Produk` (`catalog_manage`), `Impor Excel / Sheet` (`catalog_import`), `Input Stok Kamera / Massal` (`stock_in_out`).
- **Daftar Produk & Varian Bertingkat**:
  - Setiap produk menampilkan varian `tipe` beserta mode pelacakannya: **`per_id` (Serial Number)**, **`jumlah` (Non-SN)**, atau **`roll_meter` (Roll & Meter)**.
  - Khusus varian **`roll_meter`**, baris varian wajib menampilkan ringkasan terstruktur: **`X Roll Utuh · Y Roll Terbuka · Total Z m`** (dengan angka `tabular-nums`), panjang roll default (`roll_length_default`), serta sisa masing-masing roll terbuka.
- **Tombol Aksi Per Produk & Varian (`Admin` & `Developer`)**:
  - Produk: `+ Tambah Varian`, `Pindah Kategori`, `Hapus Produk` (Tier-3 `"delete"`).
  - Varian Umum: `Atur ID & Nama Tipe`, `Pindah ke Produk Lain`, `Input Stok`, `Output Stok`, `Hapus Varian`.
  - **Aksi Khusus Varian `roll_meter`**: Tombol **`Kelola Roll Kabel`** (membuka *Modal Manajemen Roll Kabel*).

#### Subtab 2.2 — `Jelajah Kategori`
- Grid/tabel/daftar kartu kategori (jenis) berisi jumlah produk dan ringkasan stok; tersaring otomatis dari Search Bar Global di header; klik kartu membuka daftar produk di dalam kategori tersebut dengan tombol cepat `Input/Output` atau `Kelola Roll Kabel`.

#### Subtab 2.3 — `Storage Box`
- Daftar kartu/tabel/ringkas Storage Box (`BX-...`, lokasi/keterangan, jumlah unit) yang tersaring otomatis dari Search Bar Global di header.
- **Tombol Aksi**: `+ Buat Box Baru`, `Buka Isi Box` (*BoxContentModal*), `Cetak Label QR Box`, `Hapus Box` (terproteksi stok aktif).

#### Subtab 2.4 — `Kelola & Pengaturan` (`Admin` & `Developer`)
Terstruktur dalam tepat **4 Kartu Pengaturan** yang mencerminkan tab Katalog:
1. **`01. Pengaturan Produk & Varian Tipe`**: Filter kategori + filter pencarian global header, seleksi massal multi-pilih Produk & Varian Tipe, tombol `Pindah Kategori Massal`, `Hapus Produk Terpilih`, `Hapus Tipe Terpilih` (`delete`), serta ubah aturan ID satuan.
2. **`02. Pengaturan Kategori & Anggota Produk (Manual)`**: Buat/ubah/hapus kategori (dengan pilihan **`Pindahkan produk ke kategori lain`** vs **`Hapus beserta seluruh produknya`**), hapus massal kategori, dan panel penetapan keanggotaan produk ke kategori secara manual (dengan picker lokal khusus pemilihan anggota relasional).
3. **`03. Pengaturan Storage Box`**: Terhubung ke Search Bar Global header, buat box, buka isi box, dan hapus massal multi-pilih Storage Box (`delete`).
4. **`04. Aturan ID, Impor Multi-Tipe & Pemulihan Data`**: Pintasan ke `Impor Excel/Google Sheet`, `Pola Serial Number (SN)`, `Kotak Sampah 14 Hari`, dan `Pulihkan Arsip JSON`.

#### Modal-Modal Turunan Menu Katalog (Wajib Ada di Redesign)
1. **Modal Manajemen Roll Kabel (`CableRollsModal`)**:
   - **Ringkasan Atas (4 Metrik)**: `Roll Utuh`, `Roll Terbuka`, `Roll Habis`, `Total Meter Tersisa (m)`.
   - **Tab 1 — `Daftar Roll & Riwayat`**:
     - Filter status (`Semua`, `UTUH`, `TERBUKA`, `HABIS`).
     - Tabel/daftar tiap roll: Kode Roll (`kode_id`), Box lokasi, Panjang Awal vs **Sisa Meter** (`tabular-nums`), bar progres visual, status roll (`UTUH`/`TERBUKA`/`HABIS`), dan tombol `Lihat Riwayat`.
     - **Panel Riwayat Pemakaian Roll**: Menampilkan rincian potongan `cable_usage_entries` (meter terpakai, sebelum -> sesudah, tipe transaksi `OUT`/`ADJUST`/`REFUND`, nomor tiket/referensi, aktor, dan waktu WIB).
   - **Tab 2 — `Koreksi Sisa Roll (Tunggal / Multi-Roll)`** *(Khusus `Admin` & `Developer`)*:
     - Checkbox multi-pilih pada **1 maupun 2+ roll sekaligus** (misalnya dua roll fisik terpakai bersama di lapangan).
     - Input angka desimal **`Sisa Baru (meter)`** pada masing-masing roll terpilih, field **`Alasan Koreksi Wajib`** (audit), dan input konfirmasi **Tier-2 ketik `approve`**.
     - Tombol eksekusi: `Simpan Penyesuaian Roll` (atomik dalam 1 transaksi).
2. **Modal Isi Box (`BoxContentModal`)**:
   - Menampilkan unit ber-ID (`per_id`), stok non-SN (`jumlah`), dan roll kabel (`roll_meter`) di dalam box terpilih.
   - Aksi (`Admin`/`Developer`): Ubah kondisi item (`Baru`/`Baik`/`Rusak`), **Pindah Unit ke Box/Tipe Kompatibel**, hapus satuan/massal item ber-ID (`delete`), hapus parsial/penuh/massal stok non-SN (`delete`).
3. **Modal Koreksi Aturan ID & Rename Tipe**:
   - Ubah `nama_tipe`, `sumber_id` (`otomatis`/`manual`/`scan_sn`/`tanpa_id`), `prefix_id`, **`pola_id` (Regex)**, atau `roll_length_default` (perubahan panjang default kabel hanya berlaku bagi roll baru dan tidak mengubah roll eksisting). Tipe dengan `id_dikunci = 1` wajib konfirmasi Tier-3 + re-auth sandi.
4. **Modal Impor Katalog Multi-Tipe (`CatalogImportModal`)**:
   - Unduh Template `.xlsx` resmi (mendukung multi-varian per produk + kolom `Pola_ID` & `Daftar_Serial_Number`), unggah `.xlsx`/`.csv` atau tempel URL **Google Spreadsheet Publik**, pratinjau validasi baris demi baris, pilih mode impor, dan eksekusi impor atomik.
5. **Modal Kotak Sampah (`TrashModal`) & Konfirmasi Hapus (`ConfirmDeleteModal`)**:
   - Daftar item terhapus dengan hitung mundur retensi 14 hari, tombol `Pulihkan` (Admin/Dev), dan `Hapus Permanen` (`Developer`, Tier-3 `delete`).

---

### 3. Menu Utama: `Checklist Tas` (`ChecklistView` — Khusus Pengecekan Isi Tas)
- **Feature Key**: `checklist` (`Teknisi`, `Admin`, `Developer`).
- **Tujuan**: Pengecekan fisik kelengkapan isi tas kerja teknisi sebelum berangkat atau saat kembali dari lapangan, **tanpa memotong ataupun mereservasi stok gudang**.
- **3 Subtab Langsung pada Halaman (`checklist`)**:
  1. **`Pengecekan Isi Tas`**:
     - Pilih salah satu **Tas Kerja Kantor** (`BAG_TEMPLATE`) atau gunakan *Checklist Standar Bawaan*.
     - Pilih fase pengecekan (**`Keberangkatan`** atau **`Kepulangan`**), isi catatan pengecekan opsional (mis. nomor tiket / lokasi tujuan).
     - Centang status tiap item di dalam tas: **`LENGKAP`**, **`KETINGGALAN`**, atau **`RUSAK`** (mendukung tampilan meter untuk kabel `roll_meter`).
     - Tombol `Simpan Hasil Pengecekan Tas` (`POST /api/checklists`).
  2. **`Kelola Tas Kantor` (`BAG_TEMPLATE`)**:
     - Buat, ubah, dan hapus paket **Tas Kerja Kantor** dari katalog (`GET/POST/PUT/DELETE /api/checklists/bags`), menampilkan jumlah item & stok tersedia saat ini sebagai referensi kesiapan alat.
  3. **`Riwayat Pengecekan Tas`**:
     - Daftar histori pengecekan tas (`KEBERANGKATAN` / `KEPULANGAN` / `TOOLKIT_CHECK`) lengkap dengan nama pemeriksa, nama tas, catatan, waktu `WIB`, serta rincian status setiap item (`LENGKAP` / `KETINGGALAN` / `RUSAK`).

---

### 4. Menu Utama: `Laporan & Aktifitas` (`ReportsAndActivityView` — Gabungan 2 Tab)
Halaman ini menyatukan pelaporan stok periodik dan log aktivitas keluar/masuk barang dalam satu destinasi navigasi dengan **2 Subtab Segmented**:

#### Subtab 4.1 — `Laporan` (`WeeklyReport` — Laporan Pergerakan Mingguan & Cetak)
- **Feature Key**: `reports_view` (lihat & cetak), `reports_export` (ekspor Excel/CSV), `reports_config` (ubah kop & penandatangan).
- **Komponen & Kontrol**:
  - **Filter Rentang Pekan WIB**: Segmented control **`Pekan Ini`**, **`Pekan Lalu`**, dan **`Semua`** (Senin `00:00:00 WIB` s/d Minggu `23:59:59 WIB`), tersaring langsung melalui **Search Bar Global di Header** (mencocokkan SKU, nama barang, kategori, dan lokasi box).
  - **Panel Jam Server (`/api/reports/debug-clock`)**: Memverifikasi sinkronisasi jam server UTC vs tampilan `WIB`.
  - **Panel Editor Kop & Lembar Pengesahan (`Admin` & `Developer`)**: Mengubah Nama Perusahaan, Divisi, Alamat, serta 3 penandatangan (*Dibuat Oleh*, *Diperiksa Oleh*, *Disetujui Oleh*, termasuk saklar *Gunakan nama akun login*) dan menyimpan permanen ke `REPORT_APPROVAL_CONFIG`.
  - **Tabel Rekap Pergerakan Barang**: SKU, Nama Barang, Kategori, Lokasi Box, Stok Awal, Total Masuk, Total Keluar, Stok Akhir, Status (`AMAN`/`MENIPIS`/`HABIS`), seluruh angka memakai `tabular-nums`.
  - **Tombol Aksi**: `Export Excel (.xlsx)` (ExcelJS dengan sanitasi formula **CWE-1236**), `CSV`, dan `Cetak Laporan` (*PrintReportModal* A4; serta `Cetak Label Batch A4` via menu Tools).

#### Subtab 4.2 — `Log Aktifitas` (`TransactionHistory` — Log Barang Masuk & Keluar)
- **Feature Key**: `history_view` (lihat), `stock_in_out` (input/output), `history_correct` (koreksi audit).
- **Isi Layar**:
  - Ringkasan hitungan mutasi (`Total Catatan Transaksi`, `Barang Keluar`, `Barang Masuk`).
  - **Filter**: Segmented filter **`Semua` / `IN` / `OUT` / `TRANSFER`**, terhubung ke **Search Bar Global di Header** (mencocokkan referensi, barang, SKU/SN, pelaku `actor`, pencatat `recorder`, tujuan, catatan).
  - **Tombol Aksi Utama**: `Ekspor Excel` (`reports_export`), `+ Input Barang Masuk` (`stock_in_out`), `- Output Barang Keluar` (`stock_in_out`).
  - **Tabel Ledger Mutasi Barang** *(murni mutasi barang/kabel, bebas dari log login/logout/akun)*:
    - Menampilkan waktu `WIB`, ID Aktivitas (`AKT-YYYYMMDD-NNNN`), jenis mutasi (`IN`/`OUT`/`TRANSFER`/`ADJUST`), barang & jumlah (termasuk meter kabel & penanda `DEFISIT -X m` bila `stok_minus`), kolom **Pelaku (`actor_nama`) vs Pencatat (`recorded_by_nama`)**, referensi tiket/surat jalan, dan tombol aksi baris: `Cetak Bukti` & `Catat Koreksi Audit` (`history_correct`, append-only via `correction_of_id`).
- **Modal Turunan & Menu Tengah Mobile `Input`**:
  1. **Bottom Sheet `Input & Scan Cepat` (`MobileInputScanSheet`, Posisi Tengah Mobile Bottom Bar)**:
     - Membuka pilihan cepat: **Input Barang Masuk (+ Scan SN)** (`stock_in_out`/`catalog_manage`), **Catat Barang Keluar (+ Scan)** (`stock_in_out`), dan **Scan Barcode / QR Cari Barang & Box** (tersedia untuk semua peran termasuk Teknisi — langsung mengarahkan ke hasil pencarian Katalog/Box tanpa error otorisasi).
  2. **Modal Input Barang Masuk (`StockInputModal`, `Admin` & `Developer`)**:
     - Pilih Produk, Varian Tipe, dan Storage Box; pencarian produk cepat.
     - **4 Mode Input Otomatis Mengikuti Jenis Varian**: `single_scan` (Pemindai Kamera/Foto `SCAN_SN` + Uji Regex), `bulk_auto`, `quantity`, dan **`cable_roll` *(Khusus `roll_meter`)*** (Jumlah Roll, Panjang Per Roll meter, & Kode Roll Kustom).
     - Panel **Atribut Pelaku & Waktu (`TransactionAttributionFields`)**: Pilih pelaku (`actor_id`), alasan perwakilan (`on_behalf_reason`), & waktu `WIB`.
  3. **Modal Output Barang Keluar (`StockInOutModal`, `Admin` & `Developer`)**:
     - Pencarian SKU/SN/Produk/Box (debounce 300ms) + scan kamera, **Keranjang Keluar Multi-Item** (termasuk meter desimal kabel `roll_meter`), rincian FIFO roll / peringatan defisit, dan opsi cetak surat jalan.

---

### 5. Menu Utama: `Setting` (`SettingsHub` — 8 Kartu Inline Penuh)
*(Pada layar Desktop `xl:` tampil di top navbar; pada layar Mobile `< md` diakses melalui Master Dropdown Menu maupun User Profile Dropdown di header karena slot bottom bar digantikan oleh tombol tengah `Input`.)*
Halaman Setting tampil sebagai **grid 8 kartu ringkas** di level atas, dan saat diklik membuka **panel kerja penuh inline** dengan bilah navigasi `← Kembali ke Setting / Nama Kartu` (bukan modal bertumpuk):

| No | Nama Kartu Setting | Feature Key & Peran Bawaan | Subtab / Panel & Tombol Aksi Utama |
| :-: | :--- | :--- | :--- |
| **01** | **Status & Cek Koneksi Sistem** | `setup_check` (`Developer`) | Diagnostik 5 lapis (`.env`, MariaDB, Admin, WA Gateway, Cloudflare Tunnel), **Tes Login 6 Tahap (`setup:test-login`)**, **Toggle `DEMO_MODE` (Sembunyikan/Tampilkan Data Demo `is_demo = 1`)**, daftar skrip CLI (`setup:*`, `sampah`, `demo:*`), & tombol `Jalankan Cek Sistem`. |
| **02** | **Database MariaDB & Backup** | `setup_database` (`Developer`) | **Satu-satunya lokasi info & pengaturan koneksi MariaDB** (`.env` DB: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`), status pool aktif, tombol `Uji Koneksi & Muat Ulang Pool`, dan tombol **`Unduh Backup JSON Inventori`** (bebas kredensial akun). |
| **03** | **Cloudflare Tunnel & Akses HP** | `setup_tunnel` (`Developer`) | Pengaturan `CLOUDFLARE_TUNNEL_TOKEN` & `CLOUDFLARE_PUBLIC_URL`, validasi struktur token, uji URL `/api/health`, serta **QR Code Akses PWA HP**. |
| **04** | **Notifikasi WhatsApp Alert** | `wa_alert_recipients` (`Admin`, `Developer`) + Gateway (`Developer`) | **3 Tab**: **(1) Konfigurasi**: **Dual Gateway (`gateway1` & `gateway2`, mode `failover`/`primary_only`/`broadcast_both`, slider ON/OFF, URL/Token, tombol `Uji Gateway` — khusus `Developer`)**; **4 Slot Penerima (`Slot 1..4` dengan saklar ON/OFF individual)**, jam aktif, cooldown 15 menit, & tombol `Simpan` / `Kirim Tes`. **(2) Ambang & Pantauan**: Matriks `Tipe > Produk > Global` (satuan unit maupun **total meter untuk kabel `roll_meter`**), saklar Watchlist, & info format pesan WA kabel (*Roll Utuh + daftar Roll Terbuka per meter + Total Meter*). **(3) Log Pengiriman**: Riwayat pesan terkirim/gagal/cooldown. |
| **05** | **Integrasi Tiket Eksternal** | `integration_tickets` (`Developer`) | **4 Tab**: **(1) API Keys**: Buat key baru (izin `tickets.consume`, `tickets.refund`, `inventory.read`, `expiresAt`, `rateLimitPerMin`), edit, toggle aktif, hapus key SHA-256. **(2) Simulasi Langsung**: Mode `Potong Stok` vs `Kembalikan Stok` pada `/api/tickets/*` — otomatis deteksi tipe `serial` (dropdown SN aktif + kunci qty=1), `quantity`, maupun **`roll_meter` (input meter desimal & refund kembali ke roll asal)**; tombol **`Uji Retry Idempoten`** & *Live Response Inspector* (`ok`, `duplicate`, `code`); serta referensi & contoh rute kabel **`/api/integrasi/ticket/*`** (`/jenis-kabel`, `POST /pemakaian-kabel` upsert, `DELETE /pemakaian-kabel/:ticket_id`). **(3) Log Aktivitas**: Filter `WEBHOOK`/`SIMULATOR`/`ADMIN_UI`, status, & pencarian. **(4) Dokumentasi API**: Base URL dinamis + snippet `cURL`, `JavaScript`, `Python`, `PHP`. |
| **06** | **Akun Pengguna & Matriks Peran** | `users_manage` (`Admin`, `Developer`) | **5 Subtab**: **(1) Matriks Peran**: Ringkasan wewenang 3 peran kanonis. **(2) Persetujuan Akun**: Setujui / tolak akun berstatus pending. **(3) Kelola Akun**: Ubah status aktif/nonaktif, reset kata sandi, hapus akun (`Admin` hanya bisa kelola `admin` & `technician`; **khusus `Developer` memiliki tombol `Atur Fitur` dengan 19 saklar slider ON/OFF & `Reset ke Bawaan Peran`**). **(4) Buat Akun**: Form tambah akun baru langsung dari panel. **(5) `Log Aktivitas User`**: Riwayat `login`, `logout`, `cabut_sesi_otomatis`, `deteksi_token_reuse`, `buat_akun`, `setujui_akun`, `ubah_akses_fitur`, `reset_sandi`, `hapus_akun` terpisah dari riwayat barang (filter kategori `All`/`Auth`/`Session`/`Account` + pencarian). |
| **07** | **Pengaturan Pola Serial Number** | `sn_patterns` (`Admin`, `Developer`) | CRUD pola validasi & normalisasi barcode/QR (`#`, `A`, `?`, `*`) + regex uji ekstraksi `SCAN_SN`. |
| **08** | **Laporan Audit Keamanan & Sampah** | `security_audit` (`Developer`) | Rangkuman hasil audit keamanan PBKDF2/sesi/CWE-1236, catatan optimasi bundle, & pintasan membuka **Kotak Sampah 14 Hari**. |

---

## 🔐 4. Matriks Visibilitas & Hak Akses Menu Per Peran (RBAC + 19 Saklar Fitur)

> **Catatan**: Selain hak akses bawaan tabel berikut, peran **`Developer`** dapat menyalakan atau mematikan masing-masing dari **19 `FeatureKey`** per akun non-developer di menu **Setting → Akun Pengguna → Kelola Akun → Atur Fitur** (pengecualian: `Atur Fitur`, `Dual WA Gateway`, dan pengelolaan akun `Developer` tidak pernah dapat didelegasikan).

| Menu / Subtab / Fitur | Feature Key | `Teknisi` | `Admin` | `Developer` |
| :--- | :--- | :---: | :---: | :---: |
| **Dashboard — KPI & Grafik Tren** | `dashboard` | ✅ | ✅ | ✅ |
| **Dashboard — Panel Defisit Kabel (`stok_minus`) & Resolve** | `dashboard` + peran | ❌ | ✅ | ✅ |
| **Katalog — Lihat Produk, Varian, Roll Kabel, & Isi Box** | `catalog_view` | ✅ *(Read-Only)* | ✅ | ✅ |
| **Katalog — Tambah/Ubah/Hapus/Pindah Produk, Kategori, Box, Sampah** | `catalog_manage` | ❌ | ✅ | ✅ |
| **Katalog — Kelola Roll Kabel (Adjust 1 / 2+ Roll)** | `catalog_manage` / `stock_in_out` | ❌ | ✅ | ✅ |
| **Katalog — Impor Excel / Google Spreadsheet Multi-Tipe** | `catalog_import` | ❌ | ✅ | ✅ |
| **Checklist Tas — Pengecekan Isi Tas, Kelola Tas Kantor, & Riwayat** | `checklist` | ✅ | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 1: Laporan) — Laporan Mingguan & Cetak A4** | `reports_view` | ✅ | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 1: Laporan) — Ekspor Excel / CSV (Sanitasi CWE-1236)** | `reports_export` | ✅ | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 1: Laporan) — Ubah Kop Surat & 3 Penandatangan Default** | `reports_config` | ❌ | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 2: Log Aktifitas) — Lihat Log Barang Masuk/Keluar** | `history_view` | ✅ | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 2: Log Aktifitas & Tombol Tengah Mobile) — Input/Output/Pindah** | `stock_in_out` | ❌ *(Mobile `Input` tetap bisa Scan Cari)* | ✅ | ✅ |
| **Laporan & Aktifitas (Tab 2: Log Aktifitas) — Catat Koreksi Audit (`append-only`)** | `history_correct` | ❌ | ✅ | ✅ |
| **Setting 04 — WA Alert 4 Slot Penerima & Ambang (Unit/Meter)** | `wa_alert_recipients` | ❌ *(Log Read-Only)* | ✅ *(Tanpa Gateway)* | ✅ |
| **Setting 04 — Dual WA Gateway (`gateway1`/`gateway2`, URL, Token)** | *(Khusus Developer)* | ❌ | ❌ | ✅ |
| **Setting 06 — Kelola Akun (`admin`/`technician`) & `Log Aktivitas User`** | `users_manage` | ❌ | ✅ | ✅ *(+ Akun Dev & Atur Fitur)* |
| **Setting 07 — Pengaturan Pola Serial Number (SN)** | `sn_patterns` | ❌ | ✅ | ✅ |
| **Setting 01, 02, 03, 05, 08 — Cek Sistem, DB/Backup, Tunnel, Tiket API Key, Audit** | `setup_*`, `integration_tickets`, `security_audit` | ❌ | ❌ | ✅ |

---

## ✅ 5. Checklist Eksekusi Redesign UI (Wajib Diverifikasi Pasca-Redesign)

Jika dokumen ini dipakai untuk proyek redesign antarmuka website di masa mendatang, pastikan seluruh poin berikut lulus verifikasi sebelum rilis:

1. **Integritas Shell, Search Global, & Responsivitas**:
   - [ ] Desktop menampilkan 5 menu utama (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting` untuk Admin/Developer; 4 menu untuk Teknisi) + Search Global + Tools + Profil tanpa scroll horizontal di lebar `1440px`.
   - [ ] Navbar bawah mobile (`< md`) menampilkan 5 tombol seimbang (`Dashboard`, `Katalog`, **`Input`** di tengah, `Cek Tas`, `Laporan`), sedangkan `Setting` tetap dapat diakses dari dropdown menu header.
   - [ ] Search Bar Global hanya ada satu di header dan menyaring langsung **Katalog**, Tab **Laporan**, serta Tab **Log Aktifitas** sekaligus menampilkan dropdown hasil cepat lintas menu.
   - [ ] Header & footer desktop/mobile bersih dari penanda database (`MariaDB`) ataupun penanda kantor (`Kantor Pusat ISP`); detail DB hanya ada di **Setting → Database MariaDB & Backup**.
   - [ ] Pada mobile PWA, tinggi gabungan header dan bottom bar tetap $\le 15\%$ tinggi viewport dan tombol memiliki target sentuh $\ge 44\text{ px}$.
2. **Paritas Tema & Disiplin Zero-Pill**:
   - [ ] Mode terang dan gelap diuji pada **setiap** halaman, dropdown hasil cepat, tabel, dan modal tanpa teks gelap di latar gelap atau border putih mencolok.
   - [ ] Angka stok, sisa meter kabel (`m`), timestamp `WIB`, dan SKU/SN memakai `tabular-nums`.
   - [ ] Tidak ada `window.alert`/`window.confirm`/`window.prompt`, tidak ada kartu bersarang berlebih, dan seluruh tabel/panel memiliki 4 state (*Populated*, *Empty*, *Loading*, *Filtered/Error*).
3. **Paritas Fitur Kabel Roll (`roll_meter`) & Checklist Tas**:
   - [ ] Varian `roll_meter` menampilkan `Roll Utuh · Roll Terbuka · Total Meter` di Katalog, mendukung input banyak roll sekaligus di Modal Masuk, potong meter desimal FIFO di Modal Keluar, koreksi **2+ roll simultan** dengan Tier-2 `approve`, dan Panel Defisit di Dashboard.
   - [ ] Tab `Checklist Tas` khusus berfungsi mengecek kelengkapan isi tas (`LENGKAP`/`KETINGGALAN`/`RUSAK`), mengelola tas kantor, dan menyimpan riwayat pengecekan **tanpa memotong stok gudang**.
   - [ ] Simulator Tiket Eksternal mendukung `roll_meter` (konsumsi & refund otomatis ke roll asal) beserta dokumentasi rute `/api/integrasi/ticket/*`.
4. **Paritas Keamanan, Audit, & Cetak**:
   - [ ] Konfirmasi Tier 2 (`approve`) dan Tier 3 (`delete` / re-auth kata sandi 15 menit) bekerja di UI untuk semua aksi destruktif dan perubahan roll.
   - [ ] `Log Aktivitas User` tetap terpisah di kartu Kelola Akun, `Riwayat Transaksi` murni mutasi barang, ekspor Excel/CSV disanitasi CWE-1236, dan cetak label A4 tetap pas di lembar `210 × 296 mm`.
