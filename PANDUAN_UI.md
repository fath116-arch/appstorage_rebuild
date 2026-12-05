# PANDUAN_UI.md — Blueprint UI/UX, Arsitektur Menu, & Spesifikasi Redesign Website FieldOps IT (v1.4.1)

Dokumen ini adalah cetak biru (*blueprint*) resmi antarmuka pengguna, hierarki menu, rincian sub-tab, modal, tombol aksi, sistem tema & elevasi, validasi formulir visual, aturan hak akses, serta standar visual **FieldOps IT (`v1.4.1`)**—mencakup struktur **Produk-Only** (`jenis → produk → item / stok_jumlah`, tanpa Tipe Varian), layar stok 3-tab (`ProductStockDetailScreen`), **Stok Kabel Roll & Meter (`roll_meter`)**, **Search Bar Global di Header**, tab **Bag Check**, menu terpadu **Reports & Activity**, navbar mobile **floating notch** dengan **Input & Scan** di tengah, dan **Integrasi Tiket Dual Route**.

Selain menjadi peta dokumentasi menu saat ini, dokumen ini dirancang sebagai **spesifikasi siap-pakai untuk melakukan *UI Redesign* website** agar perombakan tampilan, layout, atau tema oleh desainer, pengembang frontend, maupun asisten AI tidak menghilangkan fungsi operasional, validasi keamanan, atau pembagian hak akses peran.

---

## 🎯 Prinsip Dasar Saat Melakukan Redesign UI

Agar proses desain ulang aman dan terstruktur, pisahkan dengan tegas dua aspek berikut:

| Aspek yang **Bebas Dirombak** Secara Visual (UI/Layout) | Kontrak Fungsional yang **Wajib Utuh** (Tidak Boleh Hilang) |
| :--- | :--- |
| Kerangka navigasi desktop (*Topbar dengan Search Global* atau *Left Collapsible Sidebar + Breadcrumb Topbar*), gaya kartu bento, spasi, animasi `motion` (`SlidingTabs`, `TabSlideView`), dan hierarki visual. | **5 Menu Utama** (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), **Alat Harian di Dropdown Utama** (`Cetak Label Batch A4`, `Ekspor Katalog Excel`, `Akses HP & QR Code`, `Download Source Code`), **Search Bar Global di Header**, **Tombol Tengah `Input & Scan` Mobile**, **Layar Stok Produk 3-Tab**, dan **8 Kartu Settings** yang terpetakan ke **`19 FeatureKey`**. |
| Pembaruan komponen form, drawer, tabel responsif, dan ikonografi fungsional. | Seluruh **alur Kabel Roll (`roll_meter`)**: masuk dalam `Roll`, keluar **Full Roll** vs **Meter FIFO**, koreksi **1 atau 2+ roll simultan**, panel defisit Home, & pesan WA detail roll + validasi formulir global (`formValidation.ts`). |
| Pengaturan palet netral terang/gelap (*Slate Charcoal*) dan tipografi display/isi. | **Konfirmasi Keamanan Bertingkat (Tier 0–3)** (`approve`, `delete`, target + re-auth sandi 15 menit), angka **`tabular-nums`**, zona waktu **`WIB`**, ekspor **CWE-1236**, dan isolasi **cetak A4 (`210×296 mm`)**. |

> **Catatan Arsitektur Tersederhana (`v1.3.5` → `v1.4.1`)**:
> - Fitur **Request & Alat**, **Migrasi Data Kabel Lama**, seluruh lapisan **Tipe Varian** (`19_v140_remove_tipe_variant.sql`), dan **penanda database/kantor (`MariaDB` / `Kantor Pusat ISP`) di header & footer** telah dihapus agar alur kerja lebih cepat, ringkas berbasis **Produk-Only**, dan bersih. Pengaturan koneksi database hanya tampil di **Settings → Database & Backup**.
> - Pencarian lokal di Katalog, Laporan, dan Log Aktifitas telah digabungkan ke **satu Search Bar Global di Header** (filter langsung tab aktif + dropdown hasil cepat lintas menu).
> - Sejak **`v1.4.1`**, menu utama memakai bahasa Inggris ringkas (**`Home`**, **`Catalog`**, **`Bag Check`**, **`Reports & Activity`**, **`Settings`**) termasuk seluruh sub-tab, sedangkan label formulir, validasi, toast, tombol CTA, dan *empty state* memakai Bahasa Indonesia baku (`docs/UX_WRITING.md`). Pada tampilan mobile, menu **`Settings`** dipindah ke **Dropdown Menu Header** agar slot tengah navbar bawah mobile *floating notch* diisi tombol aksi cepat **`Input & Scan`**. Transisi memakai pustaka **`motion`** (`^12.23.24`) + *View Transitions API* tanpa GSAP.

---

## 🧱 1. Fondasi Desain UI/UX, Token Visual, & Kontrak Keamanan

### A. Pilihan Pola Layout Shell untuk Redesign

1. **Opsi A — Left Collapsible Sidebar + Breadcrumb & Global Search Topbar *(Alternatif Redesign Desktop `1440px`)*:**
   - **Sidebar Kiri (`240px–264px`)**: Logo & nama aplikasi, 5 menu utama (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`) + indikator jumlah peringatan stok, serta pintasan alat (*Akses HP & QR Code*, *Ekspor Katalog Excel*, *Cetak Label Batch A4*).
   - **Topbar Tipis (1 Baris)**: *Breadcrumb* lokasi aktif (contoh: `Catalog / Products`), **Search Bar Global + dropdown hasil cepat lintas menu**, maksimal 1–2 tombol aksi primer di kanan (`whitespace-nowrap shrink-0`), pemilih tema (*Light / Dark / System*), serta menu profil akun.
2. **Opsi B — Single-Row Top Navbar + Global Search Header *(Pola Aktif `v1.4.1`)*:**
   - **Zona Kiri**: Logo + Tombol Dropdown Utama berisi daftar datar berurutan dari yang paling sering hingga paling jarang diakses (*Home*, *Catalog*, *Activity Log*, *Bag Check*, *Stock Report*, *Cetak Label Batch A4*, *Ekspor Katalog Excel (.xlsx)*, *Akses HP & QR Code PWA*, *Download Source Code (.ZIP)*, *Settings*).
   - **Zona Tengah**: 5 tautan menu utama satu baris dengan `SlidingTabsTrack` (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` — Teknisi melihat 4 menu karena `Settings` disembunyikan) + **Search Bar Global** (*inline* di desktop `md+`, tombol toggle ekspansi di mobile `< md`) yang memfilter tab aktif secara langsung sekaligus menampilkan dropdown hasil cepat lintas menu (*Products*, *Storage Boxes*, *Activity Log*, *Stock Report*).
   - **Zona Kanan**: Tombol pasang PWA (bila tersedia) dan dropdown Profil Pengguna khusus akun/tema/keluar (**tanpa** dropdown `Tools` terpisah maupun badge lokasi/database).
3. **Navigasi Mobile PWA *Floating Notch* (`< 768px`, Wajib di Kedua Opsi)**:
   - Bilah navigasi bawah melayang (*Floating Notch Bottom Navigation Bar*, `MobileBottomNav.tsx`) menampilkan **5 slot seimbang** dengan **`Input & Scan`** tepat di **tengah**: **`Home`** · **`Catalog`** · **[`Input & Scan`]** · **`Bag Check`** · **`Reports`**. Nama menu hanya tampil pada tab yang aktif di bawah lekukan notch.
   - Menu **`Settings`** pada mobile dipindahkan dari bottom bar ke **Dropdown Utama di Header** (logo kiri atas) agar slot tengah bottom bar fokus untuk tombol cepat **Input & Scan** (`MobileInputScanSheet` — opsi *Catat Barang Masuk + Scan SN*, *Catat Barang Keluar + Scan*, dan *Pindai Barcode/QR Cari Barang & Box* untuk semua peran).
   - Tinggi total elemen fixed/sticky (header + bottom bar) dijaga **$\le 15\%$ tinggi viewport mobile**, dengan ukuran target sentuh minimal **`44×44 px`**, `padding-bottom` memadai pada `<main>`, dan **bebas dari footer database/kantor**.

### B. Sistem Warna *Slate Charcoal*, Sudut Konsentris, *Layered Shadow*, & Validasi Visual (`v1.4.1`)

- **Proporsi Warna & Kanvas Bertingkat**:
  - **Mode Terang**: Kanvas `#f4f6f9` dengan aksen radial lembut, kartu solid `.glass` (`#ffffff`, sudut `2rem` / `32px`), panel inset `#f6f8fb` (`.ui-inset`), serta aksen utama **sage-emerald** moderat (`#4c9475` / `#33795c`).
  - **Mode Gelap *Slate Charcoal* Lembut (Tanpa Hitam Pekat, Bertingkat Layer 0 → Layer 4+)**:
    - Layer 0 Kanvas `#181d26` → Layer 1 Kartu & Navbar `#212834` → Layer 1.5 Panel Inset `#252e3c` → Layer 2 Kartu Interaktif & Bottom Bar `#28303f` → Layer 3 Dropdown `#2d3748` → Layer 4 Modal/Sheet `#323d50` → Layer 4+ Panel Modal Terangkat `#3a465c` & Toast `#384459`.
    - Sistem **4 Tingkat *Layered Shadow*** (`.ui-shadow-1` s/d `.ui-shadow-4`) menggabungkan *contact shadow*, *ambient diffusion*, dan *top rim highlight* tipis di mode gelap.
  - **Aksen Semantik Moderat**:
    - `emerald` / `#4c9475` / `#83c1a4` (aksi primer, status `Aman`, roll `UTUH`, sukses).
    - `amber` / `#e3bc63` (status `Menipis`, roll `TERBUKA`, peringatan).
    - `rose` / `#f29ca7` (status `Habis` / `Rusak` / `Defisit` / `stok_minus`, aksi destruktif).
    - `blue` / `#88b7f0` (aksi sekunder, informasi, navigasi aktif).
  - *Aturan Aksesibilitas*: Kontras teks, label, placeholder, dan ikon sekunder minimal **WCAG AA (`>= 4.5:1`)** pada seluruh layer dan **tidak pernah menyampaikan status lewat warna saja**.
- **Sudut Membulat Konsentris (*Concentric Nested Rounded Corners*)**:
  - Kartu utama memakai `.glass` bersudut `--radius-card: 2rem` (`32px`); modal, bottom sheet, dan dropdown memakai `rounded-3xl` (`2rem`).
  - Elemen di dalam wadah otomatis menghitung sudut proporsional `r_inner = max(0px, r_outer - padding)` melalui `.ui-concentric`, `.ui-inset`, dan `.ui-skeleton-nested`.
- **Konfigurasi Dual-Theme Tailwind v4**:
  - Wajib mempertahankan `@custom-variant dark (&:where(.dark, .dark *));` tepat di bawah `@import "tailwindcss";` pada stylesheet global, memadukan pasangan kelas terang/gelap pada setiap permukaan/teks/border, serta melarang trik override `!important`.
- **Tipografi & Angka Tabular**:
  - Gunakan font display/UI (`Inter`, `Plus Jakarta Sans`), serta wajib `font-mono tabular-nums` (`Space Mono`) pada **seluruh metrik stok, sisa meter kabel (`920.5 m`), harga, kode SKU/SN, nomor tiket, dan timestamp `WIB`**.
- **Disiplin *Zero-Pill* Metadata & Kontrol Pill**:
  - **Metadata statis** (tanggal, kategori, unit, nama pelaku) ditampilkan sebagai teks polos berpemisah `·` atau `/`, bukan tumpukan badge warna-warni.
  - Kontrol tab (`SlidingTabsTrack`), tombol aksi, segmen filter, dan input/select satu baris memakai `rounded-full` dengan label tergeser `padding-left: 1rem` (`label:has(+ ... .rounded-full)`).
  - **Dilarang**: kartu bersarang berlebihan di luar hierarki `.glass` → `.ui-inset`, border putih mencolok di tema gelap, prefix kode semu, atau ticker telemetri / status database di header maupun footer.
- **Layar Pembuka `1,3 Detik` vs *Refresh Skeleton* & Validasi Formulir Visual**:
  - `#app-splash` (`sp-text-shimmer`) hanya muncul **sebelum layar login** minimal `1.300 ms` (`MIN_VISIBLE_MS = 1300`); reload pasca-login (`F5`) maupun tombol **Refresh** langsung menampilkan header + `AppShellSkeleton` / `PageSkeleton` shimmer penuh.
  - Seluruh formulir halaman, `SettingsHub`, dan modal memakai `formValidation.ts`: memblokir tooltip native browser, menampilkan batas/bayangan hijau saat valid (`[data-field-valid="true"]`), serta animasi goyang merah (`ui-field-shake` 420 ms, `[data-field-invalid="true"]`) dan fokus ke kolom pertama yang salah.
- **Dialog In-App & 4 Keadaan Layar**:
  - **Dilarang memakai `window.alert`, `window.confirm`, atau `window.prompt`**—seluruhnya wajib menggunakan `ToastContext` dan modal konfirmasi in-app.
  - Setiap tampilan data wajib memiliki **4 state lengkap**: *Populated*, *Empty* (konteks + langkah memulai), *Loading* (`Skeleton` konsentris), dan *Filtered/Error* (pesan jelas + aksi lanjut/reset).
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
│ [1. Logo & Dropdown Utama] ─ [2. Search & 5 Tab] ─ [3. PWA & Profil Akun]    │
└────┬────────────┬──────────────┬────────────────────────┬────────────────────┘
     │            │              │                        │
     ▼            ▼              ▼                        ▼
┌─────────┐ ┌───────────┐ ┌────────────┐ ┌─────────────────────────┐ ┌────────┐
│  Home   │ │  Catalog  │ │ Bag Check  │ │   Reports & Activity    │ │Settings│
├─────────┤ ├───────────┤ ├────────────┤ ├────────────┬────────────┤ ├────────┤
│• 4 KPI  │ │4 Sub-Tab: │ │3 Sub-Tab:  │ │Tab 1:      │Tab 2:      │ │8 Kartu │
│• Filter │ │1.Products │ │1.Bag       │ │Stock Report│Activity Log│ │Inline: │
│  7/14/30│ │  (3-Card  │ │  Inspection│ │• Minggu WIB│• Filter IN/│ │(Mobile:│
│• 3 Grafk│ │  ->3-Tab) │ │2.Bag       │ │• Kop & 3   │  OUT/TRANS │ │ di Menu│
│• Panel  │ │2.Categori.│ │  Templates │ │  Tanda Tgn │• Koreksi   │ │ Dropdn)│
│  Defisit│ │3.Storage  │ │3.Inspection│ │• Ekspor    │  Audit     │ │1.SysChk│
│  Kabel  │ │  Boxes    │ │  History   │ │  ExcelJS   │• Cetak     │ │2.DB/Bkp│
│  (Admin/│ │4.Manage & │ │*Tanpa      │ │• Cetak A4  │  Dokumen   │ │3.Tunnel│
│  Dev)   │ │  Settings │ │ potong     │ │• Label QR  │• Modal:    │ │4.WA    │
│         │ │*Terhubung │ │ stok       │ │            │  Input/Out │ │5.Ticket│
│         │ │ ke Search │ │ gudang!*   │ │            │  & Multi-  │ │6.Users │
│         │ │ Global    │ │            │ │            │  Roll Kabel│ │7.SN Pat│
│         │ │           │ │            │ │            │            │ │8.Audit │
└─────────┘ └───────────┘ └────────────┘ └────────────┴────────────┘ └────────┘

Mobile Bottom Bar (< md, Floating Notch): [Home] [Catalog] [ INPUT & SCAN (Tengah) ] [Bag Check] [Reports]
                                               └─ Ketuk [INPUT] -> Sheet: Catat Masuk / Keluar / Pindai Cari Barang
```

### Rincian Item Menu Global pada Shell

1. **Search Bar Global di Header (Tengah / Atas)**:
   - **Desktop (`md+`)**: Input pencarian satu-satunya di header web (`Cari barang, box, mutasi, atau laporan...`, lengkap dengan tombol bersihkan `X` dan shortcut ESC).
   - **Mobile (`< md`)**: Tombol ikon pencarian (`44×44 px`) yang membuka baris pencarian ringkas tepat di bawah bar header agar topbar tetap padat.
   - **Perilaku Dual-Mode**:
     1. **Filter Langsung Tab Aktif**: Saat pengguna berada di **Catalog** (sub-tab *Products*, *Categories*, *Storage Boxes*, maupun *Manage & Settings* Kartu 01 & 03) atau **Reports & Activity** (baik Tab **Stock Report** maupun Tab **Activity Log**), ketikan di header langsung menyaring tabel/kartu aktif (disertai banner penanda pencarian aktif + tombol `Reset`).
     2. **Dropdown Hasil Cepat Lintas Menu**: Menampilkan hingga 4 grup hasil cepat secara real-time (**Products**, **Storage Boxes**, **Activity Log**, dan **Stock Report**) — klik hasil otomatis berpindah ke tab & sub-tab/box terkait!
2. **Dropdown Utama (Kiri Atas)** — daftar datar satu tingkat tanpa pengelompokan, diurutkan dari yang paling sering hingga paling jarang diakses (sesuai `FeatureKey` peran):
   1. `Home`
   2. `Catalog` (+ lencana jumlah peringatan stok)
   3. `Activity Log` *(Tab Activity Log pada Reports & Activity)*
   4. `Bag Check`
   5. `Stock Report` *(Tab Stock Report pada Reports & Activity)*
   6. `Cetak Label Batch A4` (`reports_view`)
   7. `Ekspor Katalog Excel (.xlsx)` (sanitasi CWE-1236, `reports_export`)
   8. `Akses HP & QR Code PWA`
   9. `Download Source Code (.ZIP)`
   10. `Settings` *(akses utama Settings pada mode Mobile & Tablet)*
   - **Bagian Bawah Dropdown**: Pemilih Tema (`Light`/`Dark`/`System`), lencana versi aktif (membuka Modal Status Go-Live), dan tombol `Refresh` sinkronisasi server.
3. **Dropdown Profil Akun (Kanan Atas)** *(khusus akun & sesi)*:
   - Ringkasan nama, departemen, peran server, status akun, pemilih tema ringkas, tombol `Kelola Akun (Settings)` / `Matriks Wewenang Akun`, dan `Keluar (Logout)` (**tanpa** menu Tools terpisah maupun keterangan database/server).
4. **Footer Global**:
   - Identitas **FieldOps IT**, lencana versi **`v1.4.1`**, tautan `Unduh Berkas Aplikasi (.ZIP)`, dan zona waktu `WIB (Asia/Jakarta)` (**tanpa** penanda database MariaDB atau label kantor).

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

### 1. Menu Utama: `Home` (`Dashboard.tsx`)
- **Feature Key**: `dashboard` (`Developer`, `Admin`, `Teknisi`).
- **Tujuan**: Ringkasan kesehatan inventori real-time, tren pergerakan WIB, dan pusat peringatan defisit stok kabel.
- **Zona & Komponen Tata Letak**:
  1. **Hero & Filter Rentang (`PageHeroCard` + `HeroSegmentedTrack`)**: Pemilih rentang waktu **`7 Days` / `14 Days` / `30 Days` (WIB)** serta tombol pintas `Catat Barang Keluar` (Admin/Developer) & `Cek Tas Lapangan` (mengarahkan ke tab `Bag Check`).
  2. **4 Kartu KPI Utama (`BentoKpiTile`)**: Total produk aktif, total stok tersedia (+ total meter kabel), barang menipis/habis, dan pergerakan mutasi periode aktif.
  3. **Panel Peringatan Defisit Stok Kabel (`stok_minus`, Khusus `Admin` & `Developer`)**:
     - Muncul otomatis ketika terdapat transaksi kabel dengan stok fisik tidak mencukupi (`stok_minus = 1`, `deficit_meters > 0`).
     - Menampilkan nama produk kabel, nomor referensi/tiket, jumlah meter diminta, besar **defisit (`-X m`)**, nama teknisi/pelaku, dan waktu WIB.
     - **Tombol Aksi**: `Tandai Selesai` (`resolve`) untuk menutup alert setelah stok fisik disesuaikan/diisi ulang.
  4. **Grid Analitik Grafik & Daftar**: *Area Chart* tren barang masuk vs keluar (WIB), *Top Moving* dengan `SegmentBar`, *Donut Chart* sebaran stok per kategori, dan daftar barang keluar terbaru.

---

### 2. Menu Utama: `Catalog` (Katalog Data Barang Produk-Only & Manajemen Roll Kabel)
- **Feature Key**: `catalog_view` (lihat), `catalog_manage` (ubah/hapus), `catalog_import` (impor), `stock_in_out` (mutasi/roll).
- **Kontrol Tampilan Bersama (Toolbar di Semua Sub-Tab)**:
  - **Pencarian Terpusat**: Seluruh sub-tab (`Products`, `Categories`, `Storage Boxes`, serta `Manage & Settings` Kartu 01 & 03) terhubung langsung ke **Search Bar Global di Header**.
  - **Mode Data Display**: Pengalih 3 mode (**`Cards`**, **`Compact Table`**, **`Compact List`**) tersimpan per sub-tab di `localStorage`.
  - **Batch Pagination**: Pemilih jumlah data per halaman **`10` / `25` / `50` / `100`** + navigasi halaman *Sebelumnya / Berikutnya*.

#### Sub-Tab 2.1 — `Products` (Model Produk-Only & Dropdown 3 Kartu Kondisi)
- **Filter**: 4 Kartu KPI cepat (`All`, `Safe`, `Low Stock`, `Empty`), filter `Kategori`, filter `Sifat Pergerakan` (`fast_moving`/`recycle`), filter `Kategori Barang` (`Alat` vs `Barang Habis Pakai`), serta pencarian produk/prefix ID melalui Search Bar Global di header.
- **Tombol Header**: `+ Tambah Produk` (`catalog_manage`), `Impor Excel / Sheet` (`catalog_import`), `Input Stok Massal` (`stock_in_out`).
- **Dropdown 3 Kartu Kondisi & Layar Stok 3-Tab (`ProductStockDetailScreen.tsx`)**:
  - Mengklik baris/kartu **Produk** membuka panel dropdown berisi **3 kartu ringkasan kondisi**: **`All Stock`** (`stok_total`), **`New / Normal`** (`stok_baru_normal` — khusus kondisi `Baru` + `Baik`), dan **`Damaged`** (`stok_rusak`).
  - Mengklik salah satu dari 3 kartu membuka layar penuh **`ProductStockDetailScreen.tsx`** di dalam tab `Catalog` pada tab yang sesuai (`All Stock`, `New / Normal`, `Damaged`) untuk melihat detail SN/Box/Roll, ubah kondisi, pindah box, hapus, maupun catat masuk/keluar.
  - Khusus produk **`roll_meter`**, ringkasan menampilkan **`X Roll Utuh · Y Roll Terbuka · Total Z m`** (`tabular-nums`), `roll_length_default`, serta tombol **`Kelola Roll Kabel`**.

#### Sub-Tab 2.2 — `Categories`
- Grid/tabel/daftar kartu kategori (jenis) berisi jumlah produk dan ringkasan stok; klik kartu membuka daftar produk di dalam kategori tersebut lengkap dengan dropdown 3 kartu kondisi dan akses ke `ProductStockDetailScreen`.

#### Sub-Tab 2.3 — `Storage Boxes`
- Daftar kartu/tabel/ringkas Storage Box (`BX-...`, lokasi/keterangan, jumlah unit) yang tersaring otomatis dari Search Bar Global di header; tombol `+ Buat Box Baru`, `Buka Isi Box`, `Cetak Label QR Box`, dan `Hapus Box`.

#### Sub-Tab 2.4 — `Manage & Settings` (`Admin` & `Developer`)
Terstruktur dalam tepat **4 Kartu Pengaturan** yang mencerminkan tab Katalog Produk-Only:
1. **`01. Pengaturan Produk`**: Filter kategori + filter pencarian global header, seleksi massal multi-pilih Produk, tombol `Pindah Kategori Massal`, `Hapus Produk Terpilih` (`delete`), serta ubah aturan ID & mode stok.
2. **`02. Pengaturan Kategori & Anggota Produk (Manual)`**: Buat/ubah/hapus kategori (`Pindahkan produk ke kategori lain` vs `Hapus beserta seluruh produknya`), hapus massal kategori, dan panel penetapan keanggotaan produk ke kategori secara manual.
3. **`03. Pengaturan Storage Box`**: Terhubung ke Search Bar Global header, buat box, buka isi box, dan hapus massal multi-pilih Storage Box (`delete`).
4. **`04. Aturan ID, Impor Excel/Sheet & Pemulihan Data`**: Pintasan ke `Impor Excel/Google Sheet`, `SN Patterns`, `Kotak Sampah 14 Hari`, dan `Pulihkan Arsip JSON`.

#### Modal-Modal Turunan Menu Catalog
1. **Modal Manajemen Roll Kabel (`CableRollsModal`)**: Ringkasan `Roll Utuh`, `Roll Terbuka`, `Roll Habis`, `Total Meter Tersisa`; Tab 1 `Roll List` & riwayat `cable_usage_entries`; Tab 2 `Adjust Rolls` (multi-pilih **1 atau 2+ roll simultan**, `Sisa Baru (m)`, alasan wajib, konfirmasi Tier-2 `approve`).
2. **Modal Isi Box (`BoxContentModal`)**: Unit ber-ID (`per_id`), stok non-SN (`jumlah`), dan roll kabel (`roll_meter`) di box; ubah kondisi, pindah box/produk kompatibel, hapus satuan/massal (`delete`).
3. **Modal Koreksi Aturan ID Produk**: Ubah `nama`, `sumber_id`, `mode_stok`, `prefix_id`, `pola_id`, dan `roll_length_default` (Tier-3 + re-auth sandi bila `id_dikunci = 1`).
4. **Modal Impor Katalog (`CatalogImportModal`)**: Unduh Template `.xlsx` level Produk (`Mode_Stok`, `Roll_Length_Default`, `Pola_ID`, `Daftar_Serial_Number`), unggah file / Google Spreadsheet Publik, pratinjau, & impor atomik.
5. **Modal Kotak Sampah (`TrashModal`) & Konfirmasi Hapus (`ConfirmDeleteModal`)**: Retensi 14 hari + konfirmasi ketik `delete`.

---

### 3. Menu Utama: `Bag Check` (`ChecklistView` — Khusus Pengecekan Isi Tas)
- **Feature Key**: `checklist` (`Teknisi`, `Admin`, `Developer`).
- **Tujuan**: Pengecekan fisik kelengkapan isi tas kerja teknisi sebelum berangkat atau saat kembali dari lapangan, **tanpa memotong ataupun mereservasi stok gudang**.
- **3 Sub-Tab Langsung (`TabSlideView`)**:
  1. **`Bag Inspection`**: Pilih **Tas Kerja Kantor** (`BAG_TEMPLATE`) atau bawaan, pilih **`Phase 1: Departure Check`** atau **`Phase 2: Return Check`**, centang **`LENGKAP`** / **`KETINGGALAN`** / **`RUSAK`**, lalu klik `Simpan Hasil Pengecekan Tas`.
  2. **`Bag Templates`**: Buat/ubah/hapus paket tas kerja kantor (`GET/POST/PUT/DELETE /api/checklists/bags`) berbasis `produk_id`.
  3. **`Inspection History`**: Riwayat pengecekan tas beserta pemeriksa, fase, rincian item, dan timestamp `WIB`.

---

### 4. Menu Utama: `Reports & Activity` (`ReportsAndActivityView` — Gabungan 2 Tab)
Halaman ini menyatukan pelaporan stok periodik dan log aktivitas keluar/masuk barang dalam satu destinasi navigasi dengan **2 Sub-Tab Segmented (`SlidingTabs` + `TabSlideView`)**:

#### Sub-Tab 4.1 — `Stock Report` (`WeeklyReport` — Laporan Pergerakan Mingguan & Cetak)
- **Feature Key**: `reports_view`, `reports_export`, `reports_config`.
- **Komponen & Kontrol**: Filter rentang pekan WIB (`Senin 00:00` – `Minggu 23:59:59 WIB`), panel jam server (`/api/reports/debug-clock`), editor Kop & Lembar Pengesahan (`REPORT_APPROVAL_CONFIG`), ringkasan KPI termasuk `totalInMeters`/`totalOutMeters` kabel terpisah, tabel rekap `tabular-nums`, ekspor **ExcelJS `.xlsx` (CWE-1236)**, `CSV`, dan cetak A4 (`PrintReportModal`).

#### Sub-Tab 4.2 — `Activity Log` (`TransactionHistory` — Log Barang Masuk & Keluar)
- **Feature Key**: `history_view`, `stock_in_out`, `history_correct`.
- **Isi Layar**: Ringkasan mutasi, filter **`All` / `IN` / `OUT` / `TRANSFER`** + Search Bar Global Header, tombol `Ekspor Excel`, `+ Catat Barang Masuk`, `- Catat Barang Keluar`, dan ledger mutasi barang murni (terpisah dari `Log Aktivitas User`) dengan `Cetak Bukti` & `Catat Koreksi Audit` (`append-only`).
- **Modal Turunan & Tombol Tengah Mobile `Input & Scan`**:
  1. **Bottom Sheet `Input & Scan` (`MobileInputScanSheet`, Tengah Mobile Bottom Bar)**: Catat Barang Masuk (+ Scan SN), Catat Barang Keluar (+ Scan), dan Pindai Barcode/QR Cari Barang & Box (semua peran termasuk Teknisi).
  2. **Modal Barang Masuk (`StockInputModal`)**: Mode `single_scan` (`SCAN_SN` ketat + Uji Pola), `bulk_auto`, `quantity`, dan **`cable_roll`** (dalam satuan **`Roll`** + panjang meter per roll).
  3. **Modal Barang Keluar (`StockInOutModal`)**: Pencarian 300ms + Keranjang Keluar multi-item + pilihan kabel **`Full Roll`** (`UTUH` saja; `TERBUKA` diarahkan ke Meter) vs **`Meter FIFO`** + cetak surat jalan.

---

### 5. Menu Utama: `Settings` (`SettingsHub` — 8 Kartu Inline Penuh)
*(Pada layar Desktop `xl:` tampil di top navbar; pada layar Mobile `< md` diakses melalui Dropdown Utama di logo kiri atas karena slot bottom bar digantikan oleh tombol tengah `Input & Scan`.)*
Halaman Settings tampil sebagai **grid 8 kartu ringkas** yang muncul bertahap (`useStaggerIn`), dan saat diklik membuka **panel kerja penuh inline** dengan bilah navigasi `← Kembali ke Settings / Nama Kartu` (bukan modal bertumpuk), lengkap dengan validasi formulir visual (`formValidation.ts`):

| No | Nama Kartu Settings | Feature Key & Peran Bawaan | Sub-Tab / Panel & Tombol Aksi Utama |
| :-: | :--- | :--- | :--- |
| **01** | **System Check** | `setup_check` (`Developer`) | Diagnostik 5 lapis (`.env`, MariaDB, Admin, WA Gateway, Cloudflare Tunnel), **Tes Login 6 Tahap (`setup:test-login`)**, **Toggle `DEMO_MODE` (Sembunyikan/Tampilkan Data Demo `is_demo = 1`)**, daftar skrip CLI (`setup:*`, `sampah`, `demo:*`), & tombol `Jalankan Cek Sistem`. |
| **02** | **Database & Backup** | `setup_database` (`Developer`) | **Satu-satunya lokasi info & pengaturan koneksi MariaDB** (`.env` DB: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`), status pool aktif, tombol `Uji Koneksi & Muat Ulang Pool`, dan tombol **`Unduh Backup JSON Inventori`** (`version: '1.4.1'`, bebas kredensial akun). |
| **03** | **Cloudflare Tunnel** | `setup_tunnel` (`Developer`) | Pengaturan `CLOUDFLARE_TUNNEL_TOKEN` & `CLOUDFLARE_PUBLIC_URL`, validasi struktur token, uji URL `/api/health`, serta **QR Code Akses PWA HP**. |
| **04** | **WhatsApp Alerts** | `wa_alert_recipients` (`Admin`, `Developer`) + Gateway (`Developer`) | **3 Tab**: **(1) Config**: **Dual Gateway (`gateway1` & `gateway2`, mode `failover`/`primary_only`/`broadcast_both`, slider ON/OFF, URL/Token, tombol `Uji Gateway` — khusus `Developer`)**; **4 Slot Penerima (`Slot 1..4` dengan saklar ON/OFF individual)**, jam aktif, cooldown 15 menit, & tombol `Simpan` / `Kirim Tes`. **(2) Thresholds & Watchlist**: Matriks `Produk > Global` (unit maupun **jumlah Roll aktif + sub-info Total Meter** untuk kabel `roll_meter`), saklar Watchlist. **(3) Delivery Logs**: Riwayat pesan terkirim/gagal/cooldown. |
| **05** | **Ticket Integration** | `integration_tickets` (`Developer`) | **4 Tab**: **(1) `Ticket API Keys`**: Buat/edit/toggle/hapus key SHA-256 (`tickets.consume`, `tickets.refund`, `inventory.read`, `expiresAt`, `rateLimitPerMin`). **(2) `Live Simulator`**: Mode `Potong Stok` vs `Kembalikan Stok` (`/api/tickets/*`) untuk `serial`, `quantity`, & `roll_meter`; tombol `Uji Retry Idempoten` & *Live Response Inspector*; serta referensi `/api/integrasi/ticket/*`. **(3) `Activity Logs`**: Filter `WEBHOOK`/`SIMULATOR`/`ADMIN_UI`. **(4) `API Docs`**: Base URL dinamis + snippet `cURL`, `JavaScript`, `Python`, `PHP`. |
| **06** | **User Accounts** | `users_manage` (`Admin`, `Developer`) | **5 Sub-Tab**: **(1) `Roles Matrix`**: Ringkasan wewenang 3 peran kanonis. **(2) `Approval Requests`**: Setujui / tolak akun pending. **(3) `User Management`**: Ubah status, reset kata sandi, hapus akun (`Admin` hanya kelola `admin` & `technician`; **`Developer` memiliki tombol `Atur Fitur` 19 saklar slider ON/OFF & `Reset ke Bawaan Peran`**). **(4) `Create User`**: Form tambah akun baru. **(5) `Activity Logs`**: Riwayat login/logout/sesi/akun terpisah dari riwayat barang. |
| **07** | **SN Patterns** | `sn_patterns` (`Admin`, `Developer`) | CRUD pola validasi & normalisasi barcode/QR (`#`, `A`, `?`, `*`) + pengujian pola ekstraksi `SCAN_SN`. |
| **08** | **Security & Trash** | `security_audit` (`Developer`) | Rangkuman hasil audit keamanan PBKDF2/sesi/CWE-1236, catatan optimasi bundle, & pintasan membuka **Kotak Sampah 14 Hari**. |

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
   - [ ] Desktop menampilkan 5 menu utama (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` untuk Admin/Developer; 4 menu untuk Teknisi) dengan `SlidingTabsTrack` + Search Global + Dropdown Utama + Profil tanpa scroll horizontal di lebar `1440px`.
   - [ ] Navbar bawah mobile *floating notch* (`< md`) menampilkan 5 slot seimbang (`Home`, `Catalog`, **`Input & Scan`** di tengah, `Bag Check`, `Reports`) dengan nama menu hanya pada tab aktif, sedangkan `Settings` diakses dari dropdown menu header.
   - [ ] Search Bar Global hanya ada satu di header dan menyaring langsung **Catalog**, Tab **Stock Report**, serta Tab **Activity Log** sekaligus menampilkan dropdown hasil cepat lintas menu.
   - [ ] Header & footer desktop/mobile bersih dari penanda database (`MariaDB`) ataupun penanda kantor (`Kantor Pusat ISP`); detail DB hanya ada di **Settings → Database & Backup**.
   - [ ] Pada mobile PWA, tinggi gabungan header dan bottom bar tetap $\le 15\%$ tinggi viewport dan tombol memiliki target sentuh $\ge 44\text{ px}$.
2. **Paritas Tema *Slate Charcoal*, *Concentric Corners*, Animasi, & Validasi Form**:
   - [ ] Mode terang dan mode gelap *Slate Charcoal* (`#181d26` s/d `#3a465c`, 4 tingkat *layered shadow*, kontras **WCAG AA >= 4.5:1**) diuji pada setiap halaman, dropdown, tabel, dan modal tanpa hitam pekat maupun border putih mencolok.
   - [ ] Sudut membulat konsentris (`2rem` / `rounded-3xl` + `.ui-inset` / `.ui-skeleton-nested`), `SlidingTabs` + `TabSlideView`, dan *View Transitions* lingkaran melebar berjalan mulus serta menghormati `prefers-reduced-motion`.
   - [ ] Layar pembuka `#app-splash` (`1,3 detik`) hanya tampil pra-login; reload/refresh pasca-login langsung menampilkan header + `PageSkeleton` shimmer penuh.
   - [ ] Validasi visual `formValidation.ts` memberi batas/bayangan hijau saat valid dan goyang merah + fokus kolom pertama saat salah/kosong tanpa tooltip native browser; angka stok, meter (`m`), WIB, & SKU/SN memakai `tabular-nums`.
   - [ ] Tidak ada `window.alert`/`window.confirm`/`window.prompt`, dan seluruh tabel/panel memiliki 4 state (*Populated*, *Empty*, *Loading*, *Filtered/Error*).
3. **Paritas Produk-Only, Kabel Roll (`roll_meter`), & Bag Check**:
   - [ ] Mengklik produk di Catalog menampilkan 3 kartu kondisi (`All Stock`, `New / Normal`, `Damaged`) dan membuka `ProductStockDetailScreen` 3-tab langsung pada tab yang sesuai.
   - [ ] Produk `roll_meter` menampilkan `Roll Utuh · Roll Terbuka · Total Meter` di Catalog, masuk dalam satuan `Roll`, keluar memilih **Full Roll** vs **Meter FIFO**, koreksi **2+ roll simultan** dengan Tier-2 `approve`, dan Panel Defisit di `Home`.
   - [ ] Tab `Bag Check` khusus berfungsi mengecek kelengkapan isi tas (`LENGKAP`/`KETINGGALAN`/`RUSAK`), mengelola tas kantor, dan menyimpan riwayat pengecekan **tanpa memotong stok gudang**.
   - [ ] Simulator Tiket Eksternal mendukung `roll_meter` (konsumsi & refund otomatis ke roll asal) beserta dokumentasi rute `/api/integrasi/ticket/*`.
4. **Paritas Keamanan, Audit, & Cetak**:
   - [ ] Konfirmasi Tier 2 (`approve`) dan Tier 3 (`delete` / re-auth kata sandi 15 menit) bekerja di UI untuk semua aksi destruktif dan perubahan roll.
   - [ ] `Activity Logs` di Kartu `User Accounts` tetap terpisah dari mutasi barang di `Reports & Activity`, ekspor Excel/CSV disanitasi CWE-1236, dan cetak label A4 tetap pas di lembar `210 × 296 mm`.
