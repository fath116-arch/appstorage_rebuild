# FieldOps IT - Sistem Manajemen Inventaris & Operasional Teknisi Lapangan

![Version](https://img.shields.io/badge/version-v1.5.0-emerald.svg)
![React](https://img.shields.io/badge/React-19.3.0-61DAFB?logo=react)
![Express](https://img.shields.io/badge/Express-5.0.0-000000?logo=express)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16_Alpine-4169E1?logo=postgresql&logoColor=white)
![MariaDB](https://img.shields.io/badge/MariaDB-11.4_LTS_(opsional)-003545?logo=mariadb)
![Docker](https://img.shields.io/badge/Docker-24.0+-2496ED?logo=docker)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-3178C6?logo=typescript)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4.3.3-38BDF8?logo=tailwindcss)

FieldOps IT adalah aplikasi web manajemen inventaris data barang, pencatatan mutasi stok masuk/keluar, pengecekan kelengkapan isi Multi-Tas kerja lapangan (`Checklist Tas`), integrasi sistem tiket eksternal, dan laporan mingguan pergerakan barang. Dikembangkan secara mandiri (*on-premises single-office*) berbasis **React 19**, **Express 5**, **PostgreSQL 16** *(default Docker, dengan profil opsional **MariaDB 11.4**)*, dan **Docker Container** tanpa ketergantungan pada layanan cloud pihak ketiga.

---

## 🌟 Fitur Utama (v1.5.0)

- **Pemulihan Sandi OTP WhatsApp, Ikon Mata Sandi, & Deteksi Sesi Iframe/Safari *(Terbaru pasca-v1.5.0)***:
  - **Lupa Kata Sandi via OTP WhatsApp 6 Digit (`25_password_reset_otp.sql`, `PasswordResetService`)**: Reset sandi mandiri pada 1 form (Username, Kode 6 digit + tombol **Kirim Kode** jeda 60 detik, Sandi Baru) dengan hash PBKDF2 100k, masa berlaku 5 menit, sekali pakai, maks 5 salah hangus, batas per akun di database (`3 kode/jam`, `7 kode/24 jam`, `3 ganti sandi/24 jam`), respons anti-enumerasi seragam, failover Gateway 1 → 2, pencabutan seluruh sesi aktif, dan notifikasi WA pemilik akun. Pembuatan akun baru wajib nomor WhatsApp valid; akun lama dapat diperbarui melalui **Ubah Nomor WhatsApp** di **Kelola Akun**.
  - **Komponen Ikon Mata Seragam & Cookie Sesi Adaptif**: Seluruh kolom kata sandi/token rahasia memakai `PasswordInput`, serta login otomatis menyesuaikan atribut cookie (`SameSite=None; Partitioned` untuk iframe Preview HTTPS, `SameSite=Lax` untuk tab langsung seperti Safari macOS).
- **Sistem Warna OKLCH 60-30-10, Komponen Bersama, Penguatan Sesi, & Pemeriksa Kontras *(Baru di v1.5.0)***:
  - **Satu Sumber Warna OKLCH & Pemeriksa Otomatis (`palette.ts`, `lint:colors`, `check:contrast`)**: Seluruh warna didefinisikan terpusat di `frontend/src/theme/palette.ts` dengan role semantik (`cta`, `inverse`, `accent`, `success`, `warning`, `danger`, `info`, `control`, `track`, `text-inflow`/`text-outflow`), halaman pratinjau dev-only `/dev/palette`, penjaga build produksi `verify:dist`, dan pemeriksa kontras WCAG 2.1 otomatis (`npm run check:contrast`).
  - **Pustaka Komponen Bersama, Sidebar Responsif, & Penguatan Sesi**: Menyatukan `Button`/`IconButton`, `FormControls`, `Modal`, `StatusPill`/`Spinner`, `Card`/`CardInset`, `Table`/`Pagination`, `Tabs`/`Segmented`, `Checkbox`/`Radio`/`Switch`, *Expanding/Push Sidebar*, filter periode tersinkron, serta penguatan sesi (access token 15m, idle 6j, absolut 12j, kuota 2 perangkat, dan tab **Active Sessions**).
- **UI Restyle *Slate Charcoal*, *Sliding Tabs*, *Concentric Corners*, Navigasi `Home`, & Validasi Formulir Global *(v1.4.1)***:
  - **Desain Kartu Bento, *Concentric Nested Rounded Corners*, & Sistem *Layered Shadow* (`867f63c`, `7d1ee38`, `fafcf05`)**: Kartu solid `.glass` bersudut `2rem`, pewarisan sudut dalam proporsional (`.ui-concentric`, `.ui-inset`, `.ui-skeleton-nested`), serta 4 tingkat bayangan berlapis (`.ui-shadow-1` s/d `.ui-shadow-4`) dengan kanvas gelap **Slate Charcoal** lembut bertingkat (`#181d26` s/d `#3a465c`), palet *sage-emerald* moderat, dan keterbacaan teks **WCAG AA (`>= 4.5:1`)**.
  - **Navigasi Mobile *Floating Notch*, *Sliding Tabs*, & *View Transitions* (`867f63c`, `c681ded`, `fafcf05`)**: Menu utama memakai penamaan bahasa Inggris ringkas (**`Home`**, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`) beserta sub-tab seragam, highlight tab bergeser (*spring* `SlidingTabsTrack`), geser konten antar-subtab (`TabSlideView`), transisi lingkaran melebar *View Transitions API*, serta bar navigasi bawah mobile mengambang (`MobileBottomNav`) dengan tombol aksi tengah **Input & Scan**.
  - **Isolasi Layar Pembuka `1,3 Detik`, Validasi Formulir Visual, & Settings Hub (`7d1ee38`, `a49dc66`)**: Layar pembuka `#app-splash` tampil khusus pra-login minimal `1,3 detik` (sedangkan reload/refresh pasca-login langsung menampilkan `PageSkeleton` shimmer penuh), ditambah validasi visual terpadu di seluruh formulir (`formValidation.ts` — batas/bayangan hijau saat valid dan animasi goyang merah + auto-fokus saat kosong/salah) serta penyempurnaan kartu `SettingsHub`.
- **Model Katalog Produk-Only, Dropdown 3 Kartu Kondisi, & Layar Stok 3-Tab *(v1.4.0)***:
  - **Penghapusan Total `Tipe Varian` (`19_v140_remove_tipe_variant.sql`)**: Seluruh lapisan tabel `tipe` / `tipe_nilai` dan tabel legacy `request` dihapus permanen sehingga struktur inventori menjadi ringkas: **`jenis` → `produk` → `item` / `stok_jumlah`**. Aturan ID, `mode_stok` (`per_id` / `jumlah` / `roll_meter`), & ambang WA kini langsung menempel pada **Produk**.
  - **Dropdown 3 Kartu Kondisi & Layar Penuh 3-Tab (`CatalogV2Manager.tsx`, `ProductStockDetailScreen.tsx`)**: Mengklik produk di Katalog membuka dropdown 3 kartu (**All Stock**, **New / Normal** khusus kondisi `Baru`+`Baik`, dan **Damaged**). Klik salah satu kartu membuka layar daftar stok produk 3-tab di dalam tab Katalog pada tab yang sesuai.
  - **Konsistensi Satuan Kabel Roll vs Meter**: Katalog & WA Alert mengevaluasi kabel dalam **Roll aktif (`UTUH + TERBUKA`)** dengan sub-info Total Meter; **Masuk** membaca satuan **`Roll`**; **Keluar** gudang menawarkan **Full Roll** vs **Meter FIFO**; serta Riwayat, Home, & Laporan memisahkan total meter tanpa mengubah log asli DB.
  - **Startup Database Bersih (`is_demo = 0`) + Mode Demo Terisolasi (`DemoDataService`)**: Inisialisasi awal DB produksi hanya memuat konfigurasi sistem (`pengaturan`, `wa_config`) tanpa akun seed di repositori; buat akun admin pertama melalui `npm run setup:admin` (akun dev lokal mode memori dibaca dari `.local/dev-users.json` yang masuk `.gitignore`). Seluruh contoh katalog, box, roll kabel, transaksi, dan API key berada di `DemoDataService` (`is_demo = 1`) dan dapat dikelola via Settings atau `npm run demo:seed` / `demo:clean`.
- **Alur Operasional Tersederhana, `Laporan & Aktifitas` (2 Tab), Search Bar Global, & Mobile `Input` Tengah *(v1.3.5)***:
  - **Penghapusan Fitur Request & Migrasi Kabel Lama + Header/Footer Bersih**: Fitur `Request & Alat` (`/api/requests/*`) dan `Migrasi Data Kabel Lama` dihapus, sekaligus membersihkan seluruh label database/kantor dari header & footer (pengaturan DB terpusat di **Setting → Database MariaDB & Backup**).
  - **Menu Terpadu `Laporan & Aktifitas` (`ReportsAndActivityView.tsx`) & Mobile `Input` di Tengah (`MobileInputScanSheet.tsx`)**: Menggabungkan Laporan & Log Aktifitas (2 tab) dengan 5 menu desktop (`4` untuk Teknisi); pada mobile (`< md`), tombol cepat **`Input`** berada di tengah navbar bawah.
  - **Satu Search Bar Global di Header (`Navbar.tsx`)**: Menggantikan search bar lokal di Katalog, Tab Laporan, dan Tab Log Aktifitas dengan filter langsung + dropdown hasil cepat lintas menu.
  - **Tab Navbar `Checklist Tas` (`ChecklistView.tsx`)**: Memeriksa kelengkapan isi tas kerja (`KEBERANGKATAN`/`KEPULANGAN`) & mengelola Multi-Tas Kerja Kantor (`BAG_TEMPLATE`) tanpa memotong stok gudang.
- **Sistem Stok Kabel Berbasis Roll & Meter (`roll_meter`), Koreksi Multi-Roll, & Notifikasi WA Detail Roll *(v1.3.1.0)***:
  - **Pelacakan Roll & Meter Presisi (`cableStockService.ts`, `17_v1310_cable_roll_meter.sql`)**: Mendukung mode stok ke-3 **`roll_meter`** dengan status per roll (`UTUH`, `TERBUKA`, `HABIS`), aritmetika integer-sentimeter bebas galat desimal, serta pemotongan FIFO otomatis (roll `TERBUKA` sisa terkecil dahulu lalu roll `UTUH` terlama) pada input/output stok maupun integrasi tiket.
  - **Koreksi 2+ Roll Simultan & Defisit Stok**: Mendukung penyesuaian **1 hingga 2+ roll sekaligus secara atomik** (`adjust-batch` dengan alasan wajib & konfirmasi Tier-2 `"approve"`) serta pencatatan defisit (`stok_minus`) di Dashboard Admin/Developer.
  - **Notifikasi WhatsApp Kabel Berjenjang (`tipe > produk > global`)**: Ambang dihitung dalam satuan **total meter** (cooldown 15 menit) dan pesan WA otomatis memuat jumlah **Roll Utuh**, **daftar Roll Terbuka per meter**, **Total Meter Tersisa**, serta penanda defisit bila stok minus.
- **Integrasi Tiket Eksternal Dual Route (`/api/tickets/*` & `/api/integrasi/ticket/*`) & Mode Tampilan Katalog *(v1.2.10 – v1.3.1.0)***:
  - **Dual Route Tiket & Idempotensi**: Mendukung `serial`, `quantity`, maupun `roll_meter` pada **`/api/tickets/*`** (`GET /stock` multi-token, `POST /consume` idempoten SHA-256 + `timingSafeEqual`, dan `POST /refund` otomatis mengembalikan meter ke roll asal `HABIS → TERBUKA → UTUH`), ditambah rute khusus **`/api/integrasi/ticket/*`** (`GET /jenis-kabel`, `POST /pemakaian-kabel` idempoten/upsert saat meter berubah, dan `DELETE /pemakaian-kabel/:ticket_id`).
  - **Mode Data Display & Batch Katalog (`10 / 25 / 50 / 100`)**: Pengalih tampilan **Kartu**, **Tabel Padat**, dan **Daftar Ringkas** pada seluruh 4 subtab Katalog.
- **Manajemen Katalog, Stok Non-SN, & Pemindahan Barang Lanjutan *(v1.2.9)***:
  - **Hapus Langsung Stok Non-SN (`stok_jumlah`)**: Stok tanpa SN dapat dihapus langsung secara parsial, penuh, atau massal multi-pilih ke Kotak Sampah 14 hari dengan menjaga `reserved_qty` tanpa perlu transaksi keluar buatan.
  - **Penamaan Manual & Rename Varian Tipe + Impor Multi-Tipe**: Varian Tipe dapat dibuat dengan nama manual langsung tanpa atribut kategori serta diubah namanya di modal *Atur ID*. Template Excel (`Data_Barang` & `Panduan_Isi`) mendukung banyak baris varian tipe per produk lengkap dengan kolom `Pola_ID` dan `Daftar_Serial_Number` masing-masing tipe.
  - **Pindah Storage, Kategori Produk, & Varian Tipe**: Mendukung pemindahan item fisik (`per_id`) dan stok non-SN (`jumlah`) antar Storage Box maupun antar Tipe kompatibel, pemindahan produk antar kategori, dan pemindahan tipe antar produk.
  - **4 Kartu `Kelola & Pengaturan` & Hapus Kategori (Pindah vs Cascade)**: Menggantikan *Atur Atribut* dengan 4 kartu pengaturan tab Katalog (termasuk pengisian keanggotaan produk per kategori secara manual & operasi massal) serta fitur hapus kategori dengan opsi memindahkan produk aktif atau menghapus kategori beserta produknya.

- **Pembaruan Otomatis Senyap Production & Anti-Cache Browser/Proxy *(Baru di v1.2.8.5)***:
  - Build produksi menyertakan `build-meta.json` (`__APP_BUILD_ID__`), Workbox `skipWaiting`/`clientsClaim`/`cleanupOutdatedCaches`, serta header HTTP anti-cache ketat (`no-store, no-cache, must-revalidate`) pada HTML, manifest, dan skrip Service Worker (`GET /api/health` mengekspos `buildId`).
  - Browser klien mendeteksi build server terbaru saat buka halaman, perpindahan tab, maupun interval 5 menit, lalu memperbarui cache dan memuat ulang otomatis secara senyap saat tidak ada modal/input aktif — tanpa perlu hapus cache browser manual setelah update server.
- **Pemisahan Log Aktivitas User ke Kartu Kelola User *(Baru di v1.2.8.5)***:
  - Aktivitas login, logout, pencabutan sesi, deteksi token reuse, dan manajemen akun (`buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `hapus_akun`) dipisahkan dari *Riwayat Barang Masuk & Keluar* (`GET /api/activities` & laporan mingguan) ke tab **`Log Aktivitas User`** di dalam kartu **Kelola User** (`GET /api/auth/user-logs`, akses Admin & Developer).
- **Kompatibilitas Start Production Cross-Platform *(Baru di v1.2.8.5)***:
  - Skrip `npm start` memakai `cross-env NODE_ENV=production tsx backend/src/server.ts` agar berjalan seragam di Windows maupun Linux/Docker.
- **Satu Model Data Kanonik Terpadu (`jenis → produk → tipe → item / stok_jumlah`) & Auto-Refresh Senyap 5 Menit**:
  - Seluruh menu (Dashboard, Katalog Data Barang, Input Barang Masuk, Output Barang Keluar, Checklist Tas, Riwayat Transaksi, & Laporan Mingguan) membaca satu sumber data kanonik, otomatis sinkron pasca-mutasi, serta menyegarkan data secara senyap setiap **5 menit** di latar belakang (`InventoryContext`).
- **Katalog Terkelola, Hapus Massal + Konfirmasi `"delete"`, & Impor Excel / Google Spreadsheet**:
  - Mendukung ubah Kategori dan Atribut di subtab Kelola serta penghapusan tunggal maupun **hapus massal multi-pilih** pada **Produk, Kategori, Atribut, Storage Box, dan Item Fisik Ber-ID** dengan konfirmasi ringkas ketik **`delete`** ke Kotak Sampah 14 hari (dilengkapi proteksi stok aktif).
  - **Impor Data Katalog, Box, & Stok Awal**: Unduh Template `.xlsx` resmi, unggah file `.xlsx`/`.csv` atau tempel link **Google Spreadsheet publik**, tinjau pratinjau validasi, dan impor atomik ke katalog.
- **Layar Login Khusus Masuk (Registrasi Publik Ditutup), 3 Peran Kanonis (`developer`, `admin`, `technician`), & Izin Fitur Slider ON/OFF**:
  - Halaman login hanya melayani **Login** dan **Lupa Kata Sandi** (`POST /api/auth/register` ditutup `403`); pembuatan akun dilakukan oleh `Admin`/`Developer` dari dalam aplikasi atau CLI server `npm run setup:admin`.
  - Peran `admin` & `warehouse_admin` dilebur menjadi satu peran **`admin`** (dengan pengelolaan akun terbatas `admin` & `technician`).
  - Khusus **`developer`** dapat mengatur akses 19 fitur per akun non-developer menggunakan saklar slider ON/OFF murni (`PUT /api/auth/users/:id/features`).
- **Alur Input `SCAN_SN` Ketat, Output Keranjang Keluar, & Akuntabilitas `actor_id` vs `recorded_by_id`**:
  - Ekstraksi token regex SN ketat pada mode `SCAN_SN` dengan Uji Regex, pencarian 300ms, **Keranjang Keluar** multi-item, pemisahan pelaku (`actor_id`) vs pencatat (`recorded_by_id`), serta koreksi audit append-only (`correction_of_id`).
- **Standar Zona Waktu UTC ↔ WIB (`Asia/Jakarta`) & Lembar Pengesahan Dinamis**:
  - Penyimpanan UTC di MariaDB, tampilan WIB, laporan Senin–Minggu WIB, ekspor `.xlsx` ExcelJS tersanitasi **CWE-1236**, serta kustomisasi permanen Kop Surat & 3 penandatangan (`REPORT_APPROVAL_CONFIG`).
- **Dual WhatsApp Gateway ON/OFF (Khusus Developer), 4 Slot Penerima ON/OFF, Cetak Label A4, & REST API Tiket**:
  - Konfigurasi **Dual WhatsApp Gateway (`gateway1` & `gateway2`)** dengan slider ON/OFF dikhususkan untuk **`developer`**, sementara `admin` mengelola 4 slot penerima bersaklar ON/OFF & ambang stok (notifikasi selektif pada `beli` & stok kritis).
  - Dilengkapi retensi Kotak Sampah 14 hari (`npm run sampah`), tes login (`npm run setup:test-login`), cookie HTTP-only + PBKDF2 100k, cetak label QR A4 presisi (`190 × 89 mm`), dan `/api/tickets/consume`.
- **Siap Deployment Docker & Cloudflare Tunnel**:
  - Dilengkapi `Dockerfile` multi-stage, `docker-compose.yml`, dan panduan Cloudflare Tunnel untuk akses jarak jauh HTTPS aman.

---

## 🏗️ Teknologi Utama

| Komponen | Teknologi | Versi | Catatan / Fungsi |
| :--- | :--- | :--- | :--- |
| **Database Engine** | PostgreSQL / MariaDB | `16 Alpine` / `11.4 LTS` | PostgreSQL default Docker Compose; MariaDB tersedia lewat profil opsional (UTC) |
| **Frontend Framework** | React | `19.3.0` | Modern Component-Based SPA |
| **Backend Framework** | Express | `5.0.0` | Node.js REST API Server Engine |
| **Containerization** | Docker & Compose | `v24.0+` | Multi-Stage Production Build |
| **Build Tool & Bundler** | Vite | `8.3.0` | High-Performance ESM Frontend Bundler |
| **Bahasa Pemrograman** | TypeScript | `7.0.2` | Strict Type-Checking & High Safety |
| **Styling & UI** | Tailwind CSS | `4.3.3` | Design Token CSS & Dark Mode |

---

## 🚀 Panduan Memulai (Quick Start)

### Mode Pengembangan (Development Mode)

1. **Salin Environment Variables**:
   ```bash
   cp .env.example .env
   ```
2. **Jalankan Aplikasi Mode Dev**:
   ```bash
   npm install
   npm run dev
   ```
   Aplikasi dapat diakses di `http://localhost:3000`.

### Mode Produksi dengan Docker (Recommended)

1. **Jalankan Container Docker**:
   ```bash
   docker compose up -d --build
   ```
2. **Buat Akun Master Admin / Developer & Cek Koneksi Sistem**:
   ```bash
   docker compose exec backend npm run setup:admin
   docker compose exec backend npm run setup:check
   ```
   *(Ketik `npm run setup:help` untuk melihat seluruh command setup interaktif: `setup:db`, `setup:admin`, `setup:tunnel`, `setup:wa`, `setup:check`, dan seluruhnya juga dapat diatur via tab **Setting** di web oleh `admin`/`developer`.)*

---

## 📚 Dokumentasi Lengkap

Seluruh dokumen teknis dan operasional sistem tersedia di root proyek dan direktori [`docs/`](./docs/):

- 📖 [**Dokumentasi Teknis Lengkap (`DOCUMENTATION.md`)**](./DOCUMENTATION.md) — Panduan setup `.env`, arsitektur modul frontend/backend `v1.5.0`, anti-cache production, stok kabel `roll_meter`, panduan API, dan pemeliharaan sistem.
- 🎨 [**Panduan UI/UX, Peta Menu, & Spesifikasi Redesign (`PANDUAN_UI.md`)**](./PANDUAN_UI.md) — Blueprint arsitektur 5 menu utama (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), tombol tengah `Input` mobile *floating notch*, sub-tab, modal kabel roll, validasi form visual, hak akses peran, & checklist redesign `v1.5.0`.
- 🎫 [**Panduan Integrasi Tiket Eksternal (`docs/INTEGRASI_TIKET.md`)**](./docs/INTEGRASI_TIKET.md) — Kontrak REST API `/api/tickets/*` & `/api/integrasi/ticket/*`, keamanan API Key SHA-256, idempotensi, refund ke roll asal, serta contoh kode integrasi.
- 🧰 [**Panduan Skrip CLI & Setup Sistem (`docs/SKRIP_CLI.md`)**](./docs/SKRIP_CLI.md) — Daftar lengkap & penjelasan fungsi seluruh skrip NPM (`setup:db`, `setup:admin`, `setup:tunnel`, `setup:wa`, `setup:check`, `setup:help`, `sampah`, `test:backup`, `demo:seed`, `demo:clean`, `dev`, `build`, `lint`, `lint:colors`, `check:contrast`, `verify:dist`).
- 📐 [**Arsitektur Sistem (`docs/ARCHITECTURE.md`)**](./docs/ARCHITECTURE.md) — Diagram arsitektur `v1.5.0` Produk-Only, layanan kanonik, mekanisme auto-updater PWA, zona waktu UTC/WIB, dan akses Cloudflare Tunnel.
- 🚀 [**Panduan Deployment & API (`docs/DEPLOY.md`)**](./docs/DEPLOY.md) — Langkah deployment Docker/Native (Linux/Windows), backup, troubleshooting, dan referensi endpoint API aktif `v1.5.0`.
- 🗄️ [**Struktur & Kamus Data (`docs/DATA.md`)**](./docs/DATA.md) — Skema tabel MariaDB hingga migrasi `19_v140_remove_tipe_variant.sql`, startup bersih vs `is_demo`, dan aturan mutasi stok.
- 🔐 [**Peran & Hak Akses (`docs/PERAN_DAN_AKSES.md`)**](./docs/PERAN_DAN_AKSES.md) — Matriks RBAC 3 peran kanonis (`developer`, `admin`, `technician`), izin fitur slider ON/OFF per akun, `Log Aktivitas User`, sesi cookie 30 hari, & konfirmasi `"delete"`.
- 🎨 [**Sistem Tema & Desain (`docs/TEMA_DAN_DESAIN.md`)**](./docs/TEMA_DAN_DESAIN.md) — Token warna light & dark *Slate Charcoal*, *Layered Shadow*, *Concentric Corners*, responsivitas mobile, dan isolasi cetak A4.
- ✨ [**Komponen UI & Animasi (`docs/UI_ANIMASI.md`)**](./docs/UI_ANIMASI.md) — Rincian komponen `CardKit`, `SlidingTabs`, `TabSlideView`, `MobileBottomNav`, validasi form, dan animasi Desktop/Mobile.
- ✍️ [**Panduan UX Writing (`docs/UX_WRITING.md`)**](./docs/UX_WRITING.md) — Konvensi bahasa menu Inggris + antarmuka Indonesia baku, istilah standar, dan pola pesan error/empty state.
- ✅ [**Status Sistem (`docs/STATUS.md`)**](./docs/STATUS.md) — Status rilis terkini `v1.5.0`, audit keamanan, dan hasil pengujian otomatis.
- 📊 [**Matriks Progres (`docs/PROGRESS.md`)**](./docs/PROGRESS.md) — Pelacak status penyelesaian modul dari Tahap 0 hingga rilis `v1.5.0`.
- 📜 [**Riwayat Versi (`CHANGELOG.md`)**](./CHANGELOG.md) — Catatan rilis lengkap proyek dari `v0.1.0` hingga `v1.5.0`.
- 🛠️ [**Aturan Developer (`AGENTS.md`)**](./AGENTS.md) — Invarian keamanan mutlak dan panduan pengkodian.

---

## 📄 Lisensi

Hak Cipta © 2026 FieldOps IT Team. Dilindungi oleh Undang-Undang.
