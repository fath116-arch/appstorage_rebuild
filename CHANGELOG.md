# CHANGELOG.md - Riwayat Versi & Perubahan FieldOps IT

![Version](https://img.shields.io/badge/version-v1.5.0-emerald.svg)

Semua perubahan penting dan riwayat rilis proyek **FieldOps IT** dicatat secara kronologis dalam file ini.

## 🔒 [Belum Dirilis] — Proteksi Atomik Anti *Race Condition* Stok & Constraint PostgreSQL - 2026-12-31
### Ditambahkan & Diperbaiki
- **Proteksi Atomik `StockService`** (`backend/src/services/stockService.ts`):
  - Menambahkan penguncian baris (`FOR UPDATE` / `FOR UPDATE OF i`), validasi ulang di dalam transaksi, klausa `WHERE` bersyarat (`AND status = 'aktif'` untuk item ber-ID dan `AND (jumlah - COALESCE(reserved_qty, 0)) >= ?` untuk `stok_jumlah`), serta pemeriksaan `affectedRows === 1` (`getAffectedRows()`) pada `barangKeluarSingle`, `barangKeluarBulk`, `pindahBox`, `pindahUnit`, `deleteStokJumlah`, dan `deleteStokJumlahBulk`.
- **Constraint Anti Stok Minus** (`backend/src/db/migrations/27_stock_non_negative_constraints.sql`, `backend/src/db/migrator.ts`): Menambahkan `chk_stok_jumlah_non_negative` (`CHECK (jumlah >= 0)`) dan `chk_stok_reserved_non_negative` (`CHECK (reserved_qty >= 0)`) pada tabel `stok_jumlah` untuk melindungi PostgreSQL 16 (yang menghapus atribut `UNSIGNED`) maupun MariaDB 11.4, serta mendaftarkannya pada `MIGRATION_FILES`.
- **Paritas Memory Adapter** (`backend/src/db/memoryHandlers/stockMemory.ts`): Menegakkan evaluasi kondisi `AND status = 'aktif'`, `AND (jumlah - COALESCE(reserved_qty, 0)) >= ?`, dan penghapusan bersyarat agar `affectedRows` mencerminkan konflik konkuren secara akurat.
- **Pengujian & Dokumentasi**: Menambahkan `backend/src/tests/stockRaceCondition.test.ts` dan memperbarui `docs/DATA.md`.

## ✨ [Belum Dirilis] — Animasi Kartu Saat Scroll (`Reveal`) di Home/Dashboard - 2026-12-30
### Ditambahkan & Diubah
- **Komponen `Reveal`** (`frontend/src/components/common/Reveal.tsx`): Wrapper berbasis `motion/react` (`whileInView`, `viewport={{ once: true, amount }}`, fade + naik `16px`, `0.35s easeOut`), menghormati `prefers-reduced-motion`, memberi jeda `0.3s` bila sedang dalam transisi pindah halaman `data-page-reveal`, dan menyediakan konteks visibilitas (`useRevealState`) untuk komponen di dalamnya.
- **`CountUp` & `SegmentBar`** (`frontend/src/components/common/CountUp.tsx`, `frontend/src/components/common/CardKit.tsx`): Di dalam `Reveal`, hitungan `CountUp` dan pengisian segmen `SegmentBar` baru berjalan setelah kartunya terlihat di viewport; di luar `Reveal`, perilaku halaman lain tetap sama.
- **Home/Dashboard** (`Dashboard.tsx`, `DashboardKpiCards.tsx`, `TrendAreaChart.tsx`, `TopMovingBarChart.tsx`, `CategoryDonutChart.tsx`):
  - Membungkus kartu KPI (`amount: 0.2`), peringatan defisit kabel (`amount: 0.1`), grafik tren (`amount: 0.1`), top-moving (`amount: 0.08`), donut kategori (`amount: 0.1`), dan barang keluar terbaru (`amount: 0.1`) dengan `<Reveal>`.
  - Menghapus `data-anim-card` pada kartu yang dibungkus `Reveal` dan menghapus animasi `[data-anim-seg]` dari `useLayoutEffect` Dashboard agar tidak beranimasi dua kali; kelas grid `lg:col-span-*` dipindahkan ke `Reveal` tanpa mengubah tata letak.
- **Dokumentasi**: Memperbarui `docs/UI_ANIMASI.md` (tabel komponen bersama, A.3 Home Desktop, dan B.3 Home Mobile).
- **Proteksi Tema Terang dari Auto Dark Browser** (`frontend/index.html`, `frontend/src/context/ThemeContext.tsx`, `frontend/src/index.css`): Menambahkan `<meta name="color-scheme" content="only light">` dan menyinkronkan `color-scheme: only light` saat mode terang aktif (serta `dark` saat mode gelap aktif) agar browser seperti Chrome/Brave Android tidak membalik paksa warna tema terang.
- **Tema Terang *Warm Ivory/Stone* Halus** (`frontend/src/theme/palette.ts`, `frontend/src/components/ThemeSelector.tsx`): Menyesuaikan token `roles.light` dan `gradients.light` ke nuansa putih hangat (`#fdfbf7` kartu, `#f5f3ee` `bg-page`, `#ede8e1` `bg-canvas`, `#e4dfd6` border, `#1e1a15` teks utama) dengan kontras tinggi (teks utama `16,75:1`, sekunder `8,26:1`, muted `5,93:1`, aksen `7,10:1`) dan tanpa mengubah mode gelap *Slate Charcoal* maupun cetak A4 (`#ffffff`/`#000000`).
- **Uji Coba *Soft UI* Kartu Ringkasan Katalog** (`frontend/src/index.css`, `frontend/src/components/common/CardKit.tsx`, `frontend/src/components/catalog/CatalogSummaryCards.tsx`):
  - Menambahkan token bayangan `--soft-shade`, `--soft-shine` (turunan `color-mix()` dari `--shadow-tone-1`/`--shadow-tone-2`/`--shadow-rim` agar tetap lolos `lint:colors` tanpa menyentuh `palette.ts`), `--shadow-soft`, dan `--shadow-soft-pressed`, serta memindahkan `.glass` ke `@layer components` agar utilitas `shadow-soft` tidak tertutup tanpa `!important`.
  - Menambahkan prop opsional `soft` (default `false`) pada `BentoKpiTile` dan mengaktifkannya hanya pada 4 kartu ringkasan stok Katalog (`Semua`, `Aman`, `Menipis`, `Habis`) dengan cincin status aktif tetap dipertahankan; Dashboard menunggu persetujuan.
  - Mendokumentasikan di `docs/TEMA_DAN_DESAIN.md` dan `docs/UI_ANIMASI.md`.
- **Perbaikan Pemotongan Bayangan Kartu Tepi (`TabSlideView`)** (`frontend/src/components/common/TabSlideView.tsx`): Memperluas batas `[overflow-x:clip]` menggunakan margin negatif luar (`-mx-4 sm:-mx-5 lg:-mx-6`) dengan padding dalam setara (`px-4 sm:px-5 lg:px-6`) pada `motion.div` di dalamnya agar bayangan kartu paling kiri/kanan (termasuk *Soft UI*) tidak terpotong lurus/kotak dan tetap sejajar selama animasi `popLayout`.
- **Token Bayangan & Perluasan *Soft UI* Tahap 2** (`frontend/src/index.css`, `CardKit.tsx`, `Dashboard.tsx`, `DashboardKpiCards.tsx`, `TrendAreaChart.tsx`, `TopMovingBarChart.tsx`, `CategoryDonutChart.tsx`, `CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `CatalogManageTab.tsx`, `ProductStockDetailScreen.tsx`, `ChecklistView.tsx`, `ReportsAndActivityView.tsx`, `WeeklyReport.tsx`, `TransactionHistory.tsx`, `SettingsHub.tsx`, `TicketIntegrationHub.tsx`, `DatabaseSetupPanel.tsx`, `TunnelSetupPanel.tsx`, `SystemCheckPanel.tsx`, `WhatsAppConfigModal.tsx`, `UserRoleSwitcher.tsx`, `SecurityReportModal.tsx`):
  - Menyesuaikan token bayangan *Soft UI* (`--soft-shade`, `--soft-shine`, `--soft-edge`, `--shadow-soft`) dengan `color-mix()` (terang `16%`/`95%`/`transparent`, gelap `65%`/`6%`/`8%` + `inset 0 1px 0 var(--soft-edge)`).
  - Memperluas `shadow-soft` / `active:shadow-soft-pressed transition` ke kartu tingkat pertama (`PageHeroCard`, `BentoKpiTile` `soft`, panel grafik/ringkasan/toolbar/empty state), kartu yang dapat diklik (status & modul Settings), dan tombol aksi utama di **Home**, **Catalog**, **Bag Check**, **Reports & Activity**, dan **Settings** (hanya varian tertanam pada panel WA/Users/Security), tanpa menyentuh `.ui-inset`, baris tabel, navigasi, modal, input, Login, atau cetak A4.
  - Memperbarui `docs/TEMA_DAN_DESAIN.md` dan `docs/UI_ANIMASI.md`.
- **Efek *Soft Press* Tombol — Tahap 2 (`Button` & `IconButton`)** (`frontend/src/index.css`, `frontend/src/components/common/Button.tsx`, dan pembersihan kelas duplikat pada 19 pemakaian `Button` Tahap 2):
  - Menambahkan token `--shadow-press-solid` (`inset 3px 3px 8px color-mix(in oklch, var(--shadow-tone-2) 35%, transparent)`, bebas sorotan putih dan lolos `lint:colors`) serta memindahkan `.ui-shadow-1..4` ke `@layer components` agar utilitas `shadow-soft` / `enabled:active:shadow-press-solid` menang tanpa `!important`.
  - Menerapkan `transition duration-150` serta `enabled:active:shadow-press-solid` (varian solid) dan `enabled:active:shadow-soft-pressed` (varian soft/outline/secondary/ghost/ikon; `link` dikecualikan) langsung di `Button.tsx` agar tombol nonaktif/`loading` tidak bereaksi dan cincin fokus tetap terlihat.
  - Menghapus duplikat `active:shadow-soft-pressed transition` pada 19 tombol Tahap 2 (mempertahankan `shadow-soft` dan `active:scale-95` yang ada) agar tombol solid memakai `--shadow-press-solid` secara konsisten.
- **Efek *Soft Press* Tombol — Tahap 3 (Tombol `<button>` Mentah)** (`CatalogBrowseCategoriesTab.tsx`, `ProductSummaryTable.tsx`, `BoxContentModal.tsx`, `DataSyncStatus.tsx`, `FormControls.tsx`, `ScannerCameraControls.tsx`, `MobileInputScanSheet.tsx`, `Navbar.tsx`, `BatchLabelPrintModal.tsx`, `SnLabelPrintModal.tsx`, `docs/UI_ANIMASI.md`):
  - Menambahkan `transition duration-150` (mengganti `transition-colors` / `transition-opacity` / `transition-all`) beserta `enabled:active:shadow-press-solid` (tombol solid: Barang Keluar gelap, Cetak label) atau `enabled:active:shadow-soft-pressed` (tombol soft/outline/ikon/badge: buka kategori mobile, badge Normal/Terpakai/Rusak, badge kondisi, refresh sinkronisasi, mata kata sandi, Flash/Beep kamera, Barang Masuk/Scan, pemicu menu mobile & profil, Tutup & stepper `-`/`+` modal cetak) pada 22 tombol aksi mentah tanpa mengubah warna, ukuran, radius, tata letak, maupun teks.
  - Sengaja melewati tab dengan highlight bergeser (`SlidingTabs`, `ChecklistView`), segmen pilihan (`TicketIntegrationHub`, `BatchLabelPrintModal` `perSheet`, `CatalogProductModals`, `ExportMenuModal`, `MobileAccessModal`, `SNPatternSettingsModal`), tautan teks (`hover:underline`), daftar hasil pencarian & `role="menuitem"`, baris daftar/kandidat (`CableRollsModal`, `ScanCandidateBar`, `SNPatternPhotoScanner`), kartu interaktif (`CardKit`, `CatalogV2Manager`, `SettingsHub`), kontrol navigasi/header `AppSidebar`, dan tombol tengah Input & Scan `MobileBottomNav` (`active:scale-95` dipertahankan).
- **Manajemen Akun — Ukuran Konsisten & Label `Otorisasi Role`** (`frontend/src/components/UserRoleSwitcher.tsx`):
  - Mengunci tinggi modal **Manajemen Akun, Peran & Persetujuan** ke `92vh` (`92dvh` pada layar yang mendukung `dvh`) serta menambahkan `min-h-[34rem]` pada mode tertanam di `Settings` agar ukuran tidak naik-turun saat berpindah tab (`Otorisasi Role`, `Active Sessions`, `Approvals`, `Users`, `Create User`, `User Logs`).
  - Mengubah label tab **`Role Matrix`** menjadi **`Otorisasi Role`**.
- **Animasi Login Baru (`LoginSubmitButton`, Logo Terbang, & *Circle Reveal*)** (`frontend/src/theme/palette.ts`, `frontend/src/index.css`, `frontend/src/components/login/LoginSubmitButton.tsx`, `frontend/src/components/LoginScreen.tsx`, `frontend/src/App.tsx`, `frontend/src/components/AppSidebar.tsx`, `frontend/src/components/Navbar.tsx`, `docs/UI_ANIMASI.md`):
  - Menambahkan token gradasi sparkle metalik (`--grad-sparkle-silver` dan `--grad-sparkle-gold`) di `palette.ts` (tetap lolos `lint:colors` 0 temuan) serta utilitas CSS sparkle, spinner `800 ms`, dan `data-login-logo-hidden`.
  - Menambahkan `LoginSubmitButton` khusus mode `login` dengan state machine `idle → loading → error → idle` / `loading → success → collapse → fly → reveal → done`, lebar penuh ↔ lingkaran `48×48px` (`350 ms`), spinner `800 ms/putaran` (min. `600 ms`), centang SVG tergambar (`400 ms`, jeda `150 ms`), 12 sparkle metalik (`900 ms`, `pointer-events: none`, `aria-hidden`), seluruh layer ditumpuk `absolute inset-0 grid place-items-center`, dan `aria-label` dinamis.
  - Memisahkan state animasi dari state sesi `AuthContext` di `App.tsx`: `LoginScreen` ditahan hingga `done`, collapse bawah→atas menuju pusat logo (`450 ms`, jeda `60 ms`, kartu mulai di `250 ms`), satu logo `position: fixed` terbang (`180 ms + 650 ms`) ke logo **`AppSidebar`** (desktop) atau **`Navbar`** (mobile) bertanda `data-login-logo-target`, lalu aplikasi terbuka dengan *circle reveal* `750 ms` (`inert` + `data-page-reveal`, dilepas setelah selesai). Mendukung `prefers-reduced-motion: reduce`, pembatalan submit ganda, fallback bila target tidak ditemukan, dan pembersihan timer/animasi saat unmount/logout.
- **Transisi Pindah Menu & Sub-Tab *Overslide* `320 ms` (Isi Menu Saja)** (`frontend/src/utils/pageTransition.ts`, `AppSidebar.tsx`, `App.tsx`, `TabSlideView.tsx`, `useStaggerIn.ts`, `Reveal.tsx`, `CountUp.tsx`, `Dashboard.tsx`, `docs/UI_ANIMASI.md`):
  - Mengganti transisi pindah menu utama dari *circle reveal* (`750 ms`) menjadi **overslide** searah urutan menu (`320 ms`, `cubic-bezier(0.32, 0.72, 0, 1)`), dijalankan khusus pada area isi menu di dalam `<main>` melalui `TabSlideView` (`order={MAIN_TAB_ORDER}`) tanpa memanggil View Transitions pada `root`. Dengan demikian **sidebar desktop/mobile, header (`Navbar`), footer (`relative z-10`), dan `MobileBottomNav` tetap diam** (termasuk animasi *notch*/ikon mobile yang tetap berjalan mulus). Transisi tema Light/Dark (`ThemeContext.tsx`) tetap memakai *circle reveal* (`950 ms`).
  - Menyelaraskan `TabSlideView` menu utama & sub-tab lewat konstanta bersama `PAGE_TRANSITION_MS` / `PAGE_TRANSITION_EASE_TUPLE` (`320 ms`, panel masuk `zIndex: 2 -> auto`, panel keluar `zIndex: 1` bergeser `±22%` dan meredup halus `1 -> 0.55 -> 0`), menambahkan prop opsional `contentClassName`, dan menjaga batas pelebaran bayangan kartu tepi tetap utuh.
  - Menyelaraskan jeda `data-page-reveal` lewat `PAGE_REVEAL_DELAY_S` (`0.14s`; `CountUp` `0.22s`) dengan pembersihan timer aman saat menu diklik cepat.

## 🛠️ [Belum Dirilis] — Stabilitas Pool PostgreSQL, Shutdown Bertahap, & Perbaikan Cooldown WA/OTP - 2026-12-29
### Diperbaiki
- **Stabilitas Koneksi & Pool PostgreSQL** (`backend/src/db/database.ts`):
  - Menambahkan handler `testPgPool.on('error', ...)` sebelum `connect()` agar pemutusan koneksi idle (seperti `57P01`) tidak memicu *unhandled error event* yang menjatuhkan proses Node.js.
  - Menambahkan `idleTimeoutMillis: 30000`, `keepAlive: true`, dan `options: '-c TimeZone=UTC'` pada `PgPool`, serta menghapus query paralel `void client.query("SET TIME ZONE 'UTC'")` di event `on('connect')` (beserta query duplikat di `initDatabase()` dan `runTransaction()`) untuk menghilangkan `DeprecationWarning` `pg@9.0` dan potensi *race condition* timezone.
  - Menambahkan `closeDatabase()` dan menghapus dua nama tabel usang (`transaksi_audit_trail`, `wa_alert_logs`) dari `PG_SERIAL_TABLES` agar `syncPostgresSequences()` tidak memicu error `relation ... does not exist` di log PostgreSQL setiap startup.
  - Melengkapi `DATE_COLUMNS` dengan kolom waktu OTP (`kedaluwarsa_pada`, `digunakan_pada`, `dibatalkan_pada`).
- **Graceful Shutdown Server** (`backend/src/server.ts`): Menambahkan penanganan `SIGTERM`/`SIGINT` untuk menutup HTTP server dan koneksi pool database secara bertahap (batas fallback 10 detik) serta mencatat jumlah tugas antrean WA yang masih tertunda. Tetap mempertahankan label database dinamis `getDbRuntimeStatus()` pada `/api/health`.
- **Cooldown Uji WA & Proteksi Status Gateway OTP** (`backend/src/services/whatsappAlertService.ts`):
  - `sendTestMessage()` kini hanya memperbarui `last_sent_at` (cooldown) ketika pengiriman berhasil sehingga kegagalan uji tidak mengunci pengiriman selama 15 menit.
  - Respons HTTP `404` dari Zidnz (nomor tujuan tidak terdaftar di WhatsApp) tidak lagi memicu `lastGatewayFailure` yang memblokir permintaan OTP selama 5 menit.
- **Konfigurasi Environment Docker** (`docker-compose.yml`): Menambahkan kembali `TZ` dan `ALLOW_FRAME_ANCESTORS` pada `backend.environment` sambil mempertahankan seluruh konfigurasi dual-profile PostgreSQL/MariaDB, `cloudflared`, dan `dozzle`.

## 📱 [Belum Dirilis] — Perbaikan UI Mobile Settings, Home, & Bar Navigasi Bawah - 2026-12-30
### Diubah & Diperbaiki
- **`SettingsHub.tsx` & `CardKit.tsx`**:
  - Kartu status Developer dan kartu modul Settings memakai **1 kolom penuh di mobile** (`< 768px`) tanpa teks terpotong; judul kartu status memakai teks utama `16px` semibold, ringkasan status memakai font biasa (bukan monospace) hingga 2 baris, dan label **`Belum`** diganti **`Perlu diatur`**.
  - Label halaman **`Setting`** diseragamkan menjadi **`Settings`**, skala teks mobile disesuaikan (judul halaman `22px` bold, judul kartu `16px` semibold, deskripsi `14px` regular, badge/info `12px`).
  - Deskripsi Settings Admin diperbarui tanpa menyebut pola SN (*"Kelola akun, peringatan WhatsApp, dan riwayat koneksi sistem tiket."*).
  - Bug badge **`Dev`** pada kartu **`Integration Logs`** akun Admin diperbaiki (`developerOnly: false` untuk mode baca-saja `GET /api/tickets/logs`, sesuai RBAC backend `['developer', 'admin']`).
  - Label `metaLabel` dihapus dari kartu modul Admin, deskripsi kartu **`WhatsApp Alerts`**, **`Integration Logs`**, dan **`User Accounts`** diringkas, serta duplikasi footer `Buka modul + Buka >` diringkas menjadi **`Buka >`**.
- **`DataSyncStatus.tsx` & `AppSidebar.tsx`**: Seluruh info refresh diseragamkan menjadi format ringkas **`Diperbarui HH.mm WIB`**.
- **`MobileBottomNav.tsx`, `index.css`, & `App.tsx`**: Menambahkan inset horizontal `12px`, sudut `rounded-2xl`, lingkaran aktif `44px`, dan radius notch `26px` agar lingkaran tab `Home` tidak memotong sudut kiri bar pada `360px`/`393px`, serta menambah `padding-bottom` `<main>` agar konten tidak tertutup bar bawah.
- **Dokumentasi**: Menyinkronkan acuan database aktif (PostgreSQL 16 Alpine default / MariaDB 11.4 opsional) di `README.md`, `docs/DATA.md`, `docs/PERAN_DAN_AKSES.md`, `docs/STATUS.md`, `docs/PROGRESS.md`, serta menghapus `SN Patterns` dari daftar modul Settings di `docs/UI_ANIMASI.md`.

## 🐳 [Belum Dirilis] — Konfigurasi Docker Compose Dual-Profile (PostgreSQL Default) - 2026-12-28
### Diubah & Ditambah
- **`docker-compose.yml` dual-profile**: Layanan **PostgreSQL 16 Alpine** (`profiles: ["postgres"]`, default `COMPOSE_PROFILES=postgres`, UTC) dan **MariaDB 11.4 LTS** (`profiles: ["mariadb"]`, opsional) dengan `depends_on` kondisional (`required: false`), `cloudflared` aktif otomatis setelah `backend` sehat, `TRUST_PROXY=1`, serta penerusan seluruh variabel lingkungan (`DB_CLIENT`, `DEMO_MODE`, `LOG_DEBUG`, `CLOUDFLARE_PUBLIC_URL`, dan konfigurasi WhatsApp dual-gateway). Port database tetap diikat ke `127.0.0.1` dan `DB_ROOT_PASSWORD` tidak lagi memblokir startup PostgreSQL.
- **`Dockerfile` & `.env.example`**: Tahap build frontend menjalankan `npm run build` (`verify:dist`), direktori `/app/backups` disiapkan otomatis, ditambahkan `HEALTHCHECK` ke `http://127.0.0.1:3000/api/health`, dan placeholder `COMPOSE_PROFILES=` ditambahkan di `.env.example`.
- **Label database dinamis**: `GET /api/health` (`backend/src/server.ts`) dan `setupAdmin.ts` kini menampilkan driver aktif (`PostgreSQL` / `MariaDB`) secara akurat.
- **Dokumentasi**: `docs/DEPLOY.md` diperbarui untuk alur Docker PostgreSQL kosong + `setup:admin`, perpindahan ke profil MariaDB, penanganan `cloudflared`, dan opsi pembatasan port host `127.0.0.1:3000:3000`.

## ✨ [Belum Dirilis] — Integrasi Zidnz WhatsApp Gateway - 2026-12-28
### Ditambahkan & Diubah
- **Dukungan Provider `zidnz`** (`backend/src/integrations/whatsapp/provider.ts`, `fonnte.ts`, `backend/src/services/whatsappAlertService.ts`):
  - Header autentikasi `x-api-key`, normalisasi Base URL, format nomor otomatis `628xxxxxxxxxx` (`0` → `62`), serta timeout minimal **60 detik**.
  - Pemisahan otomatis pengiriman teks & media per tujuan: nomor HP ke `/send_message` / `/send_image_url` (`phone_no`) dan grup `@g.us` ke `/send_message_group` / `/send_image_group` (`group_id`).
  - Pemetaan status respons & galat Zidnz (`200` + `message_id`, `400`, `401`, `404`, `429`, `503`, `500`), tanpa pengulangan/failover otomatis saat timeout atau HTTP `404` (nomor tidak terdaftar).
  - Menambahkan pembacaan `WHATSAPP_GATEWAY_TYPE` dan `WHATSAPP_GATEWAY2_TYPE` dari environment server (`.env.example`), serta melewati jeda ketik ganda karena typing simulation dijalankan di sisi gateway.
- **Endpoint & UI Pengelolaan Grup / Media**:
  - `GET /api/whatsapp/groups?gatewayId=gateway1|gateway2` (khusus Developer) untuk mengambil daftar grup dari gateway Zidnz tanpa membocorkan kredensial ke klien.
  - `POST /api/whatsapp/send-media` (terlindungi fitur `wa_alert_recipients`) untuk mengirim gambar melalui URL publik yang tervalidasi dan dicatat di `wa_delivery_logs`.
  - Opsi **Zidnz WhatsApp Gateway**, petunjuk endpoint & format nomor `62`, serta tombol **Ambil Daftar Grup** dengan salin `group_id` di `WaConfigTab.tsx`.

## ♻️ [Belum Dirilis] — Refaktor Tahap 5.5: Pemecahan `ticketIntegration.ts` & `CatalogV2Manager.tsx` - 2026-12-28
### Diubah
- **Pemecahan `backend/src/routes/ticketIntegration.ts` (2.939 → 974 baris)** ke `backend/src/routes/ticketIntegration/`:
  - `shared.ts` (496 baris): tipe error/log, mutex per tiket, sliding rate limiter, autentikasi API Key, dan helper transaksi bersama.
  - `consumeService.ts` (762 baris): `executeTicketConsumption()` dan helper idempotensi/replay konsumsi tiket.
  - `refundService.ts` (781 baris): `executeTicketRefund()` dan pengembalian stok/roll atomik.
  - Memperluas pemeriksaan statis `FOR UPDATE OF` di `ticketConsumeForUpdateOf.test.ts` ke seluruh modul pecahan.
- **Pemecahan `frontend/src/components/catalog/CatalogV2Manager.tsx` (2.932 → 1.830 baris)**:
  - `CatalogProductModals.tsx` (1.147 baris): `AddProductModal` dan `EditProductModal`.
  - `CatalogCategoryModals.tsx` (470 baris): `AddCategoryModal`, `EditCategoryModal`, `MoveProductModal`, dan `CategoryDeleteChoiceModal`.
  - Tidak ada perubahan perilaku UI, props publik, maupun kontrak API.

## ♻️ [Belum Dirilis] — Refaktor Tahap 5.4: Penyatuan Respons HTTP 401 di `authMiddleware.ts` - 2026-12-28
### Diubah
- **Helper `sendUnauthorized()`** (`backend/src/middleware/authMiddleware.ts`): Menyatukan tiga blok respons HTTP `401` yang berulang pada `requireAuth`, `requireRole`, dan `requireFeature` ke satu fungsi internal dengan kontrak status, `code`, `message`, dan metadata log `res.locals` yang identik.

## ♻️ [Belum Dirilis] — Refaktor Tahap 5.3: Penggabungan `excelExporter.ts` ke `multiFormatExporter.ts` - 2026-12-28
### Diubah & Dihapus
- **Penggabungan Modul Ekspor Excel** (`frontend/src/utils/multiFormatExporter.ts`, `frontend/src/utils/excelExporter.ts`): Memindahkan `generateInventoryExcelBuffer()`, `exportProductsToExcel()`, `exportWeeklyReportToExcel()`, alias `exportTransactionsToExcel`, serta re-export `sanitizeFormulaInput()` (CWE-1236) ke `multiFormatExporter.ts`, menghapus `excelExporter.ts`, dan meniadakan tipe `any` pada helper buffer Excel.
- **Pembaruan Impor** (`WeeklyReport.tsx`, `TransactionHistory.tsx`, `v125Paket3Tools.test.ts`, `DOCUMENTATION.md`, `docs/PROGRESS.md`): Diarahkan ke `multiFormatExporter.ts`.

## ♻️ [Belum Dirilis] — Refaktor Tahap 5.2: Konsolidasi QR Code ke `qrcode-generator` - 2026-12-28
### Diubah & Dihapus
- **Migrasi `MobileAccessModal` ke `qrcode-generator`** (`frontend/src/components/MobileAccessModal.tsx`): Mengganti `qrcode` (`toDataURL`) dengan vektor SVG menggunakan helper `buildQrVector()` dari `frontend/src/utils/snLabelRenderer.ts` (dengan quiet zone 1 modul agar mudah dipindai kamera ponsel).
- **Penghapusan Dependensi Duplikat** (`package.json`, `frontend/package.json`): Menghapus `qrcode` dan `@types/qrcode`, serta memastikan `qrcode-generator` (`^2.0.4`) tercatat eksplisit di `frontend/package.json`.

## ♻️ [Belum Dirilis] — Refaktor Tahap 5.1: Penghapusan Tabel Sesi Lama (`sessions`) - 2026-12-28
### Diubah & Dihapus
- **Penghapusan Sistem Sesi Lama (`sessions`)** (`authService.ts`, `routes/auth.ts`, `passwordResetService.ts`, `systemSetupService.ts`, `memoryStore.ts`, `authMemory.ts`):
  - `AuthService.login()` tidak lagi menulis ke tabel `sessions` atau mengembalikan `sessionToken`; metode lama `AuthService.validateSession()` dan `AuthService.logout()` dihapus.
  - Seluruh pembuatan, validasi, pencabutan sesi, reset kata sandi, dan diagnostik login (`runLoginDiagnostic`) kini sepenuhnya memakai tabel kanonis `sesi` (`SessionService`).
  - Menambahkan migrasi baru idempoten `backend/src/db/migrations/26_drop_legacy_sessions_table.sql` (`DROP TABLE IF EXISTS sessions;`) yang terdaftar pada `MIGRATION_FILES` di `migrator.ts`.
  - Kontrak HTTP API `/api/auth/*` tidak berubah.

## 🧹 [Belum Dirilis] — Perapian Aman Repositori (Tahap 4) - 2026-12-28
### Diubah & Dirapikan
- **Penghapusan Logo Duplikat di Root (`public/logo.png`, `public/logo.webp`)**: File duplikat yang identik byte-per-byte dengan `frontend/public/` dihapus; direktori lampiran AI Studio (`public/assets/aistudio/`) dipertahankan utuh.
- **Konfigurasi Lockfile Docker (`Dockerfile`)**: Menghapus `bun.lock*` dari perintah `COPY` di `Dockerfile` agar build Docker memakai `package-lock.json` (`bun.lock` tetap disimpan untuk lingkungan AI Studio).
- **Penghapusan Dependensi Tidak Terpakai (`package.json`)**: Menghapus `autoprefixer` (Tailwind v4 memakai `@tailwindcss/vite`) dan `@types/qrcode-generator` (`qrcode-generator@2.0.4` sudah menyertakan `dist/qrcode.d.ts`). `react-is` tetap dipertahankan untuk `recharts`.
- **Pengarsipan Laporan Audit (`docs/arsip/`)**: Memindahkan `audit_warna.md`, `laporan_audit_log_integrasi.md`, dan `AUDIT_REPORT.md` ke `docs/arsip/`, serta memperbarui `.dockerignore` dan `docs/STATUS.md`.
- **Penggabungan Changelog Tunggal (`CHANGELOG.md`)**: Menghapus duplikat `docs/CHANGELOG.md` (seluruh riwayat lebih lengkap ada di `CHANGELOG.md` root) serta memperbarui `AGENTS.md` dan `README.md`.
- **Mount `migrations` di `docker-compose.yml`**: Dibiarkan sementara sesuai permintaan sampai dapat diuji langsung pada volume MariaDB kosong di Docker lokal.

## 🔒 [Belum Dirilis] — Perbaikan Keamanan Tahap 3 (Sedang + Pengerasan) - 2026-12-28
### Dihapus
- **Rute Duplikat `GET /api/auth/activity-logs` & `GET /api/auth/activity-logs/:id/details`** (`routes/auth.ts`): Dihapus karena tidak dipakai antarmuka maupun sistem eksternal serta sebelumnya dapat dibaca akun Teknisi.

### Diperbaiki & Diperkeras
- **Hierarki Peran pada Seluruh Aksi Manajemen Akun** (`permissions.ts`, `routes/auth.ts`): Menambahkan `canManageRole()` (`technician < admin < developer`) pada seluruh endpoint `/api/auth/users` dan `/api/auth/users/:id/*` agar akun non-Admin yang diberi override `users_manage` tidak dapat membuat, menyetujui, menaikkan peran, menonaktifkan, mereset sandi, mengubah nomor WA, mengelola sesi, maupun menghapus akun Admin atau Developer.
- **Proteksi Log Pengiriman WhatsApp** (`routes/whatsapp.ts`): `GET /api/whatsapp/logs` kini dilindungi `requireFeature('wa_alert_recipients')`.
- **Pengerasan Validasi URL Webhook / Anti-SSRF & Redirect** (`typingQueue.ts`, `fonnte.ts`): Memperbaiki false-positive pemblokiran domain sah berawalan `fc`/`fd`, memvalidasi IPv4/IPv6 (termasuk ULA `fc00::/7`, link-local `fe80::/10`, & IPv4-mapped `::ffff:*`) lewat `net.isIP`, menambahkan verifikasi DNS (`validateExternalWebhookUrlResolved`), serta mengatur `redirect: 'manual'` dan menolak respons `3xx` pada `FonnteProvider`.
- **Header Keamanan CSP & HSTS Kondisional** (`middleware/securityHeaders.ts`, `server.ts`): Menambahkan header `Content-Security-Policy` dan mengirim `Strict-Transport-Security` hanya saat koneksi HTTPS (`req.secure`).
- **Respons HTTP 500 Generik** (`utils/errorUtils.ts`, `routes/*.ts`): Menambahkan `sendInternalError()` agar detail error/DB hanya tercatat di log server sementara respons HTTP 500 mengembalikan pesan umum.

## 🔒 [Belum Dirilis] — Perbaikan Keamanan Tahap 2 (Tinggi) - 2026-12-28
### Diperbaiki
- **Rate Limiter Anti-Spoofing & Batas Gagal Login per Username (`rateLimitMiddleware.ts`, `server.ts`, `routes/auth.ts`, `.env.example`)**:
  - `createRateLimiter` kini memakai `req.ip` (mengikuti `trust proxy`), tidak lagi membaca header `X-Forwarded-For` mentah yang dapat dipalsukan klien.
  - `trust proxy` dibatasi secara default ke `'loopback'` (proxy lokal seperti `cloudflared`) dan dapat diatur lewat env `TRUST_PROXY`.
  - Menambahkan penguncian gagal login per `username` (5 percobaan gagal per 15 menit → HTTP `429` dengan `Retry-After`, otomatis di-reset saat login berhasil).
- **Re-Autentikasi Tier 3 Berbasis Waktu Server (`confirmationService.ts`, `routes/auth.ts`, `authMemory.ts`, `frontend/src/services/api.ts`)**:
  - Menghapus `lastLoginTime` dari input klien pada `POST /api/auth/confirm-token` dan `ConfirmationService.requestConfirmationToken`.
  - Waktu login kini diambil dari `sesi.dibuat_pada` di server berdasarkan `req.sessionId` (fail-closed: sesi hilang/dicabut atau lebih tua dari `REAUTH_MENIT` wajib memasukkan kata sandi ulang).
- **Audit Dependensi Aman (`bun audit fix` tanpa `--force`)**:
  - `vite` dan `mysql2` tidak lagi terdeteksi rentan; 5 kerentanan transitif terkunci versi mayor (`unzipper`, `uuid`, `glob`, `minimatch` di bawah `exceljs` / `vite-plugin-pwa`) dilaporkan untuk evaluasi pembaruan library pada tahap pemeliharaan terpisah.

## 🔒 [Belum Dirilis] — Perbaikan Keamanan Tahap 1 (Kritis) - 2026-12-28
### Diperbaiki
- **Verifikasi Kata Sandi Ketat PBKDF2 SHA-256 (`backend/src/services/authService.ts`)**:
  - Menghapus seluruh perbandingan *plain-text* dan fallback string langsung pada `AuthService.verifyPassword` (hash tersimpan tidak lagi bisa dipakai langsung sebagai kata sandi).
  - Kini hanya menerima digest hex 32-byte (64 karakter) yang cocok melalui **PBKDF2 SHA-256 100.000 iterasi + salt** dengan perbandingan konstan `crypto.timingSafeEqual`. Akun tanpa `salt` atau `password_hash` valid ditolak; reset kata sandi akun lama dilakukan lewat `npm run setup:admin`.
- **Pengeluaran Akun Seed dari Repositori (`memorySeed.ts`, `.gitignore`)**:
  - Menghapus `backend/src/db/seeds/auth_seed.json` dari repositori dan memindahkan penyimpanan sementara akun dev lokal ke luar kode sumber (`.local/dev-users.json`, izin `0600`) yang masuk `.gitignore`.
  - `persistUsersToSeed()` dinonaktifkan pada proses pengujian otomatis maupun `NODE_ENV=production`.
- **Fail-Fast Koneksi Database Produksi (`backend/src/db/database.ts`)**:
  - Pada `NODE_ENV=production`, kegagalan koneksi MariaDB maupun PostgreSQL kini menutup pool dan melempar error sehingga server berhenti dengan kode keluar bukan `0` (tidak lagi diam-diam jatuh ke mode memori lokal).
  - Pada mode non-produksi tanpa variabel database eksplisit di environment, server langsung memakai adapter memori lokal tanpa error `ECONNREFUSED` palsu.

## 🏷️ [Belum Dirilis] — Fitur Cetak Label SN Katalog (`Print SN Labels`) - 2026-12-27
### Ditambah
- **Menu `Print SN Labels` di Sidebar bagian `Alat Operasional`** (`AppSidebar.tsx`, `SnLabelPrintModal.tsx`, `snLabelRenderer.ts`):
  - Mendukung 3 mode kode label: **QR Code** (SVG vektor `qrcode-generator`), **Barcode 1D Code 128** (SVG vektor `@zxing/library` dengan fallback teks aman untuk karakter non-ASCII), dan **Teks SN saja**.
  - Mendukung 2 format kertas: **Kertas A4 Grid Stiker** (`3×8`, `3×10`, `2×6`, slot awal, dan saklar garis potong) serta **Thermal Kecil** (`50×30`, `40×30`, `58×40`, `33×15 mm`, dan ukuran kustom `20–120 × 12–120 mm`).
  - Setiap label menampilkan **SN** dan **Nama Produk** saja dengan isolasi portal `@media print` & aturan `@page` dinamis terpisah dari `Batch QR Labels`, tanpa `dangerouslySetInnerHTML`.
  - Dilengkapi filter kategori, produk, kondisi, pencarian SN/nama produk, serta pengaturan jumlah salinan `1–20` per SN.
- **Endpoint Baca `GET /api/stock/sn-labels`** (`stock.ts`, `stockService.ts`, `stockMemory.ts`):
  - Mengambil seluruh item stok aktif ber-SN lintas katalog dalam satu request terproteksi `requireAuth`, terisolasi mode demo, dengan paritas MariaDB, PostgreSQL, dan memori lokal.

### Diperbaiki
- **Tampilan Modal `Print SN Labels` & Segmented Control** (`SnLabelPrintModal.tsx`):
  - Menyelaraskan shell modal dengan **`Batch QR Labels`** (`max-w-6xl`, header gelap `ui-modal-header` dengan chip ukuran aktif dinamis, tombol utama `Cetak Sekarang (Ctrl+P)`, panel kontrol kiri `lg:col-span-4`, area pratinjau kanan `lg:col-span-8`, kotak ringkasan cetak, dan footer skala cetak).
  - Memperbaiki *segmented control* **Format Kode Label**, **Jenis Kertas**, dan tab mobile agar ikon & label sejajar satu baris dan memakai kontras teks terang di atas highlight aktif (`bg-accent-solid-hover` + `text-on-solid`).
  - Menyusun ulang dropdown filter (**Kategori**, **Produk**, **Kondisi**) selebar penuh di sidebar kontrol agar teks opsi tidak lagi terpotong.
  - Menambahkan pintasan keyboard `Escape` (tutup) dan `Ctrl/Cmd+P` (cetak label saat siap).

## 🐞 [Belum Dirilis] — Pendaftaran Migrasi Otomatis `24` & `25` (`password_reset_otps`) - 2026-12-27
### Diperbaiki
- **Error `relation "password_reset_otps" does not exist` pada Reset Kata Sandi OTP** (`backend/src/db/migrator.ts`):
  - Mendaftarkan `24_v151_simplify_sn_modes.sql` dan `25_password_reset_otp.sql` ke `MIGRATION_FILES` (dan mengekspor `MIGRATION_FILES`) agar otomatis dieksekusi sekali secara idempoten saat server start atau restart pada MariaDB maupun PostgreSQL.
  - Sebelumnya kedua berkas sudah berada di folder migrasi, tetapi terlewat dari daftar runner sehingga tabel `password_reset_otps` beserta 3 indeksnya belum terbentuk otomatis di server.

## 📲 [Belum Dirilis] — Penerjemah Format Nomor WA Per Gateway, Audit Lengkap Log OTP, & Polling Status - 2026-12-26
### Ditambah
- **Penerjemah Format Nomor Tujuan Per Gateway (`08` / `62` / `+62`)** (`phoneUtils.ts`, `fonnte.ts`, `whatsappAlertService.ts`, `WaConfigTab.tsx`):
  - Setiap gateway WhatsApp (Gateway 1 Utama dan Gateway 2 Cadangan) kini memiliki dropdown **Format Nomor Tujuan** terpisah (`08xxxxxxxx`, `62xxxxxxxx`, `+62xxxxxxxx`; default `08`).
  - Seluruh pesan keluar (OTP, notifikasi perubahan sandi, pengajuan pembelian, alert stok/kabel, dan uji koneksi) otomatis dikonversi dua arah (`+62` ↔ `62` ↔ `08`, termasuk `0062` dan daftar multi-penerima dipisahkan koma) sambil membiarkan ID grup/JID (`@g.us`, `@s.whatsapp.net`, `@newsletter`, `@lid`) tetap utuh.
  - Detail teknis log pengiriman mencatat `target:<nomor_terkonversi> (<format>)` untuk memudahkan diagnosa.
- **Polling Status Pengiriman OTP Netral (`GET /api/auth/reset-password/status/:trackingId`) & Banner Info Biru (`LoginScreen.tsx`)**:
  - `POST /api/auth/reset-password/request` kini mengembalikan `trackingId` berumur singkat (5 menit) yang dipantau klien tiap 3 detik (maks ~66 detik) tanpa membocorkan username, nomor tujuan, maupun alasan internal (**anti-enumerasi**).
  - Form **Lupa Kata Sandi** menampilkan banner **info biru** saat permintaan diantrekan, lalu otomatis berubah menjadi **hijau** bila benar terkirim atau **merah** (dengan jeda kirim ulang di-reset ke 0) bila gateway gagal mengirim.

### Diperbaiki
- **Delivery Logs WA Alerts Lengkap & Audit Seluruh Percobaan OTP**:
  - `WhatsappAlertService.getLogs()` kini menggabungkan data database dan buffer memori lokal (`localLogs`) terdeduplikasi per `id` (memprioritaskan status akhir dibanding `COOLDOWN_QUEUED` lama), dan kegagalan tulis DB di `recordExternalDeliveryLog` / `updateDeliveryLog` dicatat lewat `console.warn` (tidak lagi senyap).
  - `PasswordResetService.requestOtp()` kini mencatat **setiap** percobaan OTP ke `wa_delivery_logs`, termasuk yang ditahan beserta alasannya (`DITAHAN: ...` — username kosong/tidak terdaftar, akun nonaktif, nomor WA kosong/tidak valid, batas cooldown/per jam/per 24 jam, gangguan gateway, maupun galat antrean).

## 📲 [Belum Dirilis] — Antrean Simulasi Ketikan WhatsApp 60–84 KPM, Perbaikan OTP Gagal, & Webhook Kustom - 2026-12-26
### Ditambah
- **Antrean Pengiriman Latar Belakang & Simulasi Ketikan Manusia (60–84 KPM)** (`backend/src/integrations/whatsapp/typingQueue.ts`):
  - Seluruh pesan WhatsApp keluar (OTP lupa sandi, notifikasi keamanan perubahan sandi, pengajuan pembelian, alert stok konsolidasi, dan alert stok kabel) kini diantrekan berurutan (FIFO) di latar belakang dengan kecepatan ketik manusia acak **60–84 kata per menit** serta jeda alami antar pesan 2–4 detik.
  - Untuk **Fonnte**, server meneruskan parameter native `typing: true` dan `duration` sesuai estimasi detik ketik; untuk **Wablas** dan **Webhook kustom**, antrean menunggu durasi ketik sebelum mengirim HTTP request dan tetap menyertakan metadata `typing`, `typingDurationSeconds`, serta `typingWpm` di JSON payload.
  - Durasi dibatasi aman (minimal 2 detik; maks 45 detik untuk OTP agar tetap jauh di bawah masa berlaku 5 menit, maks 60 detik untuk ringkasan stok panjang).
- **Dukungan Webhook Kustom Lengkap (`fonnte.ts`, `WaConfigTab.tsx`)**:
  - Menambahkan pilihan **Format Header Auth** (`Authorization: Bearer`, `Authorization: Token`, header kustom / `X-API-Key`, atau `Tanpa Header Auth`), nama header kustom, serta panduan struktur payload JSON keluar (`to`, `target`, `phone`, `message`, `text`, `source`, `typing`, `typingDurationSeconds`, `typingWpm`).
  - Endpoint URL Webhook kustom divalidasi (`http:`/`https:`, memblokir alamat loopback, privat, dan metadata lokal).

### Diperbaiki
- **Penanganan Gagal Kirim OTP & Sukses Palsu Gateway WhatsApp**:
  - `FonnteProvider` kini memeriksa isi JSON respons (tidak lagi hanya `response.ok`), sehingga HTTP 200 dengan `status: false` (Fonnte/Wablas) atau `status/success/ok: false` (Webhook) dikenali akurat sebagai `FAILED`.
  - Menambahkan pemeriksaan kesiapan & kesehatan gateway (`checkGatewayReadiness`) **sebelum** memeriksa username pada `POST /api/auth/reset-password/request`. Bila gateway mati, belum terkonfigurasi, atau baru mengalami gangguan, API mengembalikan `503` dengan pesan gangguan netral (anti-enumerasi) dan `LoginScreen.tsx` menampilkan pesan error tanpa memulai hitung mundur 60 detik.
  - Seluruh pengiriman OTP, notifikasi keamanan, uji koneksi, dan uji per gateway kini tersimpan di tabel `wa_delivery_logs` dengan transisi status **DIANTREKAN (`COOLDOWN_QUEUED`) → BERHASIL / GAGAL / SIMULASI** beserta respons teknis gateway; kode OTP 6 digit otomatis disamarkan (`******`).
  - `sendTestMessage` dan `sendTestGateway` kini mengembalikan status keberhasilan yang sebenarnya (tidak lagi selalu `success: true`) dan **Delivery Logs** langsung disegarkan baik saat uji berhasil maupun gagal.

## 🔐 [Belum Dirilis] — Lupa Kata Sandi OTP WhatsApp, Ikon Mata Sandi, & Perbaikan Login Iframe/Safari - 2026-12-26
### Ditambah
- **Reset Kata Sandi Berbasis OTP WhatsApp 6 Digit (`25_password_reset_otp.sql`, `PasswordResetService`)**:
  - Form **Lupa Kata Sandi** satu halaman di `LoginScreen.tsx` kini menggunakan **Username**, **Kode Verifikasi WhatsApp (6 Digit)** dengan tombol **Kirim Kode** (hitung mundur 60 detik), **Kata Sandi Baru**, dan **Konfirmasi Kata Sandi Baru**.
  - Menambahkan endpoint `POST /api/auth/reset-password/request` dan memperbarui `POST /api/auth/reset-password` agar memverifikasi kode acak 6 digit yang disimpan ter-hash (`PBKDF2 100.000 iterasi SHA-256 + 16-byte random salt`) dengan perbandingan waktu konstan (`timingSafeEqual`).
  - Seluruh batas diterapkan **per akun di database** (lintas MariaDB, PostgreSQL, dan memori lokal): masa berlaku **5 menit**, sekali pakai, kode baru otomatis membatalkan kode aktif lama, maksimal **5 salah percobaan** langsung hangus, jeda kirim ulang **60 detik**, batas **3 kode / 1 jam**, **7 kode / 24 jam**, dan **3 perubahan kata sandi / 24 jam**.
  - Respons permintaan maupun kegagalan verifikasi diseragamkan (**anti-enumerasi**), termasuk saat akun tidak ditemukan, tanpa nomor WA, terkena batas kuota, atau gateway WhatsApp gangguan.
  - Pengiriman kode OTP dan notifikasi keamanan perubahan sandi selalu melalui **Gateway WA 1 (Utama)** dengan **failover otomatis ke Gateway WA 2 (Cadangan)** (`WhatsappAlertService.sendDirectFailoverMessage`) hanya ke nomor yang tersimpan di akun.
- **Kewajiban Nomor WhatsApp Akun Baru & Ubah Nomor WA Akun Lama**:
  - `CreateUserTab.tsx` dan `POST /api/auth/users` kini mewajibkan **Nomor WhatsApp** tervalidasi/ternormalisasi (`62...`, via `phoneUtils.ts`).
  - Menambahkan endpoint `PATCH /api/auth/users/:id/phone` (akses `users_manage`, Admin tetap tidak dapat mengubah akun Developer), aksi log `ubah_nomor_wa`, tampilan nomor WA / penanda *"Belum ada no. WA"*, serta dialog **Ubah Nomor WhatsApp** pada `UserManagementTab.tsx`.
- **Komponen Bersama `PasswordInput` (Ikon Mata Seragam)**:
  - Menambahkan `PasswordInput` di `frontend/src/components/common/FormControls.tsx` (`Eye`/`EyeOff`, `aria-label`, `aria-pressed`, token semantik tanpa pill border) dan menerapkannya pada seluruh 8 input kata sandi / token rahasia di aplikasi (`LoginScreen`, `CreateUserTab`, `ConfirmDeleteModal`, `UserRoleSwitcher`, `CatalogV2Manager`, `WaConfigTab`, dan `SystemCheckPanel`).

### Diperbaiki
- **Login Preview Iframe & Tab Langsung Safari macOS**:
  - `httpClient.ts` otomatis mendeteksi embedding lintas-frame (`window.self !== window.top`) dan menyertakan header `X-FieldOps-Embed: 1` pada request API; `backend/src/routes/auth.ts` menerbitkan `HttpOnly; Secure; SameSite=None; Partitioned` saat di dalam iframe HTTPS dan `HttpOnly; Secure; SameSite=Lax` saat tab langsung (Safari macOS), serta membersihkan kedua varian atribut saat logout.
  - Memperbaiki celah pencabutan sesi saat reset kata sandi mandiri: kini seluruh sesi aktif (`SessionService.revokeAllUserSessions` pada tabel `sesi` + `DELETE` pada `sessions`) dicabut seketika, tercatat di Activity Log, dan notifikasi WA dikirim ke pemilik akun.
- **Penyederhanaan Mode SN (`24_v151_simplify_sn_modes.sql`), Integrasi Tiket Auto Generate SN, & Konkurensi `id_aktivitas` PostgreSQL**:
  - Mode stok disederhanakan menjadi `Scan SN` (`scan_sn`) dan `Auto Generate SN` (`otomatis`, dengan kabel `roll_meter` tetap utuh).
  - Pada integrasi tiket (`GET /api/tickets/stock`, `POST /api/tickets/consume`, `POST /api/tickets/refund`), produk `Auto Generate SN` dikirim dengan `tracking: 'quantity'` agar dapat langsung dipilih dan dipotong tanpa `SKU_NOT_FOUND`, disertai pencocokan `TRIM(UPPER(...))` dan ID numerik produk.
  - Memperbaiki `duplicate key` pada `transaksi_id_aktivitas_key` di PostgreSQL (`activityLogService.ts`) memakai `pg_advisory_xact_lock`, query via koneksi transaksi aktif, dan loop retry `SAVEPOINT`.

## 🔧 [Belum Dirilis] — Aktor Integrasi API Key Tanpa Validasi Tabel `users` - 2026-12-25
### Diubah
- Seluruh request integrasi yang terautentikasi API Key kini mencatat **Nama Aplikasi / Kunci sebagai aktor** pada log integrasi, termasuk ketika request membawa sesi akun; aktivitas pengelolaan API Key tetap mencatat akun FieldOps.
- Logger otomatis hanya mencatat request dari jalur integrasi eksternal (`WEBHOOK`); request API internal seperti navigasi menu dan `GET /api/tickets/keys` tidak lagi masuk ke log API.
- **`POST /api/integrasi/ticket/pemakaian-kabel` & `DELETE .../:ticket_id`** (`backend/src/routes/cableTicketIntegration.ts`): field `user` tidak lagi divalidasi ke tabel `users` (kode `USER_NOT_FOUND` dihapus). Aktor riwayat stok kini **nama API Key** (aplikasi pemanggil), sedangkan `user` disimpan sebagai label pengguna asli di `recipient_destination`, `recorded_by_nama` (`<API Key> -> <user>`), dan `technician_name` log integrasi. `user` kosong tetap `400 VALIDATION_ERROR`.
- `docs/INTEGRASI_TIKET.md` dan tes `v1310CableRollMeter.test.ts` diperbarui. `POST /api/tickets/consume` tidak berubah (sudah tidak memvalidasi tabel `users`).

## 📱 [Belum Dirilis] — Perbaikan Tampilan Mobile Bag Check - 2026-12-23
### Diubah
- **`Bag Check` (`frontend/src/components/ChecklistView.tsx`)** *(navbar, `MobileBottomNav`, dan notch tidak diubah)*:
  - Tombol **Lengkap / Ketinggalan / Rusak** pada `< 768px` memakai grid 3 kolom sama lebar dengan tinggi minimal `44px` dan ikon di atas teks agar tidak meluber dari kartu.
  - Label tab fase diubah menjadi **"Departure"** dan **"Return"** masing-masing setengah lebar (nilai data tetap `'KEBERANGKATAN'` / `'KEPULANGAN'`).
  - Status awal item checklist diubah dari otomatis `'LENGKAP'` menjadi belum dipilih (`null`), progres menampilkan *"X dari Y diperiksa"*, dan penyimpanan ditahan sampai seluruh item diperiksa sambil menyebutkan item yang belum diperiksa.
  - Menambahkan padding bawah khusus halaman **Bag Check** (`pb-[calc(env(safe-area-inset-bottom,0px)+6.5rem)] md:pb-0`) agar item terakhir dan tombol simpan tidak tertutup bar bawah.
  - Pada `< 768px`, judul dan deskripsi diringkas, kartu pembungkus luar dihilangkan, tombol **Buat Tas** hanya di tab **Tool Bags** (Kelola Daftar Tas), **Catatan** dipindahkan ke dekat tombol simpan dengan placeholder *"Contoh: Shift Pagi"*, dropdown tas diberi elipsis (`truncate`), label kategori ditempatkan di baris sendiri di bawah nama alat (font biasa), **Tambah Item Cek** dipindahkan ke bawah daftar, dan label tombol simpan mobile diringkas agar tidak meluber di `360px`.
  - Penyempurnaan lanjutan `< 768px` *(tablet & desktop tidak berubah, prop opt-in pada `CardKit.tsx` & `DataSyncStatus.tsx`)*: tombol **Buat Tas Baru** benar-benar disembunyikan di kartu atas mobile kecuali tab **Tool Bags** (sebelumnya `hidden` tertimpa `inline-flex` bawaan `Button`), 3 sub-tab (**Bag Inspection / Tool Bags / History**) memakai grid 3 kolom sama lebar dengan ikon di atas teks agar terlihat penuh di `360px`, status refresh diringkas satu baris (*"Diperbarui HH:mm WIB"*), 4 kartu KPI diganti 1 baris ringkas di mobile, serta kontras ikon tab **Return** / **Departure** tidak aktif diperbaiki memakai `currentColor` (`text-fg-sub`, terang `1,08:1` → `7,48:1`, gelap `10,03:1` → `8,59:1`).

## 🔧 [Belum Dirilis] — Upgrade Logging API & Integrasi Tiket (`ticket_integration_logs`) - 2026-12-23
- **Tahap (a) Request Logger & Error Handler**:
  - Migrasi aditif non-destruktif `23_v142_integration_log_upgrade.sql` menambah kolom `request_id`, `level`, `method`, `path`, `query_json`, `client_info`, `duration_ms`, `data_source`, `empty_reason`, `debug_json`, dan `error_stack` pada `ticket_integration_logs` beserta paritas `legacyMemory.ts` (tanpa sistem log kedua).
  - `integrationLogService.ts` (single writer dengan konteks `AsyncLocalStorage`, sanitasi token/API key/cookie/password, retensi otomatis 14 hari & batas 10.000 baris, non-blocking) serta middleware `requestLogger.ts` (`X-Request-Id`, pencatatan otomatis dibatasi ke jalur integrasi eksternal agar aktivitas API internal tidak mencemari log integrasi, logging 401/403/404/400 JSON rusak/500 stack trace pada jalur tersebut, dan log `ERROR` `DB_FALLBACK` beserta penyebabnya saat fallback memori aktif).
- **Tahap (b) Trace Pencarian & Peringatan Endpoint Baca**:
  - `queryExternalIntegrationStockWithTrace()` melacak filter efektif, sumber data aktif, nama field respons, alasan hasil kosong, serta `stageCounts`/`sqlDebug` (hanya bila `LOG_DEBUG=true`).
  - Rute `/api/tickets/stock` dan `/api/integrasi/ticket/{stock,barang,produk,jenis-kabel}` mencatat parameter tak dikenal, Temuan #2 (`tracking`), #3 (`jenisId` non-angka), dan #5 (`search`/`sku` diabaikan tanpa `include_all=true`) sebagai `WARN`, serta kegagalan `catch (500)` sebagai `ERROR` tanpa mengubah perilaku bisnis atau kontrak API.
- **Tahap (c) UI Activity Logs & RBAC**:
  - `GET /api/tickets/logs` dan tab `Activity Logs` dibuka untuk peran `developer` dan `admin` (izin kelola API Key `integration_tickets` tidak berubah).
  - `TicketIntegrationHub.tsx` menampilkan badge sumber data aktif (`mariadb`/`postgres`/`memory`), banner peringatan fallback beserta penyebabnya, filter `level`/`path`/`requestId`/rentang tanggal, tombol **Export JSON**, dan modal detail per request.

## 🚀 [v1.5.0] — Penyegaran Sistem Desain & Warna OKLCH 60-30-10 - 2026-12-21
Rilis konsolidasi **v1.5.0** menyatukan seluruh tahapan komponen bersama pasca-`v1.4.1` (2026-12-06 s/d 2026-12-21), migrasi penuh sistem warna **OKLCH 60-30-10**, penguatan keamanan sesi, penyempurnaan navigasi/filter/laporan, kompatibilitas PostgreSQL, serta pemeriksa otomatis kualitas warna dan build produksi.

### Ditambah
- **Satu Sumber Warna OKLCH & `themeService` (2026-12-19 – 2026-12-21)**:
  - `frontend/src/theme/palette.ts` sebagai satu-satunya tempat definisi ramp & role warna OKLCH (mode terang & *Slate Charcoal* gelap), dipetakan ke CSS variables dan `@theme inline` di `frontend/src/index.css`.
  - Role semantik baru: `cta`/`on-cta`, `inverse`/`on-inverse`, `accent-text`, `accent-solid`/`danger-solid`/`warning-solid`/`info-solid`, `surface-nested`, `modal-header-*`, `header-chip-*`, `header-icon-*`, `code-*`, `logo-tile-*`, `control`, `track`, `track-strong`, `pill-active`, `chart-inflow`/`chart-outflow`, dan role teks WCAG AA **`text-inflow` / `text-outflow`** (`≥ 4,55:1` di semua permukaan dengan hue & chroma grafik tetap).
  - Kelas pola bersama: `.ui-modal-header`, `.ui-header-chip`, `.ui-header-icon`, `.ui-icon-tile`, `.ui-chart-tooltip`, `.ui-code-block`, dan `.ui-logo-tile`.
- **Pemeriksa Otomatis & Pratinjau Dev-Only (2026-12-19 – 2026-12-21)**:
  - `npm run lint:colors` (`scripts/lint-colors.mjs`, tergabung ke `npm run lint`) dengan allowlist inti & arbitrer `[var(--color-` resmi kosong (`[]`).
  - `npm run check:contrast` (`scripts/check-contrast.ts`, terpisah dari `lint`) memeriksa 248 pasangan warna terhadap ambang WCAG 2.1 `4,5:1` dan menandai `3,0–4,49:1` sebagai *hanya teks besar*.
  - Halaman pratinjau `/dev/palette` (`PalettePreview.tsx`, aktif hanya di development) dengan swatch seluruh token, pratinjau komponen, dan tabel kontras otomatis 31 pasangan.
  - Penjaga build produksi `scripts/verify-dist.mjs` (`npm run verify:dist`, otomatis di akhir `npm run build`) untuk memastikan `frontend/dist` bebas `PalettePreview`, `dev/palette`, dan `Pratinjau Palet`.
- **Pustaka Komponen UI Bersama (2026-12-06 – 2026-12-09)**:
  - Tahap 1–2 (2026-12-06 – 2026-12-08): `Button` & `IconButton` (`components/common/Button.tsx`) beserta audit & migrasi menyeluruh di seluruh layar.
  - Tahap 3A–3B (2026-12-08): `FormControls` (`Input`, `Select`, `Textarea`) dengan migrasi seluruh formulir aktif.
  - Tahap 4A–4D (2026-12-08): `Modal` bersama (`layer="base"` / `"nested"`, `Escape` berbasis tumpukan, focus trap, & isolasi cetak A4 untuk 3 modal cetak).
  - Tahap 6 (2026-12-09): Perluasan `StatusPill` & komponen baru `Spinner`.
  - Tahap 7A–7B (2026-12-09): `Card` / `CardInset`, `Table`, dan `Pagination`.
  - Tahap 8A–8B (2026-12-09): `Tabs` / `Segmented` (navigasi panah keyboard) dan `Checkbox` / `Radio` / `Switch` (target sentuh mobile ≥ 44 px).
  - UI Conformance WCAG 2.2 AA (2026-12-09): `FormField` untuk galat validasi inline, tautan lompat `#main-content`, `aria-live="polite"` pada toast, & donat kategori maksimal 6 irisan + "Lainnya".
- **Navigasi, Filter Periode, Paginasi Laporan, & Persistensi (2026-12-10 – 2026-12-20)**:
  - Persistensi navigasi saat reload (`navigationState.ts`), `DataSyncStatus` WIB, dan auto-refresh senyap penuh tiap 5 menit (2026-12-10).
  - Tabel Produk ringkas 5/3 kolom dengan menu aksi `⋮` (`ProductSummaryTable.tsx`, 2026-12-10).
  - Saklar ON/OFF sandbox **Mode Demo** eksklusif `developer` dengan isolasi `is_demo` di 14 tabel (`20_v142_demo_mode_sandbox_complete.sql`, 2026-12-16).
  - **Expanding Sidebar** Desktop/Tablet + hover tooltip & **Push Sidebar** Mobile tersinkron slide down/up `MobileBottomNav` (2026-12-18).
  - Tata letak kartu staggered 2 kolom mobile (`MobileStaggeredGrid.tsx`, 2026-12-18).
  - Tombol **Barang Masuk** di hero Home & filter periode popover Mingguan/Bulanan/Tahunan/Semua (`DashboardPeriodFilter.tsx`, 2026-12-19) yang tersinkron di **Reports & Activity** beserta batch tampil & pagination (`10/25/50/100`, 2026-12-19).
  - Helper `getPeriodReportLabels(mode)` untuk judul dinamis **Period Report** di layar, cetak A4, dan ekspor Excel (2026-12-20).
- **Penguatan Keamanan Sesi & Panel Perangkat Aktif (2026-12-20)**:
  - Migrasi `22_v142_session_hardening.sql`: **Access Token 15 menit**, **Idle Timeout 6 jam**, **Batas Mutlak 12 jam**, kuota maksimal **2 perangkat aktif per akun**, dan hash SHA-256 penuh `access_token_hash`.
  - Validasi `device_id_hash` & token akses dengan `timingSafeEqual`, rotasi refresh token *single-flight* di `httpClient.ts`, atribut cookie `HttpOnly; Secure; SameSite=None; Partitioned` (HTTPS) / `SameSite=Lax` (HTTP lokal), dan verifikasi `Origin`.
  - Panel & modal **Active Sessions** (`ActiveSessionsPanel.tsx`) untuk pengguna sendiri maupun Admin/Developer sesuai hierarki peran beserta log audit.
- **Paritas PostgreSQL & API Integrasi Tiket (2026-12-17 – 2026-12-18)**:
  - Migrasi `21_v142_integration_pg_parity.sql`, helper `normalizeModeStok`, dan penyatuan `GET /api/tickets/stock` dengan `GET /api/integrasi/ticket/stock` untuk stok standar maupun `roll_meter`.

### Diubah
- **Migrasi Penuh Komponen ke Token Semantik (2026-12-19 – 2026-12-21)**:
  - Seluruh komponen (fondasi, Dashboard, Katalog, modal stok/box/kabel, `TicketIntegrationHub`, `SNPatternSettingsModal`, laporan, user, WA, dan `SettingsHub`) dimigrasikan ke token semantik dan kelas bersama; kedua allowlist `lint:colors` kosong (`[]`).
  - **Prop warna lama diganti nama ke nama semantik** (union lama dihapus): `Button`/`IconButton` (`accent`, `accent-soft`, `warning`, `warning-soft`), `StatusPill`/`SegmentBar`/`IconCircle`/`BentoKpiTile` (`inverse`, `accent`, `success`, `warning`, `danger`, `info`, `neutral`), `Radio` (`accent` | `danger`), `Checkbox` (`accent`), `Tabs` (`accent` | `neutral`).
  - **Badge peran seragam**: `getRoleBadgeTone()` memetakan `developer → info`, `admin → accent`, `technician → neutral` (`bordered`) di seluruh layar.
  - **Warna arus barang masuk/keluar**: angka KPI, tabel, dan tooltip memakai `text-inflow` / `text-outflow`, sedangkan garis/bidang grafik dan titik legenda memakai `chart-inflow` / `chart-outflow`.
  - **Kontras teks WCAG AA**: seluruh pasangan teks wajib pada `palette.ts` memenuhi rasio **`≥ 4,5:1`** di kedua mode; 0 pemakaian tersisa `text-accent-strong`, `text-chart-inflow`, maupun `text-chart-outflow` untuk teks.
- **Tampilan Katalog, Tema, & Sidebar (2026-12-18 – 2026-12-20)**:
  - **Tabel** dijadikan mode tampilan satu-satunya di seluruh sub-tab **Catalog** (3 kolom mobile tanpa gulir horizontal, 2026-12-18).
  - Pemilih tema disederhanakan menjadi 2 tombol (**Light / Dark**) dengan otomatis mengikuti sistem untuk preferensi default (2026-12-19).
  - Menu **Reports & Activity** disatukan (menghapus pintasan duplikat `Weekly Reports` di sidebar) dan label diganti menjadi **Period Report** (2026-12-20).
  - Perbaikan kompatibilitas PostgreSQL untuk aktivasi Mode Demo (`ON CONFLICT ... DO UPDATE SET`), refresh aktivitas (`GROUP BY`), parser `INT8`, dan literal SQL standar (2026-12-17).
- **Build Produksi Aman & Sinkronisasi Versi `1.5.0` (2026-12-21)**:
  - `build:frontend` memaksa `cross-env NODE_ENV=production` dan `npm run build` otomatis menjalankan `verify:dist`, mencegah kebocoran `PalettePreview` meski shell berjalan dengan `NODE_ENV=development`.
  - Versi dinaikkan ke **`1.5.0`** di `package.json` (root/frontend/backend), `frontend/src/constants/version.ts`, `GET /api/health`, `BackupService`, `README.md`, `AGENTS.md`, dan dokumentasi aktif.

### Dihapus
- **Keluarga Warna di Luar Palet & Literal Warna di Komponen (2026-12-19 – 2026-12-21)**:
  - Dihapus seluruh pemakaian keluarga warna di luar palet (`blue`, `teal`, `cyan`, `indigo`, `sky`, `purple`, `red`), utilitas arbitrer `[var(--color-...)]`, dan literal warna (`#hex`, `rgb()`, `hsl()`, `oklch()`) di luar `palette.ts` serta pengecualian cetak/QR/data yang terdokumentasi di **Daftar Pengecualian Sah** (`docs/TEMA_DAN_DESAIN.md`).
- **Nama Prop Warna Lama & Kelas Sementara (2026-12-21)**:
  - Dihapus nama prop `emerald`, `emerald-soft`, `amber`, `amber-soft`, `rose`, `blue`, `cyan`, `indigo`, `slate`, dan `dark` dari komponen bersama, serta diganti pasangan `bg-fg` / `text-card` dengan `bg-inverse` / `text-on-inverse`.
- **Fitur Infra Non-Server & Penyimpanan Token Browser (2026-12-19 – 2026-12-20)**:
  - Dihapus `DownloadModal`, `DataRestoreModal`, `projectDownloader.ts`, dependensi `jszip` / `@types/jszip`, endpoint `GET /api/backup/inventory/download`, cron backup startup, serta formulir edit web `POST /api/setup/database` & `POST /api/setup/tunnel` (keduanya kini read-only di UI; konfigurasi hanya via `.env` / CLI).
  - Dihapus opsi tombol tema `System` dan mode tampilan Katalog `Cards` / `Compact List`.
  - Dihapus penyimpanan `fieldops_token` di `localStorage`, pengiriman token mentah di JSON login, dan cookie duplikat lama `fieldops_session`.

### Catatan untuk pengembang
- **Perubahan wajib saat menulis kode UI baru**:
  - Seluruh warna **hanya** boleh didefinisikan atau diubah di `frontend/src/theme/palette.ts`, lalu jalankan `npm run lint` (mencakup `tsc --noEmit` dan `lint:colors`) serta `npm run check:contrast` bila menyentuh token warna.
  - Gunakan prop warna semantik baru (`accent`, `success`, `warning`, `danger`, `info`, `neutral`, `inverse`) pada komponen bersama; pemakaian nama lama (`emerald`, `amber`, `rose`, `slate`, `dark`, dll.) akan ditolak TypeScript.
  - Halaman `/dev/palette` hanya aktif saat `import.meta.env.DEV`; `npm run build` selalu memaksa `NODE_ENV=production` dan menjalankan `verify:dist`.
  - Setelah memperbarui ke `v1.5.0`, jalankan migrasi `20_v142_demo_mode_sandbox_complete.sql`, `21_v142_integration_pg_parity.sql`, dan `22_v142_session_hardening.sql`; seluruh pengguna wajib masuk ulang sekali karena sesi lama tanpa `access_token_hash` penuh dicabut otomatis.

## 🚀 [v1.4.1] - Restyle UI Bento & Mobile Floating Notch, Concentric Corners & Isolasi Splash 1,3 Detik, Sliding Tabs & View Transitions, Tema Gelap Slate Charcoal + Layered Shadow WCAG AA, Validasi Formulir Global, & Navigasi `Home` - 2026-12-05
Rilis pemeliharaan & penyempurnaan antarmuka **v1.4.1** yang mengonsolidasikan 5 commit pasca-`v1.4.0` (`867f63c`, `7d1ee38`, `c681ded`, `fafcf05`, `a49dc66`) serta menyelaraskan versi seluruh paket, API `/api/health`, cadangan JSON, dan dokumentasi:
- **1. Restyle UI Kartu Bento & Navigasi Bawah Mobile *Floating Notch* (`867f63c`)**:
  - Memperkenalkan komponen antarmuka bersama (`CardKit.tsx`: `PageHeroCard`, `HeroTabsTrack`, `HeroSegmentedTrack`, `BentoKpiTile`, `CardHeader`, `IconCircle`, `StatusPill`, `SegmentBar`), animasi bertahap `motion` (`useStaggerIn.ts`, `CountUp.tsx`, `PageEnter.tsx` tanpa GSAP), kontrol input/tombol berbentuk pill beserta pergeseran label otomatis (`label:has(+ ... .rounded-full)`), serta bar navigasi bawah mobile mengambang (`MobileBottomNav.tsx`) dengan lekukan (*floating notch*) yang digerakkan spring `motion` — label menu hanya tampil pada tab aktif dengan tombol aksi tengah tetap **Input & Scan** (`MobileInputScanSheet.tsx`).
- **2. *Concentric Nested Rounded Corners* & Isolasi Layar Pembuka Pra-Login (`7d1ee38`, `a49dc66`)**:
  - Menerapkan aturan sudut membulat konsentris (`r_inner = max(0px, r_outer - padding)`) dengan `--radius-card: 2rem`, kelas `.ui-concentric`, `.ui-inset`, `.ui-skeleton-nested`, serta normalisasi modal, bottom sheet, dan dropdown ke `rounded-3xl` dengan sudut elemen dalam proporsional.
  - Mengisolasi layar pembuka (`#app-splash`) **khusus pra-login** (`data-skip-splash="1"` via `fieldops_has_session`) dengan durasi minimal **`1,3 detik`** (`MIN_VISIBLE_MS = 1300`) agar satu siklus kilau teks `sp-text-shimmer` selesai sempurna sebelum `LoginScreen`; sementara reload pasca-login (`F5`) maupun tombol **Refresh** tetap mempertahankan header dan menampilkan `AppShellSkeleton` / `PageSkeleton` shimmer penuh.
- **3. *Sliding Tabs*, Geser Konten Antar-Tab, & Transisi Halaman *View Transitions* (`c681ded`)**:
  - Menambahkan `SlidingTabsTrack` + `SlidingTab` (`SlidingTabs.tsx`) dengan sorotan spring bersama varian `pill` dan `underline`, pembungkus geser konten horizontal `TabSlideView` (`TabSlideView.tsx`) di sub-tab Katalog, Laporan & Aktifitas, Checklist Tas, dan Integrasi Tiket, serta animasi lingkaran melebar berbasis *View Transitions API* saat pindah menu (`750 ms`) dan ganti tema (`950 ms`).
- **4. Overhaul Tema Gelap *Slate Charcoal*, Sistem *Layered Shadow*, & Kontras WCAG AA (`fafcf05`)**:
  - Menghilangkan latar belakang hitam pekat dan menggantinya dengan kanvas abu-abu slate kebiruan lembut bertingkat dari Layer 0 hingga Layer 4+ (`#181d26` kanvas → `#212834` kartu & navbar → `#252e3c` panel inset → `#28303f` kartu interaktif & bottom bar → `#2d3748` dropdown → `#323d50` s/d `#3a465c` modal & sub-kartu terangkat).
  - Menambahkan 4 tingkat bayangan berlapis (`.ui-shadow-1` s/d `.ui-shadow-4` dengan *contact shadow*, *ambient diffusion*, dan *top rim highlight* di tema gelap) beserta kelas permukaan `.ui-card-interactive`, `.ui-surface-dropdown`, `.ui-surface-modal`, `.ui-surface-modal-sub`, dan `.ui-modal-backdrop`.
  - Menurunkan saturasi palet utama aplikasi (*sage-emerald* `#4c9475`) dan grafik dashboard secara moderat serta mengalibrasi keterbacaan teks redup, label, placeholder, dan ikon sekunder hingga rasio kontras **WCAG AA (`>= 4.5:1`)**.
- **5. Penyempurnaan Settings UI, Validasi Formulir Global, Navigasi `Home`, & UX Writing (`a49dc66`, `fafcf05`)**:
  - Menambahkan koordinator validasi formulir global (`formValidation.ts`: `installGlobalFormValidation`, `shakeFormInvalidFields`, `triggerFieldShake`) yang memblokir tooltip bawaan browser, menampilkan batas & bayangan hijau saat valid (`[data-field-valid="true"]`), serta animasi goyang horizontal merah (`ui-field-shake` `420 ms`, `[data-field-invalid="true"]`) dengan auto-fokus ke kolom bermasalah pertama pada seluruh form halaman, `SettingsHub`, dan modal.
  - Menyempurnakan tampilan kartu modul `SettingsHub.tsx` (stagger animasi `useStaggerIn` dan panel konfigurasi) serta mengubah menu utama `Dashboard` menjadi **`Home`** (ikon rumah) dengan seluruh navigasi navbar, dropdown, bar mobile, dan sub-tab berbahasa Inggris yang ringkas (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`, `Products`, `Categories`, `Storage Boxes`, `Manage & Settings`, `All Stock`, `New / Normal`, `Damaged`, dll.), sementara keterangan, validasi, tombol CTA, dan *empty state* diselaraskan ke Bahasa Indonesia baku sesuai `docs/UX_WRITING.md`.
- **6. Sinkronisasi Versi & Dokumentasi `v1.4.1`**:
  - Menaikkan versi aplikasi ke **`1.4.1`** pada manifes paket (`package.json` root, `backend/package.json`, `frontend/package.json`), metadata klien (`version.ts`), proyek ekspor ZIP (`projectDownloader.ts`), endpoint server `GET /api/health`, serta payload ekspor cadangan `BackupService`, dan menyinkronkan seluruh dokumentasi root maupun `docs/` ke **`v1.4.1`**.
- **7. Optimasi Performa, Aksesibilitas, & Konfigurasi Lighthouse (T1–T8)**:
  - **Aksesibilitas Login (`LoginScreen.tsx`)**: Mengganti pembungkus akar layar login menjadi `<main id="main-content">` tunggal agar audit `landmark-one-main` terpenuhi.
  - **Pemecahan Bundel & Lazy-Load (`App.tsx`, `Navbar.tsx`, `TransactionHistory.tsx`, `WeeklyReport.tsx`)**: Memisahkan `Dashboard`, `InventoryCatalog`, `StockInputModal`, `StockInOutModal`, dan `MobileInputScanSheet` via `React.lazy` + `Suspense` (`PageSkeleton`/`ModalSkeleton`) disertai preload latar belakang pasca-login, serta memindahkan impor `excelExporter.ts` (`exceljs`) menjadi impor dinamis `async` saat ekspor sehingga bundel entri menyusut dari **3.137,5 kB** (**815,8 kB** gzip) menjadi **689,2 kB** (**202,9 kB** gzip) tanpa membawa `exceljs`, `recharts`, maupun `@zxing` di layar login.
  - **Font Non-Blokir & Logo Proporsional (`index.html`, `public/logo-128.webp`, `vite.config.ts`)**: Memuat stylesheet Google Fonts secara non-blokir (`media="print"` + `onload` + `<noscript>`), membuat varian `logo-128.webp` (128×128 px, ~2,1 KB) untuk layar pembuka, layar login, navbar, switcher peran, dan footer (sambil mempertahankan `logo.webp` penuh untuk cetak A4), serta mendaftarkannya di `includeAssets`.
  - **Cache Statis, Kebersihan Konsol Sesi, Konfigurasi Build PWA, & Dockerfile (`backend/src/server.ts`, `backend/src/routes/auth.ts`, `frontend/vite.config.ts`, `.gitignore`, `Dockerfile`)**: Menambahkan header `Cache-Control: public, max-age=2592000` untuk aset gambar/font statis non-`/assets/`, mengembalikan HTTP `200 { success: false, user: null }` pada `GET /api/auth/me` saat belum login, menonaktifkan `devOptions` PWA saat dev, menetapkan `build.target: 'es2022'`, menghapus `maximumFileSizeToCacheInBytes` (karena seluruh chunk JS pasca-T2 di bawah 2 MiB), menambahkan `frontend/dev-dist/` ke `.gitignore`, dan memperbaiki path `COPY` di `Dockerfile`.

---

## 🚀 [v1.4.0] - Penghapusan Total Tipe Varian, Dropdown 3 Kartu Kondisi & Layar Stok 3-Tab Produk, Satuan Roll vs Meter Kabel Konsisten, Konsolidasi Dropdown Utama, Skeleton Refresh Penuh & Nested Rounded Corners, serta Startup Database Bersih + Demo Mode - 2026-12-03
- **0. Isolasi Layar Pembuka Pra-Login, Skeleton Shimmer Refresh Penuh, & *Concentric Nested Rounded Corners* (`index.html`, `main.tsx`, `AuthContext.tsx`, `InventoryContext.tsx`, `App.tsx`, `index.css`, `Skeleton.tsx`, & seluruh komponen UI)**:
  - Mengisolasi layar pembuka (`#app-splash`) **khusus saat buka web sebelum layar login muncul**; ketika sesi pengguna aktif (baik saat reload browser `F5` maupun menekan tombol **Refresh**), header tetap tampil dan area konten merender **`AppShellSkeleton` / `PageSkeleton` shimmer penuh**.
  - Menerapkan aturan ***concentric nested rounded corners*** (`r_inner = max(0px, r_outer - padding)`) dengan `--radius-card: 2rem`, kelas `.ui-concentric` / `.ui-inset` / `.ui-skeleton-nested`, serta normalisasi sudut kartu, tile dalam, dropdown, modal (`rounded-3xl`), dan skeleton di seluruh halaman dan sub-tab aplikasi.
- **1. Konsolidasi Dropdown Utama & Penghapusan Dropdown `Tools` (`Navbar.tsx`, `PANDUAN_UI.md`, `UI_ANIMASI.md`)**:
  - Menghapus tombol dan popup dropdown **`Tools`** di kanan atas header; seluruh item alat (`Cetak Label Batch A4`, `Ekspor Katalog Excel (.xlsx)`, `Akses HP & QR Code PWA`, `Download Source Code (.ZIP)`) digabungkan langsung ke **Dropdown Utama** di kiri atas tanpa sub-dropdown.
  - Menghapus seluruh pengelompokan lipat (`Kelompok Stok & Tas`, `Kelompok Laporan & Setting`, `Kelompok Alat & Ekspor`, `Akun & Keamanan Sesi`) dari Dropdown Utama dan menyusunnya sebagai **daftar datar 1-tingkat** berdasarkan frekuensi akses (`Dashboard Utama` → `Katalog Inventaris` → `Log Aktifitas Masuk / Keluar` → `Checklist Isi Tas Kerja` → `Laporan Pergerakan Mingguan` → `Cetak Label Batch A4` → `Ekspor Katalog Excel (.xlsx)` → `Akses HP & QR Code PWA` → `Download Source Code (.ZIP)` → `Setting Sistem & Pengaturan`).
  - Memfokuskan **Dropdown Profil** di kanan atas khusus untuk urusan akun dan sesi (`info peran/status`, `ThemeSelector` ringkas, `Kelola Akun` / `Matriks Wewenang Akun`, dan `Keluar`).
- **2. Penghapusan Total Fitur & Tabel `Tipe Varian` (`19_v140_remove_tipe_variant.sql`, `CatalogService`, `StockService`, `CableStockService`)**:
  - Menghapus tabel `tipe`, `tipe_nilai`, dan tabel legacy `request` secara permanen pada migrasi `19_v140_remove_tipe_variant.sql`. Seluruh referensi stok, mutasi, keranjang, checklist tas, ambang WA, impor Excel, dan integrasi tiket kini terikat langsung ke **`produk_id`** (hierarki katalog: **`jenis` → `produk` → `item` / `stok_jumlah`**).
  - Memindahkan kolom aturan ID & mode stok (`sumber_id`, `mode_stok`: `'per_id' | 'jumlah' | 'roll_meter'`, `prefix_id`, `pola_id`, `roll_length_default`, `id_dikunci`) langsung ke tabel `produk`, mengganti `cable_tipe_id` → `cable_produk_id` pada `transaksi`, menghapus action tier `request_approve`, `request_reject`, dan `delete_type` dari `CONFIRMATION_TIERS`, serta menghapus file sisa `v1.3.5` yang tidak terpakai (`LegacyMigrationBanner.tsx`, `CableLegacyMigrationModal.tsx`, `CatalogBoxesTab.tsx`, `TechnicianRequestsView.tsx`, dsb.).
- **2. Dropdown 3 Kartu Kondisi & Layar Daftar Stok Produk 3-Tab (`CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `ProductStockDetailScreen.tsx`, `GET /api/stock/products/:id/items`)**:
  - Mengklik kartu/baris **Produk** di halaman Katalog kini membuka panel dropdown berisi **3 kartu ringkasan kondisi**:
    1. **Jumlah Total** (`stok_total` — seluruh unit aktif/dipesan dan rusak),
    2. **Baru / Normal** (`stok_baru_normal` — khusus kondisi **`Baru`** + **`Baik`**; mengecualikan *Perlu Perbaikan* & *Rusak*),
    3. **Rusak** (`stok_rusak` — khusus kondisi **`Rusak`**).
  - Mengklik salah satu dari ketiga kartu membuka layar penuh **`ProductStockDetailScreen.tsx`** di dalam tab Katalog dengan **3 tab** (`Semua Stok`, `Baru / Normal`, `Rusak`) yang otomatis mengaktifkan tab sesuai kartu yang diklik, lengkap dengan aksi koreksi kondisi, pindah box, input/keluar stok, dan kelola roll kabel.
- **3. Konsistensi Satuan Kabel Roll vs Meter di Katalog, Form Gudang, Riwayat, Dashboard, WA Alert, & Laporan (`StockInOutModal.tsx`, `TransactionHistory.tsx`, `WeeklyReport.tsx`, `WhatsappAlertService`)**:
  - Ringkasan stok Katalog & evaluasi ambang WhatsApp (`MENIPIS` / `HABIS` / `PERINGATAN_DINI`) untuk produk `roll_meter` kini dihitung dalam **satuan Roll aktif** (`UTUH + TERBUKA`, mengecualikan `HABIS` & `Rusak`) dengan sub-informasi **`Total Meter Tersisa`**.
  - **Barang Masuk** kabel membaca & mencatat dalam satuan **`Roll`** (+ sub-info panjang meter per roll). **Barang Keluar** gudang (`StockInOutModal.tsx`) menyediakan pilihan eksplisit **Keluar Roll Utuh** (`POST /api/stock/cable/out-rolls` dalam satuan **`Roll`**; roll berstatus `TERBUKA` ditolak & diarahkan ke Meter FIFO) atau **Keluar Meter FIFO** (`POST /api/stock/cable/out` dalam satuan **`Meter`**).
  - Normalisasi tampilan feed Riwayat, Dashboard, & Laporan (`formatCableHistoryMetrics`) menyesuaikan pembacaan historis tanpa memodifikasi log asli di database, dan Laporan Mingguan memisahkan total meter kabel (`totalInMeters`, `totalOutMeters`) dari ringkasan unit/roll.
- **4. Startup Database Bersih (`is_demo = 0`) & Pemindahan Seluruh Contoh Data ke `DemoDataService` (`is_demo = 1`)**:
  - Inisialisasi database pertama kali (`initDatabase` / `seedMemoryDb`) kini hanya mengisi **`pengaturan`**, **`wa_config`** (tanpa kredensial hardcoded), dan **4 akun awal** (`auth_seed.json`: `developer`, `admin`, `staff`, `teknisi`) sehingga database produksi awal **100% bersih** tanpa data katalog/kotak/transaksi bawaan.
  - Seluruh contoh kategori, produk, storage box, item SN, roll kabel, transaksi, checklist tas, dan API key demo dipindahkan ke **`DemoDataService`** (`is_demo = 1`) yang dapat dinyalakan/dimatikan lewat **`Mode Demo`** atau CLI `npm run demo:seed` / `npm run demo:clean`.
- **5. Verifikasi Kompilasi, Lint, & 29 Suite Pengujian Otomatis**:
  - Seluruh 17 test terdahulu ditulis ulang ke model Produk-only `v1.4.0`, inkonsistensi memory handler `computeProdukStockSummary` & singleton `memoryStore` diperbaiki, **29/29 file uji `backend/src/tests/*.ts` LULUS 100%**, serta `npm run lint` dan `npm run build` lulus tanpa error.

---

## 🚀 [v1.3.5] - Penyederhanaan Alur Gudang, Penggabungan Laporan & Aktifitas, Navbar Mobile Input Tengah, Global Search Header, & Penghapusan Request/Migrasi Kabel - 2026-12-02
- **1. Penghapusan Fitur Migrasi Data Kabel Lama (`CableLegacyMigrationModal.tsx`, `routes/catalog.ts`, `cableStockService.ts`)**:
  - Menghapus modal `CableLegacyMigrationModal.tsx`, endpoint `POST /api/catalog/cable/migrate`, serta metode `CableStockService.migrateLegacyCableStock` setelah fondasi stok kabel `roll_meter` selesai diterapkan.
- **2. Pembersihan Penanda Database & Kantor di Header & Footer (`Navbar.tsx`, `App.tsx`, `UserRoleSwitcher.tsx`)**:
  - Menghapus seluruh label/badge `MariaDB`, `Kantor Pusat ISP`, dan `Satu Kantor Tunggal` dari header maupun footer (versi desktop maupun mobile); seluruh keterangan dan konfigurasi koneksi database kini hanya tampil di menu **Setting → Database MariaDB & Backup**.
- **3. Penghapusan Fitur `Request` & Konversi `Checklist Tas` ke Menu Utama Navbar (`ChecklistView.tsx`)**:
  - Menghapus antarmuka `TechnicianRequestsView`, `RequestService`, dan seluruh endpoint `/api/requests/*` yang jarang digunakan agar alur operasional gudang lebih ringkas dan cepat.
  - Memindahkan fitur Checklist menjadi menu utama navbar **`Checklist Tas`** (`checklist`) yang difokuskan khusus untuk melakukan pengecekan isi tas kerja (`Pengecekan Isi Tas`, `Kelola Tas Kantor` `BAG_TEMPLATE`, dan `Riwayat Pengecekan Tas`) tanpa memotong atau mereservasi stok gudang.
- **4. Satu Search Bar Global di Header (`Navbar.tsx`, `InventoryContext.tsx`)**:
  - Menghapus kotak pencarian lokal pada halaman **Katalog** (Produk & Varian, Jelajah Kategori, Storage Box, serta Kelola & Pengaturan Kartu 01 & 03), Tab **Laporan**, dan Tab **Log Aktifitas**, menggantinya dengan **satu Search Bar Global di Header** (inline di desktop, tombol ekspansi di mobile).
  - Search Bar Global menyaring langsung tab aktif sekaligus menampilkan **dropdown hasil cepat lintas menu** (*Produk/Varian*, *Storage Box*, *Log Aktifitas Masuk/Keluar*, *Laporan Mingguan*) lengkap dengan tombol reset cepat.
- **5. Penggabungan `Laporan & Aktifitas` (2 Tab) & Penataan Navbar Mobile dengan `Input` di Tengah (`ReportsAndActivityView.tsx`, `MobileInputScanSheet.tsx`, `Navbar.tsx`, `TransactionHistory.tsx`)**:
  - Menggabungkan menu **Laporan** dan **Masuk/Keluar** menjadi satu menu navbar **`Laporan & Aktifitas`** (`reports-activity`) dengan 2 subtab internal (**Laporan** & **Log Aktifitas**), sehingga navbar utama desktop berisi **5 menu** (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting` — dan `4` menu untuk Teknisi).
  - Pada tampilan mobile (`< md`), menu **`Setting`** dipindahkan ke dropdown menu header (*Master Dropdown Aplikasi* & *User Profile Dropdown*) agar slot tengah navbar bawah diisi tombol aksi cepat **`Input`** (`MobileInputScanSheet.tsx`: *Input Barang Masuk + Scan SN*, *Catat Barang Keluar + Scan*, dan *Scan Barcode/QR Cari Barang & Box* untuk semua peran termasuk Teknisi).
  - Menyelaraskan judul tampilan log mutasi menjadi **`Log Aktifitas Barang Masuk & Keluar`** dengan tombol input/output yang dibatasi izin `stock_in_out` / `catalog_manage`.
- **6. Retensi Pustaka Animasi `motion`**:
  - Mempertahankan paket **`motion`** (`^12.23.24`) yang sudah terintegrasi di aplikasi dan membatalkan rencana penerapan GSAP demi menjaga ukuran bundle tetap ringan serta keseragaman transisi UI.
- **7. Isolasi `DEMO_MODE`, Skrip CLI `demo:seed` & `demo:clean`, serta Modularisasi Layanan (`18_v1315_demo_mode_isolation.sql`, `DemoDataService`, `SystemCheckPanel.tsx`)**:
  - Menambahkan migrasi aditif `18_v1315_demo_mode_isolation.sql` (kolom `is_demo TINYINT(1) DEFAULT 0` + indeks di 14 tabel katalog, stok, kabel roll, ledger, & integrasi tiket) beserta konfigurasi `.env` `DEMO_MODE=true|false`, endpoint `GET/POST /api/setup/demo-mode`, dan toggle **Mode Demo** pada panel Setting 01 (`SystemCheckPanel.tsx`) untuk menyembunyikan atau memunculkan data demo tanpa menghapus data asli (`is_demo = 0`).
  - Menambahkan skrip CLI `npm run demo:seed` (`demoSeed.ts`) dan `npm run demo:clean` (`demoClean.ts` dengan proteksi `--dry-run`, konfirmasi `--yes`, & blokir produksi `--allow-production`), serta memodularisasi helper katalog (`catalogHelpers/`), stok (`stockHelpers/`), integrasi tiket (`ticketIntegrationHelpers/`), komponen `catalog/` & `tickets/`, serta `cableStockDisplay.ts`.
- **8. Sinkronisasi Versi & Verifikasi (`version.ts`, `server.ts`, `package.json`, `docs/`)**:
  - Memperbarui versi proyek menjadi **`1.3.5`** / **`v1.3.5`** (`package.json` root/frontend/backend, `version.ts`, `/api/health`) beserta seluruh dokumentasi teknis dan panduan pengguna, serta memverifikasi `demoModeAndScripts.test.ts` (**48/48 PASS**), `v1310CableRollMeter.test.ts` (**31/31 PASS**), `npm run build`, dan `npm run lint`.

---

## 🚀 [v1.3.1.0] - Sistem Stok Kabel Berbasis Roll & Meter (`roll_meter`), Koreksi Multi-Roll, Notifikasi WA Detail Roll & Total Meter, & Integrasi Tiket Dual Route - 2026-11-30
- **1. Model Stok Kabel Roll & Meter (`17_v1310_cable_roll_meter.sql`, `cableStockService.ts`, `catalogService.ts`)**:
  - Menambahkan mode pelacakan ke-3 **`roll_meter`** pada varian `tipe` (`tipe.mode_stok = 'roll_meter'`, `roll_length_default`) dan atribut roll per `item` (`length_initial`, `length_remaining`, `roll_status`: `UTUH` | `TERBUKA` | `HABIS`, `opened_at`) bersama tabel rincian `cable_usage_entries` serta kolom pelacakan transaksi (`source`, `external_ref`, `cable_tipe_id`, `on_behalf_of_user_id`, `tx_status`, `stok_minus`, `deficit_meters`, `requested_meters`, `active_ticket_key`) dengan aritmetika integer-sentimeter presisi bebas galat floating-point dan penguncian per varian (`withTipeLock`).
  - Pemakaian kabel memotong otomatis secara FIFO (**roll `TERBUKA` dengan `length_remaining` terkecil terlebih dahulu**, lalu roll `UTUH` terlama), menjaga status roll tanpa menimbun negatif pada `item`, serta mencatat defisit (`stok_minus = 1`, `deficit_meters`) pada `transaksi` agar muncul di panel koreksi Dashboard bila stok meter tidak mencukupi.
  - Perubahan `roll_length_default` pada varian hanya berlaku bagi roll baru yang dimasukkan setelahnya dan tidak mengubah panjang roll yang sudah tersimpan.
- **2. Koreksi Multi-Roll Simultan & Daftar Roll (`CableRollsModal.tsx`, `routes/stock.ts`)**:
  - Menambahkan endpoint `/api/stock/cable/types/:tipeId/rolls`, `/api/stock/cable/rolls/:itemId`, `POST /api/stock/cable/in`, `POST /api/stock/cable/out`, `PUT /api/stock/cable/rolls/:itemId/adjust`, `POST /api/stock/cable/rolls/adjust-batch` (penyesuaian **1 maupun 2+ roll sekaligus secara atomik** dengan alasan wajib & konfirmasi Tier-2 `"approve"`), `GET /api/stock/cable/alerts/deficit`, dan `POST /api/stock/cable/alerts/deficit/:txId/resolve`.
  - Memperbarui antarmuka Katalog, Input/Output Stok (`StockInputModal.tsx`, `StockInOutModal.tsx`, `BoxContentModal.tsx`), `ChecklistView.tsx`, dan `Dashboard.tsx` agar mendukung varian kabel `roll_meter` dan input meter desimal.
- **3. Notifikasi WhatsApp Detail Roll Utuh, Roll Terbuka, & Total Meter (`whatsappAlertService.ts`, `templates.ts`, `WaThresholdsTab.tsx`)**:
  - Ambang stok kabel dihitung dalam satuan **total meter** (`tipe > produk > global`, cooldown 15 menit) dan pesan WhatsApp otomatis mencantumkan jumlah **Roll Utuh**, **daftar Roll Terbuka beserta sisa meter per roll**, serta **Total Meter Tersisa** (dan penanda khusus bila terjadi defisit/`stok_minus`).
- **4. Integrasi Tiket Eksternal Dual Route (`routes/cableTicketIntegration.ts`, `routes/ticketIntegration.ts`, `TicketIntegrationHub.tsx`)**:
  - Mendukung varian `roll_meter` pada rute **`/api/tickets/*`** (`GET /stock` mengekspos `cableSummary` & `tracking: "roll_meter"`, `POST /consume` memotong FIFO meter desimal, dan `POST /refund` otomatis mengembalikan meter ke roll asal `HABIS → TERBUKA → UTUH`).
  - Menambahkan rute khusus **`/api/integrasi/ticket/jenis-kabel`**, **`POST /api/integrasi/ticket/pemakaian-kabel`** (idempoten untuk `(ticket_id, jenis_kabel, meter)` identik -> `200 duplicate: true`; otomatis membatalkan potongan lama & memotong ulang saat meter berubah -> `200 updated: true`; validasi user aktif `USER_NOT_FOUND`), dan **`DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id`** (mengembalikan meter ke roll asal tanpa menghapus histori ledger, `tx_status = 'DIBATALKAN'`).
- **5. Verifikasi**: Memperbarui versi ke **`v1.3.1.0`**, memverifikasi `v1310CableRollMeter.test.ts` beserta seluruh suite regresi, `npm run lint`, dan `npm run build`.

---

## 🚀 [v1.3.0.2] - Perbaikan Pencarian Stok Multi-Token (`?search=modem/zte`) & Sinkronisasi Penuh Kontrak Integrasi Tiket - 2026-11-29
- **1. Perbaikan Pencarian Multi-Token `GET /api/tickets/stock` (`ticketIntegration.ts`)**:
  - Memperbaiki kegagalan pencarian lintas kolom (seperti `?search=modem/zte` atau `?q=...`) yang sebelumnya mengembalikan daftar kosong (`items: []`) saat memfilter produk Modem/ZTE dari aplikasi tiket eksternal.
  - Kueri pencarian kini dipecah menjadi token multi-pemisah (`/[\s/,|-]+/`) dan mencocokkan seluruh token terhadap `sku`, `TIPE-<id>`, `nama_produk`, `nama_tipe`, `kategori`, `catatan` produk/tipe, kode `boxKode`, serta Serial Number aktif (`item.kode_id` non-`Rusak`) yang otomatis dimuat ketika `includeSn`, `search`, atau `sku` aktif.
- **2. Sinkronisasi Migrasi, Adapter Memori, & Deduplikasi Log Simulator (`migrator.ts`, `memoryStore.ts`, `legacyMemory.ts`, `ticketIntegration.ts`)**:
  - Mendaftarkan `16_v1211_ticket_idempotency.sql` pada `MIGRATION_FILES` di `migrator.ts` dan menambahkan paritas `ticket_consumptions` beserta verifikasi `crypto.timingSafeEqual` SHA-256 di `memoryStore.ts` & `legacyMemory.ts`.
  - Mencegah duplikasi log `SIMULATOR` saat terjadi replay idempoten pada `POST /api/tickets/simulate`.
- **3. Sinkronisasi UI Simulator, Kode Galat, & Pembaruan Versi Web `v1.3.0.2` (`TicketIntegrationHub.tsx`, `version.ts`, `server.ts`, `docs/`)**:
  - Menyelaraskan seluruh panggilan UI `TicketIntegrationHub.tsx` ke kontrak `{ ok, duplicate, code, retryable }`, menambahkan dropdown SN aktif otomatis + kunci `quantity = 1` untuk varian `serial` di Simulator, badge `DUPLICATE · IDEMPOTENT` & kode error di **Live Response Inspector**, serta memperbarui contoh kode API.
  - Memperbarui label versi tampilan web (`APP_VERSION = '1.3.0.2'`), `/api/health`, `package.json`, dan seluruh dokumentasi (`docs/INTEGRASI_TIKET.md`, `docs/DATA.md`, `docs/STATUS.md`, `docs/DEPLOY.md`, `docs/CHANGELOG.md`).

---

## 🚀 [v1.3.0.1] - Peningkatan Integrasi Tiket Eksternal: Idempotensi (`ticketId`), Aturan Ketat Serial Number, Kontrak JSON Baru (`ok`, `tracking`, `duplicate`), & Kode Galat Semantik - 2026-11-29
- **1. Idempotensi Konsumsi Tiket (`16_v1211_ticket_idempotency.sql`, `ticketIntegration.ts`, `legacyMemory.ts`)**:
  - Menambahkan tabel aditif `ticket_consumptions` (zero-reset + backfill aman `INSERT IGNORE` dari `ticket_integration_logs`) beserta kunci per-`ticketId` (`withTicketLock`), `FOR UPDATE` di transaksi, dan fallback `ER_DUP_ENTRY`.
  - Pengiriman `ticketId` ganda (baik berurutan maupun paralel/`Promise.all`) mengembalikan **`HTTP 200`** dengan `"ok": true, "duplicate": true` dan ringkasan respons awal tanpa memotong stok ulang atau menulis log `CONSUME_SUCCESS` ganda.
- **2. Aturan Ketat Serial Number & Transaksi Atomik 2-Fase (`ticketIntegration.ts`, `catalogMemory.ts`)**:
  - Barang dengan mode pelacakan `serial` (`mode_stok !== 'jumlah'`) wajib dikirimkan menggunakan Serial Number fisik (`kode_id`) dengan kuantitas tepat `1`. Mengirimkan SKU varian untuk barang `serial` ditolak dengan `HTTP 400` (`SERIAL_REQUIRED`), sedangkan SN fisik dengan `quantity !== 1` ditolak dengan `HTTP 400` (`SERIAL_QUANTITY_INVALID`).
  - Memisahkan fase validasi/penguncian baris stok dan fase mutasi agar kegagalan parsial pada payload multi-item tidak pernah memotong stok baik di MariaDB maupun mode memori. Mendukung alias field `quantity` dan `qty`.
- **3. Kontrak JSON Baru, Kode Galat Semantik, & Keamanan SHA-256 Murni**:
  - Menyatukan seluruh respons `/api/tickets/*` ke format bersih `"ok": true/false`. `GET /api/tickets/stock` kini menampilkan `name`, `unit`, `available`, `tracking: "serial" | "quantity"`, `stockStatus`, `reserved`, `damaged`, dan `boxes`.
  - Seluruh galat mengembalikan `{ ok: false, code, message, retryable }` dengan HTTP status semantik (`401 INVALID_KEY`, `403 FORBIDDEN`, `404 SKU_NOT_FOUND`, `409 OUT_OF_STOCK`, `400 VALIDATION_ERROR` / `SERIAL_REQUIRED` / `SERIAL_QUANTITY_INVALID`).
  - Menghapus fallback plaintext pada otentikasi API Key dan memverifikasi digest SHA-256 secara konstan melalui `crypto.timingSafeEqual`.
- **4. UI Simulator & Dokumentasi (`TicketIntegrationHub.tsx`, `stockApi.ts`, `docs/INTEGRASI_TIKET.md`, `docs/DATA.md`)**:
  - Simulator pada **Integrasi Tiket Eksternal** otomatis memuat daftar Serial Number aktif untuk varian bertipe `serial`, mengunci kuantitas ke `1`, menampilkan penanda `DUPLICATE · IDEMPOTENT` dan kode galat pada **Live Response Inspector**, serta memperbarui contoh respons `curl` nyata di `docs/INTEGRASI_TIKET.md`.
- **5. Pendaftaran Migrasi Lengkap (`migrator.ts`)**: Mendaftarkan `15_v1210_ticket_integration_logs.sql` dan `16_v1211_ticket_idempotency.sql` pada `MIGRATION_FILES`.

---

## 🚀 [v1.2.10] - Mode Data Display & Batch Katalog 10/25/50/100, Perbaikan Integrasi Tiket Eksternal, Endpoint Cek Stok, Log Aktivitas Persisten, & Panduan API Eksternal - 2026-11-29
- **1. Mode Data Display & Batch Pagination pada Seluruh Tab Katalog (`CatalogDisplayControls.tsx`)**:
  - Menambahkan pengalih 3 mode tampilan (**Kartu**, **Tabel Padat**, **Daftar Ringkas**) dan pemilihan ukuran batch halaman **10, 25, 50, atau 100 item** (`localStorage`-persisted) di seluruh 4 tab Katalog (`Produk & Varian`, `Jelajah Kategori` untuk daftar kategori & produk, `Storage Box`, dan `Kelola & Pengaturan` Kartu 01–03).
- **2. Audit & Perbaikan Menyeluruh Integrasi Tiket Eksternal (`ticketIntegration.ts`, `15_v1210_ticket_integration_logs.sql`, `16_v1211_ticket_integration_enhancements.sql`)**:
  - Menambahkan `PATCH /api/tickets/keys/:id` (toggle `is_active`, masa berlaku `expiresAt`, dan batas `rateLimitPerMin`), `DELETE /api/tickets/keys/:id` (hapus API Key permanen), izin aksi per key (`tickets.consume`, `tickets.refund`, `inventory.read`), endpoint cek stok `GET /api/tickets/stock` (limit hingga `1000` + `?includeSn=true` untuk daftar Serial Number fisik aktif), endpoint pengembalian stok `POST /api/tickets/refund` & simulator `POST /api/tickets/simulate-refund`, serta pemilihan lokasi `boxKode` per item.
  - Menambahkan tabel idempotensi `ticket_idempotency` sehingga pengiriman ulang `ticketId` yang sama ke `/consume` atau `/refund` mengembalikan respons `200 OK` (`idempotent: true`, `alreadyProcessed: true`) tanpa memotong atau mengembalikan stok dua kali, serta pembatasan laju jendela 60 detik per API Key (`HTTP 429` + header `Retry-After` & `X-RateLimit-*`).
  - Memperbaiki pembacaan sisa stok di dalam transaksi aktif (`getStockInTx`), validasi `quantity === 1` untuk unit Serial Number fisik, serta paritas adapter memori (`legacyMemory.ts`, `catalogMemory.ts`, `stockMemory.ts`, dan kapasitas log memori hingga `5.000` entri).
- **3. Log Aktivitas Integrasi Persisten & Dokumentasi Pengembang Eksternal (`TicketIntegrationHub.tsx`, `docs/INTEGRASI_TIKET.md`)**:
  - Merekam seluruh event integrasi (`CONSUME_SUCCESS`, `CONSUME_FAILED`, `CONSUME_IDEMPOTENT`, `REFUND_SUCCESS`, `REFUND_FAILED`, `REFUND_IDEMPOTENT`, `STOCK_READ`, `API_KEY_CREATED`, `API_KEY_TOGGLED`, `API_KEY_UPDATED`, `API_KEY_DELETED`, `AUTH_FAILED`, `RATE_LIMITED`) secara persisten di `ticket_integration_logs` (`GET /api/tickets/logs`, maks `1000`) dengan filter dan paginasi langsung di tab **Log Aktivitas** fitur Integrasi Tiket.
  - Memperbarui tab **Simulasi Langsung** (mode Potong Stok vs Kembalikan Stok, pilih `boxKode`, kondisi barang, dan tombol Uji Retry Idempoten) serta tab **Dokumentasi API** dan `docs/INTEGRASI_TIKET.md` beserta contoh kode `cURL`, `JavaScript`, `Python`, dan `PHP`.

---

## 🚀 [v1.2.9] - Hapus Langsung Stok Non-SN, Rename & Penamaan Manual Tipe, Impor Multi-Tipe, Pindah Storage/Kategori/Tipe, 4-Kartu Pengaturan Katalog, & Hapus Kategori Move/Cascade - 2026-11-26
- **1. Hapus Langsung Stok Non-SN (`stok_jumlah` / Tanpa ID) Tanpa Transaksi Keluar**:
  - **Backend (`stockService.ts`, `routes/stock.ts`, `settingService.ts`, `trashService.ts`, `stockMemory.ts`)**: Menambahkan `canDeleteStokJumlah`, `deleteStokJumlah`, `canDeleteStokJumlahBulk`, `deleteStokJumlahBulk` beserta endpoint `DELETE /api/stock/quantity` dan `DELETE /api/stock/quantity/bulk` yang dilindungi konfirmasi Tier 3 (`delete_stok_jumlah`, ketik `"delete"`) dan retensi **Kotak Sampah 14 hari**. Sistem menjaga `reserved_qty` agar stok yang sedang dipesan oleh request aktif tidak ikut terhapus, dan memperbaiki urutan handler `DELETE FROM STOK_JUMLAH` pada `stockMemory.ts`.
  - **Frontend (`CatalogV2Manager.tsx`, `BoxContentModal.tsx`, `TrashModal.tsx`, `stockApi.ts`)**: Menambahkan aksi hapus parsial/penuh dan hapus massal multi-pilih untuk stok jumlah non-SN langsung dari modal rincian tipe maupun isi Box, serta pemulihan penuh dari Kotak Sampah.
- **2. Penamaan Manual & Rename Varian Tipe Sekaligus Aturan ID**:
  - **Backend & Frontend (`catalogService.ts`, `routes/catalog.ts`, `CatalogV2Manager.tsx`)**: Menghapus ketergantungan wajib atribut kategori saat membuat varian Tipe (`POST /api/catalog/types`, `CreateTipe` menerima `nama_tipe` manual langsung) dan menambahkan penyuntingan `nama_tipe` di `PUT /api/catalog/types/:id/id-rule` beserta `DELETE /api/catalog/types/:id` & `/types/bulk` (`delete_type`, terproteksi stok/request terbuka). Untuk tipe dengan `id_dikunci = 1`, perubahan aturan ID maupun rename tetap melewati konfirmasi Tier 3 `change_id_rule`.
- **3. Impor Template Multi-Tipe & Pemisahan Pola ID / SN Per Tipe**:
  - **`ImportService`, `CatalogImportModal.tsx`**: Memperbarui template Excel resmi (`Data_Barang` & `Panduan_Isi`) agar mendukung **banyak baris varian Tipe untuk 1 produk** dengan kolom `Tipe_Varian`, `Sumber_ID`, `Prefix_ID`, **`Pola_ID`**, `Kode_Box`, `Stok_Awal`, dan `Daftar_Serial_Number` tersendiri pada setiap baris tipe. Validasi regex `Pola_ID` dan penyimpanan stok/SN dieksekusi terpisah untuk masing-masing tipe.
- **4. Fitur Pindah Barang (Storage Box, Kategori Produk, & Varian Tipe)**:
  - **Pindah Kategori Produk & Varian Tipe (`CatalogService.moveProdukToCategory`, `CatalogService.moveTipeToProduk`)**: Menambahkan `POST /api/catalog/products/move` untuk memindahkan satu atau banyak produk antar kategori dan `POST /api/catalog/types/:id/move` untuk memindahkan varian tipe antar produk beserta seluruh item fisik/stoknya.
  - **Pindah Storage Box & Varian Tipe Kompatibel (`StockService.pindahUnit`, `POST /api/stock/move`)**: Memindahkan item fisik ber-ID (`per_id`, tunggal/massal) maupun stok non-SN (`jumlah`, parsial/penuh) ke Box tujuan dan/atau Tipe tujuan yang kompatibel secara atomik dengan log mutasi `TRANSFER`.
- **5. Restrukturisasi Subtab `Kelola & Pengaturan` Menjadi 4 Kartu Tab & Hapus Kategori (Pindah vs Cascade)**:
  - **Penghapusan `Atur Atribut` Tidak Sinkron & 4 Kartu Pengaturan Katalog (`CatalogManageTab.tsx`)**: Menggantikan fitur *Atur Atribut* yang desinkron dengan **4 kartu pengaturan** yang mencerminkan tab Katalog (**1. Produk & Varian**, **2. Kategori & Keanggotaan Barang**, **3. Storage Box**, **4. Impor, Label, Pola SN & Sampah**). Aksi tunggal harian (pindah kategori/tipe/storage, edit nama tipe & ID, hapus satuan) tersedia langsung di tab operasional masing-masing, sementara pengelolaan massal & keanggotaan produk ke kategori secara manual dipusatkan di `Kelola & Pengaturan`.
  - **Hapus Kategori dengan Pilihan Produk Aktif (`CatalogService.deleteJenis`, `DELETE /api/catalog/jenis/:id`)**: Jika kategori yang dihapus masih memiliki produk aktif, modal konfirmasi menawarkan pilihan **Pindahkan seluruh produk ke kategori lain** (`mode: 'move_products'`, `target_jenis_id`) atau **Hapus kategori beserta seluruh produknya** (`mode: 'cascade'`, ditolak aman oleh server bila masih terdapat stok aktif/dipesan/rusak atau request terbuka).
- **6. Verifikasi Regresi & Suite Uji Baru**:
  - Menambahkan suite pengujian `backend/src/tests/v129CatalogAndStock.test.ts` (**17/17 LULUS**) dan memverifikasi ulang seluruh suite regresi (`userLogsAndCache.test.ts` 24/24, `v128Updates.test.ts` 41/41, `catalogDeleteEditAndReturnRequest.test.ts`, `tahap2Catalog.test.ts`, `tahap3Stock.test.ts`, `tahap4CatalogView.test.ts`), `npm run lint`, serta `npm run build`.

---

## 🚀 [v1.2.8.5] - Pembaruan Otomatis Senyap Production, Anti-Cache PWA/Proxy, Pemisahan Log Aktivitas User ke Kartu Kelola User, & Kompatibilitas Start Production - 2026-11-26
Fokus rilis pemeliharaan & penyempurnaan dari pembaruan 6 jam terakhir hingga rilis terbaru:
- **1. Penghapusan Kebutuhan Hapus Cache Manual & Muat Ulang Otomatis Senyap di Build Production**:
  - **Identitas Build & Manifest Anti-Cache (`frontend/vite.config.ts`, `frontend/src/vite-env.d.ts`)**: Menambahkan generator `__APP_BUILD_ID__` unik per kompilasi beserta plugin `fieldops-build-meta` yang menghasilkan `dist/build-meta.json`; mengaktifkan Workbox `skipWaiting: true`, `clientsClaim: true`, dan `cleanupOutdatedCaches: true`; mengecualikan `/build-meta.json` dan `/api/*` di `navigateFallbackDenylist`; memperbaiki tipe boolean `devOptions.enabled: true`; serta menyelaraskan deskripsi manifest PWA ke *"data barang"*.
  - **Header HTTP Anti-Cache Ketat & `/api/health` (`backend/src/server.ts`)**: Endpoint `GET /api/health` kini mengekspos `version: '1.2.8.5'`, `buildId`, dan `builtAt` dengan header `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`. Shell SPA `index.html`, `sw.js`, `registerSW.js`, `manifest.webmanifest`, `build-meta.json`, dan `workbox-*.js` dikirim tanpa cache browser/proxy, sementara aset ber-hash `/assets/*` tetap mendapat cache `max-age=31536000, immutable`.
  - **Pembaruan Senyap Aman (`frontend/src/utils/appUpdater.ts`, `frontend/src/main.tsx`)**: Klien otomatis memeriksa pembaruan Service Worker dan membandingkan `buildId` server saat halaman dibuka, `visibilitychange`, `focus`, serta interval 5 menit. Jika versi baru terdeteksi, pembaruan dilakukan secara senyap dan halaman dimuat ulang otomatis hanya saat aman (tidak ada dialog/modal `z-50` atau input aktif yang sedang diisi pengguna) disertai penjaga anti-loop reload 30 detik di `sessionStorage`.
- **2. Pemisahan Log Aktivitas Login/Logout, Sesi, & Manajemen Akun ke Kartu Kelola User**:
  - **Isolasi Feed Inventaris (`backend/src/services/activityLogService.ts`, `backend/src/db/memoryHandlers/authMemory.ts`)**: Mendefinisikan `USER_AUTH_ACTIONS`, `USER_SESSION_ACTIONS`, `USER_ACCOUNT_ACTIONS`, dan `USER_ACTIVITY_ACTIONS` (`login`, `logout`, `cabut_sesi_otomatis`, `deteksi_token_reuse`, `cabut_seluruh_sesi_admin`, `buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `hapus_akun`). Seluruh aksi user tersebut dikecualikan secara bawaan dari `getTransactionsFeed()` (`GET /api/activities` & `GET /api/reports/weekly`) sehingga halaman **Riwayat Barang Masuk & Keluar** murni berisi mutasi barang/operasional; sekaligus menyelaraskan kueri `IN` / `NOT IN`, pencarian `LIKE`, dan pengayaan `username_pelaku` pada adapter memori `authMemory.ts`.
  - **Audit Siklus Hidup Akun & Endpoint `GET /api/auth/user-logs` (`backend/src/routes/auth.ts`)**: Melengkapi pencatatan audit non-blocking pada rute pembuatan akun (`buat_akun`), persetujuan (`setujui_akun`), penolakan (`tolak_akun`), perubahan status (`ubah_status_akun`), reset kata sandi (`reset_sandi`), dan penghapusan akun (`hapus_akun`); memperbaiki `PUT /api/auth/users/:id/features` agar mendukung properti `feature_permissions` maupun `featurePermissions` serta reset `null`; dan menambahkan endpoint `GET /api/auth/user-logs` (`requireAuth` + `requireFeature('users_manage')`, khusus **Admin** & **Developer**) dengan filter kategori (`all` | `auth` | `session` | `account`), pencarian teks, dan paginasi.
  - **Tab `Log Aktivitas User` di Kartu Kelola User (`frontend/src/components/users/UserActivityLogsTab.tsx`, `UserRoleSwitcher.tsx`, `api.ts`)**: Menyajikan riwayat login/logout, keamanan sesi, dan manajemen akun langsung di dalam kartu **Kelola User** lengkap dengan filter kategori, kotak pencarian, timestamp WIB (`tabular-nums`), lencana status semantik, skeleton loading, serta status kosong/galat.
- **3. Kompatibilitas Perintah Start Production Cross-Platform & Verifikasi Regresi (`package.json`, `userLogsAndCache.test.ts`)**:
  - Memperbarui skrip `"start"` di `package.json` menjadi `cross-env NODE_ENV=production tsx backend/src/server.ts` agar berjalan seragam di Windows dan Linux/Docker.
  - Menambahkan suite pengujian `backend/src/tests/userLogsAndCache.test.ts` (**24/24 LULUS**) bersama verifikasi ulang `v128Updates.test.ts` (**41/41 LULUS**), `npm run lint`, dan `npm run build`.

---

## 🚀 [v1.2.8] - Login-Only & Tutup Registrasi Publik, Peleburan Role Admin, Izin Fitur Slider ON/OFF (Developer), Dual WA Gateway, Hapus Massal + Konfirmasi "delete", Impor Excel/Google Sheet, & Istilah "Data Barang" - 2026-11-24
- **1. Layar Login Khusus Masuk (Tutup Pendaftaran Publik)**:
  - Menghapus tab dan tautan pendaftaran mandiri dari `LoginScreen.tsx` sehingga halaman masuk hanya melayani **Login** dan **Lupa Kata Sandi / Reset**.
  - Mengunci endpoint `POST /api/auth/register` dengan respons `HTTP 403 Forbidden` (pendaftaran mandiri ditutup; akun baru hanya dibuat oleh **Developer** / **Admin** dari panel web atau CLI server `npm run setup:admin`).
- **2. Peleburan Peran `admin` & `warehouse_admin` Menjadi 1 Peran `admin` (`14_v128_rbac_wa2_and_features.sql`, `permissions.ts`)**:
  - Konsolidasi peran menjadi 3 peran kanonis: **`developer`**, **`admin`** (melebur `admin` + `warehouse_admin` + `supervisor`), dan **`technician`**. Nilai legacy `warehouse_admin`/`supervisor`/`superadmin` tetap dinormalisasi otomatis untuk kompatibilitas mundur.
  - Peran `admin` dibekali wewenang operasional harian bawaan (Gudang, Request, Katalog & Impor, Kelola User khusus `admin`/`technician`, WA Alert 4 slot penerima & ambang tanpa gateway, Pola SN, Laporan/Riwayat).
  - Pembatasan ketat akun: `Admin` hanya dapat membuat, menyetujui, menonaktifkan, mereset kata sandi, dan menghapus akun berlevel **`admin`** atau **`technician`** (`HTTP 403` jika menyentuh akun `developer`).
- **3. Manajemen Akses Fitur Per Akun via Slider ON/OFF (Khusus `developer`)**:
  - Menambahkan kolom `users.feature_permissions` (JSON override atas `FEATURE_CATALOG`), endpoint `PUT /api/auth/users/:id/features` (khusus `developer`), serta penegakan runtime `requireFeature()` pada rute REST dan `isFeatureEnabled(user, key)` di frontend.
  - Di tab **Setting → Manajemen Pengguna**, role `Developer` memiliki tombol **Atur Fitur** untuk menyalakan/mematikan akses modul per akun non-developer menggunakan saklar slider ON/OFF murni (`w-11 h-6`) serta tombol **Reset ke Bawaan Peran**.
- **4. Dual WhatsApp Gateway dengan Slider ON/OFF (Khusus `developer`)**:
  - Menambahkan dukungan **2 WhatsApp Gateway** (`gateway1` & `gateway2` beserta `gatewayMode`: `failover` | `primary_only` | `broadcast_both`) pada `wa_config.gateways_json` & `wa_config.gateway_mode`, masing-masing dengan nama, API URL, API Token ter-mask, dan **slider ON/OFF**.
  - Akses konfigurasi & uji gateway (`POST /api/whatsapp/test-gateway`) dikunci **hanya untuk role `developer`**; role `admin` tetap dapat mengelola 4 slot penerima bersaklar ON/OFF, jam aktif, cooldown, dan ambang stok tanpa pernah menerima URL/token gateway (`HTTP 403` jika mencoba mengubah gateway).
- **5. Hapus Massal (Multi-Pilih) & Konfirmasi Ketik `"delete"` di 5 Target Katalog/Stok**:
  - Menyederhanakan konfirmasi penghapusan Tingkat 3 pada `ConfirmDeleteModal.tsx` & `ConfirmationService`: pengguna cukup mengetik kata **`delete`** (tidak lagi harus mengetik nama kategori/produk/box yang panjang).
  - Menambahkan pemilihan multi-baris (*Pilih Semua* + checkbox + tombol *Hapus Terpilih*) dan endpoint massal atomik dengan proteksi stok/request terbuka untuk ke-5 target: **Produk** (`DELETE /api/catalog/products/bulk`), **Kategori** (`DELETE /api/catalog/jenis/bulk`), **Atribut** (`DELETE /api/catalog/attributes/bulk`), **Storage Box** (`DELETE /api/boxes/bulk`), dan **Item Fisik Ber-ID** (`DELETE /api/stock/items/:id` & `DELETE /api/stock/items/bulk`).
- **6. Impor Data Katalog, Box, & Stok Awal dari Excel (`.xlsx`/`.csv`) atau Google Spreadsheet Publik**:
  - Menambahkan `ImportService` dan rute `/api/import/*` (`GET /template`, `POST /preview`, `POST /commit`) bersama modal `CatalogImportModal.tsx`.
  - Mendukung pengunduhan **Template Excel Resmi** (sheet `Data_Barang` & `Panduan_Isi`), unggah file `.xlsx`/`.csv` atau tempel tautan **Google Spreadsheet publik**, pratinjau validasi baris demi baris (*mode tambah stok* atau *lewati yang sudah ada*), serta eksekusi impor atomik untuk membuat Kategori, Produk, Varian Tipe, Storage Box baru, dan saldo stok awal (termasuk daftar Serial Number).
- **7. Penyelarasan Istilah `"Suku Cadang"` → `"Data Barang"`**:
  - Mengganti seluruh label antarmuka, kolom laporan ExcelJS, ringkasan Dashboard, Riwayat Transaksi, Integrasi Tiket, dan modal operasional dari *"Suku Cadang"* menjadi **"Data Barang"**.

---

## 🚀 [v1.2.7] - Pengajuan Pembelian Barang, WA 4 Slot ON/OFF, Auto-Refresh 5 Menit, Lembar Pengesahan Dinamis, & MariaDB Strict Auth - 2026-11-23
- **1. Request Pengajuan Pembelian Barang (`request_type = 'beli'`) & Notifikasi WA Selektif**:
  - **Opsi Baru `Ajukan Pembelian` (`13_purchase_wa4_and_report_config.sql`, `TechnicianRequestsView.tsx`, `requestService.ts`)**: Menambahkan jenis permohonan ke-3 di samping `Ambil Barang` (`ambil`) dan `Kembalikan` (`kembalikan`). Pengguna dapat memilih barang/varian dari katalog maupun mengetik nama barang baru non-katalog (`tipe_id = NULL`), mengisi **Jumlah**, **Estimasi Harga (Rp)** opsional, serta **Alasan Pengajuan**.
  - **Persetujuan Pengadaan Tanpa Memotong Stok**: Admin dan Admin Gudang dapat menyetujui (*Setujui Pembelian*) tanpa memotong atau mereservasi stok fisik gudang, dan menandainya selesai (`Sudah Dibeli`, `return_condition = 'Dibeli'`) setelah pengadaan tuntas; jalur `pickup` gudang dikunci agar tidak memproses pengajuan pembelian.
  - **Notifikasi WhatsApp Selektif (`notificationService.ts`)**: Pengiriman notifikasi WhatsApp otomatis (`notifyPurchaseRequest`) kini **hanya** dipicu pada pengajuan pembelian barang (`beli`). Permohonan **Ambil Barang** (`ambil` maupun paket tas) dan **Kembalikan** tidak lagi mengirim notifikasi ke WhatsApp.
- **2. Batas 4 Slot Penerima WhatsApp + Saklar ON/OFF Individual (`WaConfigTab.tsx`, `whatsappAlertService.ts`, `whatsappService.ts`)**:
  - Mengganti daftar penerima bebas menjadi tepat **4 slot terstruktur** (`Slot 1..4`, disimpan di kolom baru `wa_config.recipient_slots_json`) dengan label keterangan, nomor HP/ID grup, tombol bersihkan cepat, proteksi nomor duplikat, serta **saklar ON/OFF individual** per slot.
  - Hanya slot bersaklar **ON** yang disinkronkan ke daftar penerima aktif (`recipients` / `getTargetPhoneNumbers()`); bila keempat slot bersaklar **OFF**, sistem mengembalikan daftar kosong tanpa fallback ke `.env`.
- **3. Auto-Refresh Senyap Setiap 5 Menit (`InventoryContext.tsx`)**:
  - Menambahkan sinkronisasi latar belakang otomatis setiap 5 menit (`300.000 ms`) secara senyap (tanpa *loading spinner* pengganggu maupun toast error) yang sadar visibilitas tab (`visibilitychange`), sehingga tab yang sempat tidak aktif langsung diperbarui saat dibuka kembali jika sudah melewati interval 5 menit.
- **4. Lembar Pengesahan Produksi Dinamis (`GET/PUT /api/reports/approval-config`, `WeeklyReport.tsx`, `PrintReportModal.tsx`, `PrintDocumentModal.tsx`)**:
  - Tata letak cetak A4 pada versi production dan development dipastikan identik.
  - Kop Surat (*Nama Perusahaan, Divisi, Alamat*) serta 3 kolom penandatangan (*Dibuat Oleh, Diperiksa Oleh, Disetujui Oleh*) kini dibaca secara dinamis dari `pengaturan.REPORT_APPROVAL_CONFIG`, dapat disesuaikan langsung melalui panel editor **Sesuaikan Kop & Penandatangan** (termasuk saklar *Gunakan nama akun login* per penandatangan) dan disimpan permanen oleh pengelola.
- **5. Perbaikan Autentikasi & Sesi MariaDB Strict Mode serta Diagnostik Tes Login (`setup:test-login`)**:
  - **Format `TIMESTAMP` UTC SQL & Sanitasi IP Proxy (`authService.ts`, `sessionService.ts`, `activityLogService.ts`, `confirmationService.ts`, `trashService.ts`, `dataConsolidationService.ts`, `authMemory.ts`, `timezone.ts`)**: Memperbaiki kegagalan autentikasi HTTP 500 saat login ke MariaDB dengan mengganti string ISO `'...Z'` dan objek `Date` mentah menjadi format SQL UTC ketat `YYYY-MM-DD HH:mm:ss` (`toMysqlUtcSeconds`) di seluruh kolom `TIMESTAMP` (`sessions.expires_at`, `sesi.kedaluwarsa_mutlak`, `transaksi.waktu`, `token_konfirmasi.expires_at`, `sampah_hapus.purge_setelah`) serta membaca ulang secara konsisten dengan `parseToDate`; mengekstrak & memangkas header `x-forwarded-for` Cloudflare Tunnel agar selalu muat di kolom `VARCHAR(45)` (`sanitizeClientIp`); dan membungkus pencatatan log login agar tidak menggagalkan otentikasi bila ledger `transaksi` mengalami kendala.
  - **Atribut Cookie Adaptif & Konsistensi `setup:admin` (`routes/auth.ts`, `setupAdmin.ts`, `database.ts`)**: Atribut `; Secure` pada cookie sesi kini hanya dipasang pada permintaan HTTPS aktual (`req.secure` / `x-forwarded-proto: https`) agar login via HTTP lokal/LAN maupun HTTPS Cloudflare Tunnel berjalan mulus; skrip `setup:admin` diselaraskan menggunakan `parseCliArgs()`, trimming sandi konsisten, dan verifikasi hash pasca-simpan; serta penambahan penanda `Strict TIMESTAMP SQL Compat` pada log koneksi MariaDB.
  - **Diagnostik Tes Login Akun CLI & Web (`setup:test-login`, `/api/setup/test-login`, `SystemCheckPanel.tsx`)**: Menambahkan alat uji diagnostik login 6 tahap (Runtime DB → Lookup `users` → Status `ACTIVE` → Verifikasi PBKDF2 → Probe tulis/cleanup tabel `sessions` & `sesi` → Kesiapan `transaksi`) di terminal dan tab **Setting** tanpa membocorkan hash/salt.

---

## 🚀 [v1.2.6] - Unifikasi Model Data Tunggal, Alur Output & Request Teknisi, Akuntabilitas Audit, & Zona Waktu UTC/WIB - 2026-11-15
- **1. Unifikasi Satu Model Data Kanonik (Penghapusan Pemisahan v1/v2)**:
  - Menghapus seluruh endpoint, service, repository, modal, dan data dummy v1 (`/api/inventory`, `/api/transactions`, `inventoryService`, `transactionService`, `legacyMigrationService`, `mockData.ts`, `ItemFormModal`, `ItemDetailModal`, `CategoryManager`) serta meniadakan label `v1`/`v2` dari UI.
  - Seluruh menu (Dashboard, Katalog, Input Barang Masuk, Output Barang Keluar, Request Teknisi, Riwayat Transaksi, & Laporan Mingguan) membaca satu sumber kebenaran kanonik (`jenis` → `produk` → `tipe` → `item` / `stok_jumlah` → `transaksi` & `transaksi_detail` → `request`).
  - Setiap mutasi otomatis menyinkronkan `InventoryContext.refreshData()` tanpa perlu muat ulang manual.
- **2. Alur Input, Ekstraksi Ketat `SCAN_SN`, & Output Keranjang Keluar**:
  - **Input (`StockInputModal`) & Koreksi Aturan ID**: Validasi regex `SCAN_SN` per token hasil pemindaian foto/kamera tanpa pernah fallback ke MAC/D-SN/raw scan, kolom interaktif **Uji Regex**, teks bantuan pola `^ZTEGD[0-9A-Fa-f]{7}$`, peringatan bila pola dikosongkan, serta perbaikan tampilan kondisional pada modal Koreksi Aturan ID.
  - **Output (`StockInOutModal`)**: Pencarian terpadu (debounce 300ms) berdasarkan SN/produk/tipe/box, integrasi scanner bersama, proteksi item berkondisi `Rusak` dan item reservasi `dipesan`, dukungan **Keranjang Keluar** multi-item, serta pembatasan jumlah `TANPA_ID` sesuai stok tersedia.
- **3. Akuntabilitas Pelaku (`actor_id`) vs Pencatat (`recorded_by_id`) & Ledger Koreksi Append-Only**:
  - Pemisahan kolom `actor_id`/`actor_nama`, `recorded_by_id`/`recorded_by_nama`, `is_on_behalf`, dan `on_behalf_reason` (wajib minimal 3 karakter, khusus `developer`/`admin`/`warehouse_admin` via `GET /api/auth/actors`).
  - Validasi waktu kejadian (`occurred_at`): dilarang di masa depan; batas maksimal 7 hari ke belakang untuk `warehouse_admin` dan bebas untuk `admin`/`developer`.
  - Fitur **Catat Koreksi Audit** pada `TransactionHistory.tsx` (`POST /api/activities/:id/correct`) secara append-only (`correction_of_id`) tanpa pernah mengubah/menghapus log transaksi historis.
- **4. Siklus Request Teknisi Terintegrasi & *"Barang di Tangan Teknisi"***:
  - Migrasi `12_unify_single_model_and_wib.sql`: memperluas siklus request menjadi `diajukan` → `disetujui` (reservasi `'dipesan'` / `reserved_qty`) → `diambil` (`'keluar'`, `taken_at`, via `POST /api/requests/:id/pickup`) → `dikembalikan` (`'aktif'` + kondisi barang, wajib untuk `Alat`, via `POST /api/requests/:id/return`) | `ditolak` | `dibatalkan` (melepas reservasi).
  - Menambahkan endpoint `GET /api/requests/held`, `GET /api/requests/open-for-actor/:actorId`, dan `GET /api/requests/:id/timeline`, serta integrasi 1-klik **"Hubungkan ke Request"** pada pencatatan Output atas nama teknisi.
- **5. Kebijakan Zona Waktu Ketat (Simpan UTC ↔ Tampilkan & Laporkan WIB / `Asia/Jakarta`)**:
  - Utilitas terpadu `timezone.ts` di backend dan frontend: penyimpanan UTC penuh (`process.env.TZ = 'UTC'`), tampilan konsisten `DD/MM/YYYY HH:mm WIB`, dan perhitungan Laporan Mingguan tepat pada rentang **Senin 00:00:00.000 WIB – Minggu 23:59:59.999 WIB** (`GET /api/reports/weekly`).
  - Ekspor Excel (`excelExporter.ts`) menyematkan serial tanggal wall-clock WIB (`dd/mm/yyyy hh:mm`) dengan kolom `Waktu Kejadian (WIB)` dan sanitasi **CWE-1236** penuh (`sanitizeFormulaInput()`).
  - Menambahkan panel verifikasi jam server (`GET /api/reports/debug-clock`) di `WeeklyReport.tsx` dan membersihkan seluruh tanggal hardcoded `2026`.
- **6. Pemangkasan Memory Adapter & Pengujian Kanonik**:
  - Pembaruan `stockMemory.ts` (matching `SJ.TIPE_ID`, `COALESCE(reserved_qty, 0) - ?`, literal `R.STATUS = 'DIAMBIL'`, dan `WHERE TIPE_ID = ? AND STATUS = 'DIPESAN'`) serta `legacyMemory.ts`.
  - Verifikasi suite `canonicalSystem.test.ts` (19/19 LULUS), `tahap6Requests.test.ts` (17/17 LULUS), `scanSnExtraction.test.ts` (6/6 LULUS), `tahap2Catalog.test.ts` (13/13), `tahap3Stock.test.ts` (17/17), `tahap4CatalogView.test.ts` (14/14), `tahap5ArchiveRestore.test.ts` (15/15), `v125Paket3Tools.test.ts` (24/24), dan `testReportsAndChecklists.ts` (LULUS).
- **7. Kontrol Hapus & Ubah Katalog, Perbaikan Buka Isi Box, serta Alur Request "Kembalikan"**:
  - **Hapus Terproteksi Data Aktif (Kategori, Produk, Storage Box, Atribut)**: Menambahkan tombol & endpoint hapus (`DELETE /api/catalog/jenis/:id`, `/api/catalog/attributes/:id`, `/api/catalog/products/:id`, `/api/boxes/:id`) yang menolak penghapusan jika masih ada isi stok aktif/dipesan, request terbuka, produk aktif, atau pemakaian oleh varian tipe aktif. Kategori/Produk/Box kosong dipindahkan ke Kotak Sampah 14 hari dengan konfirmasi Tingkat 3 melalui modal in-app (`ConfirmDeleteModal.tsx`).
  - **Modifikasi Kategori & Atribut di Subtab Kelola**: Menambahkan aksi **Ubah** pada Kategori (`PUT /api/catalog/jenis/:id`) dan Atribut (`PUT /api/catalog/attributes/:id`), termasuk pengelolaan opsi dropdown (`pilihan`) dengan proteksi agar `tipe_isian` maupun opsi yang sedang dipakai varian aktif tidak berubah/terhapus sembarangan.
  - **Perbaikan Buka Isi Box (`BoxContentModal.tsx`)**: Memperbaiki crash layar blank (*React Rules of Hooks* — pemanggilan `useEffect` setelah `return null`), menambahkan penangan error muat & muat ulang otomatis, serta beralih ke `catalogApi.updateItemCondition`.
  - **Form Request "Ambil" vs "Kembalikan" & 3 Kondisi Terpetakan (`TechnicianRequestsView.tsx` & `requestService.ts`)**: Menambahkan opsi **Kembalikan** pada form pembuatan request dengan pemilih barang yang sedang dibawa (`diambil`), pencegahan duplikasi pengajuan, box tujuan pengembalian, serta 3 opsi kondisi (**Belum Terpakai** → `Baru`, **Normal** → `Baik`, **Rusak** → `Rusak`). Pengelola gudang memverifikasi penerimaan lewat tombol **Verifikasi & Terima** yang memulihkan stok dan menutup request pengembalian beserta request pengambilan asal sebagai `dikembalikan`, tanpa perubahan skema MariaDB serta mengganti `window.prompt` penolakan menjadi modal in-app.
- **8. Multi-Tas Kerja Lapangan & Status "Selesai (Terpakai Pelanggan)"**:
  - **Multi-Tas Kerja Kantor (`bagService.ts`, `/api/checklists/bags`, `FieldTripChecklistModal.tsx`)**: Mendukung pembuatan, pengubahan, dan penghapusan beberapa paket **Tas Kerja** kantor dari satu sumber Katalog menggunakan tabel `checklists` (`inspection_type = 'BAG_TEMPLATE'`) tanpa mengubah skema MariaDB, terhubung ke subtab inspeksi harian.
  - **Pilih Satuan vs Paket Tas di Request (`POST /api/requests/bag`, `TechnicianRequestsView.tsx`)**: Pada form pengambilan request, pengguna dapat memilih **Alat / Barang Satuan** atau **Pilih Paket Tas** untuk mengajukan seluruh alat di dalam tas sekaligus lengkap dengan validasi stok live sebelum pengiriman dan penanda `[Tas: <Nama Tas>]`.
  - **Status `Selesai (Terpakai Pelanggan)` Khusus Barang Habis Pakai (`POST /api/requests/:id/complete`, `requestService.ts`)**: Baik teknisi pemilik maupun pengelola gudang dapat menandai barang habis pakai (modem/material) yang sedang dipegang (`diambil`) sebagai `selesai` dengan pengisian wajib **Nama / ID Pelanggan** dan **Catatan Pemasangan**; barang kategori `Alat` tetap dikunci wajib kembali (`dikembalikan`), dan log dicatat pada timeline request & `ActivityLog` (`selesai_request`).
- **9. Tab Setting Terpadu, Suite Skrip Setup CLI Interaktif, & Akses Selektif Admin Gudang**:
  - **Suite Skrip Setup & Diagnostik CLI (`backend/src/scripts/setup*.ts`, `package.json`)**: Menambahkan `npm run setup:db`, `npm run setup:tunnel`, `npm run setup:wa`, `npm run setup:check`, dan `npm run setup:help` / `setup:list` (mendukung mode interaktif & flag non-interaktif) sejajar dengan `npm run setup:admin`.
  - **Backend `SystemSetupService` & Route `/api/setup/*`**: Mengelola penyimpanan aman variabel `.env` lokal (anti-injeksi CRLF/null-byte + *secret masking*), reload pool koneksi MariaDB tanpa restart proses, validasi/decode token Cloudflare Tunnel & uji URL publik `/api/health`, sinkronisasi WhatsApp Fonnte ke `.env` + `wa_config`, serta diagnostik live 5 lapis sistem.
  - **Tab Setting Web (`SettingsHub.tsx`, `SystemCheckPanel.tsx`, `DatabaseSetupPanel.tsx`, `TunnelSetupPanel.tsx`)**: Mengonsolidasikan kartu **Status & Cek Sistem**, **Koneksi Database MariaDB**, **Cloudflare Tunnel**, **Notifikasi WhatsApp Alert**, **Manajemen Pengguna**, **Pengaturan Pola SN**, **Database, Backup & Sampah**, **Laporan Keamanan & Audit**, serta **Integrasi Tiket Eksternal** dalam tampilan penuh inline dengan tombol Kembali. Menu dropdown **Tools** dirapikan khusus untuk alat operasional harian (*Akses HP & QR Code*, *Ekspor Katalog Excel*, *Cetak Label Batch A4*).
  - **Akses Selektif `warehouse_admin` & Dokumentasi Skrip (`docs/SKRIP_CLI.md`)**: Memberikan akses tab **Setting** terbatas untuk `warehouse_admin` khusus kartu **Notifikasi WhatsApp Alert** (penerima/ambang/log tanpa token Fonnte) dan **Pengaturan Pola Serial Number (SN)** (`POST/PUT/DELETE /api/sn-patterns` diperbarui di backend), serta menambahkan panduan lengkap seluruh skrip NPM & CLI di `docs/SKRIP_CLI.md`.
  - **Perbaikan Migrasi Tabel `request`, Sinkronisasi Skrip `backend/`, & Resolusi `.env` Berjenjang**: Memperbaiki mismatch foreign key `request.tipe_id` pada `07_v2_request_schema.sql` menjadi `INT UNSIGNED NOT NULL` (sesuai `tipe.id`) beserta indeks idempoten di `07`/`12` untuk menghilangkan galat MariaDB `errno: 150`; menyinkronkan seluruh perintah `setup:*`, `sampah`, dan `test:backup` ke `backend/package.json` serta mengganti path `process.cwd()` ke `PROJECT_ROOT_DIR`; dan menetapkan `.env` root sebagai berkas konfigurasi utama/tulis dengan fallback baca otomatis ke `backend/.env`.

---

## 🔧 [v1.2.5.3-refactor] - Refaktor Prinsip SOLID, Modularisasi & Type Safety
- **1. Klien HTTP Terpusat & Perbaikan Kontrak WA Alert**: Menambahkan `httpClient.ts` (`requestJson` dengan penanganan `res.ok`, `credentials: 'include'`, dan `getErrorMessage`) pada `api.ts`, `catalogApi.ts`, `stockApi.ts`, serta `whatsappService.ts`; memisahkan `getInternalConfig()` dari `getConfig()` yang disanitasi di `whatsappAlertService.ts`, menginjeksikan `WhatsAppProvider`, dan memperbaiki kueri tabel `item`/`stok_jumlah`.
- **2. Pemecahan Internal `database.ts`**: Memisahkan `memoryStore.ts`, `migrator.ts`, `memorySeed.ts`, dan handler memori terpisah (`legacyMemory`, `authMemory`, `catalogMemory`, `stockMemory`) di balik fasad `database.ts` yang kompatibel mundur.
- **3. Konsolidasi Logika Transaksi & Katalog**: Menyatukan `syncLegacyItemStock` dan `recordStockTransaction` di `transactionService.ts` / `ticketIntegration.ts`, serta mengekstrak helper status & ambang berjenjang pada `catalogService.ts`.
- **4. Pemusatan RBAC, Pemisahan `ToastContext`, Hook Scanner & Modularisasi UI**:
  - Menambahkan helper peran terpusat di `backend/src/utils/permissions.ts` dan `frontend/src/utils/permissions.ts`.
  - Mengekstrak `ToastContext.tsx` dari `InventoryContext.tsx`.
  - Mengekstrak `useBarcodeScanner.ts` untuk `StockInOutModal.tsx` dan `StockInputModal.tsx`.
  - Memecah `Navbar.tsx` (`ThemeSelector.tsx`), `WhatsAppConfigModal.tsx` (`whatsapp/*.tsx`), dan `UserRoleSwitcher.tsx` (`users/*.tsx`).
- **5. Pembersihan Kode Mati, Type Safety & Penghapusan `alert()`**: Menghapus kode mati brute-force di `authService.ts`, mengganti tipe `any` dan `catch (err: any)` di `activityLogService.ts`, `sessionService.ts`, `stockService.ts`, `auth.ts`, serta `TicketIntegrationHub.tsx` (mengganti `alert()` dengan `useToast()` dan integrasi endpoint `/api/tickets/keys`).

---

## 🚀 [v1.2.5.3] - Restrukturisasi Sub-tab Katalog, Agregasi Status WhatsApp Alert & Audit Trail Terpadu - 2026-11-10
- **1. Pencatatan Transaksi Terpadu**: Fungsi sentral `recordStockTransaction` di `transactionService.ts` memastikan setiap mutasi stok (masuk, keluar, alokasi tiket) menyimpan snapshot lengkap (`nama_barang`, `sku`, `satuan`, `tipe_id`, `tipe_mutasi`, `alasan`) tanpa ketergantungan wajib pada tabel lama `items`.
- **2. Pelepasan Foreign Key `item_id`**: Menghapus kekakuan relasi kunci asing `transactions.item_id` ke tabel `items` via migrasi `11_drop_transactions_item_id_fk.sql` sehingga transaksi v2 berbasis varian dan tipe dapat dicatat mulus.
- **3. Migrasi & Transisi Data Lama**: Seluruh item lawas dimigrasikan ke katalog v2 via `legacyMigrationService.ts`, dan antarmuka legacy "Inventori Stok Fisik" sepenuhnya dilepas untuk menyatukan pengalaman pengguna.
- **4. Satukan API Baca & Agregasi Status WhatsApp**: Endpoint `/api/catalog/products-v2` mengembalikan seluruh produk beserta varian, stok fisik aktif, dan status stok teragregasi (`aman`, `menipis`, `habis`) yang dihitung berjenjang sesuai ambang alert WhatsApp (`tipe > produk > global`).
- **5. Standarisasi Istilah & Perbaikan Chip Kategori**: Seluruh label antarmuka distandarisasi menggunakan istilah **Kategori** (menggantikan "Jenis"), dan hitungan chip kategori diperbaiki konsistensi propertinya (`(item.category_id || item.categoryId)`).
- **6. 4 Sub-tab Baru Menu Katalog**:
  - **Produk**: Kartu status klik-filter (Semua, Aman, Menipis, Habis), bilah pencarian, filter kategori, dan kartu produk bertingkat dengan detail varian.
  - **Kategori (Jelajah Shopee)**: Tampilan visual ramah sentuhan berbasis kartu folder kategori, ringkasan stok, dan tombol cepat "Pakai untuk Tiket" (default untuk peran teknisi).
  - **Storage Box**: Tampilan kartu box penyimpanan, isi suku cadang fisik, dan pencetakan QR box.
  - **Kelola**: Manajemen definisi kategori, atribut dinamis, aturan format Serial Number, pemulihan arsip JSON, dan kotak sampah (khusus peran admin, warehouse, dan developer; disembunyikan untuk teknisi).
- **7. Modularisasi Komponen Katalog**: Pemecahan berkas besar `CatalogV2Manager.tsx` menjadi subkomponen terisolasi (`CatalogSummaryCards.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `CatalogManageTab.tsx`).
- **8. Riwayat Masuk/Keluar Murni Audit Trail**: `TransactionHistory.tsx` dispesialisasikan sebagai riwayat audit terlindung dengan integrasi ekspor Excel aman (`sanitizeFormulaInput`).
- **9. Sinkronisasi Versi**: Pembaruan menyeluruh nomor versi ke `v1.2.5.3` pada `version.ts`, `package.json`, dan footer.
- **10. Pembersihan File Usang**: Audit dan penghapusan duplikat berkas panduan markdown di `public/assets/aistudio/` serta file dokumentasi kadaluarsa di root workspace.

---
- **Eliminasi Bug Halaman A4 Berlebih**: Memperbaiki bug di mana pencetakan 1 atau 2 label menghasilkan 2 lembar cetak A4 alih-alih 1 lembar.
- **Standarisasi Dimensi Lembar**: Lembar cetak (`.print-sheet`) dikunci pada ukuran presisi A4 `210mm × 296mm` (disisakan margin toleransi 1mm dari 297mm dengan `box-sizing: border-box` dan `overflow: hidden`) guna mencegah browser Chromium/Edge meluapkan halaman ke lembar ekstra.
- **Implementasi Slot Kosong (`.label-slot-empty`)**: Menyediakan elemen penampung slot kosong berdimensi tetap (`190mm × 89mm`) dengan `visibility: hidden` pada lembar yang tidak terisi penuh (layout 1 atau 2 label), menjamin stabilitas DOM dan layouting cetak.
- **Titik Petunjuk Potong Presisi**: Posisi titik potong (celah 195 × 94 mm) dihitung dari ukuran label tetap dan jarak celah antar label (bukan dari jumlah label terisi), dengan nilai Y maksimum 289.5 mm yang berada di dalam area batas 296 mm.
- **Isolasi `@media print` & Normalisasi `@page`**: Memperbaiki konflik `@page` margin di `frontend/src/index.css` menjadi `margin: 0` dan mengisolasi modal wrapper serta elemen latar belakang agar tidak tercetak.
- **Sinkronisasi Dokumen Referensi**: Menjadikan `FIX_PRINT_LABEL.md` dan `docs/v1.2.0/cetak_label.html` sebagai dokumen acuan resmi implementasi cetak label presisi.

---

## 🚀 [v1.2.5] - Paket 7: Branding Logo Baru & Kotak Logo Top Navigation - 2026-11-08
- **Model Baru Top Navigation (Sisi Kiri)**: Menggantikan logo kecil lama dengan satu blok klik terpadu yang memuat **[Kotak Logo] + Teks "FieldOps IT" (Tebal) + Ikon Panah Dropdown Chevron Abu-abu**.
- **Desain Kotak Logo**: Persegi bersudut membulat (`rounded-xl`) dengan latar terang (`bg-white` / `dark:bg-slate-100`) berborder halus sehingga logo kubus terlihat jernih dan kontras di mode tema terang maupun tema gelap.
- **Responsif Layar Sempit (HP)**: Teks "FieldOps IT" disembunyikan secara otomatis di layar kecil (`hidden sm:inline-block`), sedangkan kotak logo dan panah chevron tetap tampil presisi.
- **Konsistensi Branding di Seluruh Aplikasi**:
  - Favicon dan shortcut icon di `frontend/index.html` menggunakan `/logo.png`.
  - Apple Touch Icon (`/apple-touch-icon.png`, 180x180 px) dengan latar solid.
  - PWA Icons (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`) dengan latar solid non-transparan dan ukuran sangat efisien (~162 KB total, jauh di bawah batas cache PWA 5 MB).
  - Halaman Login (`LoginScreen.tsx`) dengan kotak logo hero berlatar terang.
  - Modal Manajemen Akun/Peran (`UserRoleSwitcher.tsx`) dengan kotak logo berlatar terang.
  - Template Cetak Laporan Resmi A4 (`PrintReportModal.tsx`) menggunakan `/logo.webp` pada Kop Surat resmi.
  - Template Cetak Label QR A4 190x89 mm (`BatchLabelPrintModal.tsx`) menggunakan `/logo.png` pada header kartu.
  - Footer aplikasi (`App.tsx`) dengan kotak logo dan teks tebal "FieldOps IT".
- **Pengujian Otomatis**: Lulus 6/6 pengujian di `backend/src/tests/v125Paket7Branding.test.ts`.

---

## 🚀 [v1.2.5] - Paket 6: WA Alert Otomatis (Fonnte) & Ambang Berjenjang 15 Menit - 2026-11-08
- **Akses Role & Proteksi Read-Only**: Menu WA Alert di modal Tools dapat diakses oleh seluruh peran (`developer`, `admin`, `warehouse_admin`, `technician`). Peran teknisi dilindungi secara ketat dengan status *read-only* (hanya melihat riwayat log); pengubahan konfigurasi, pengubahan ambang, dan pengiriman alert ditolak dengan status HTTP 403 Forbidden di backend.
- **3 Jenis Pesan Otomatis (Tanpa Teks Bebas)**: Peringatan Stok Habis (0 unit), Stok Menipis (stok $\le$ ambang menipis), dan Peringatan Dini (khusus produk/tipe di daftar pantauan/watchlist dengan stok $\le$ ambang dini).
- **Pengecualian Stok Rusak**: Item fisik berkondisi `Rusak` tidak dihitung sebagai stok yang tersedia dalam seluruh proses evaluasi ambang batas alert.
- **Ambang Berjenjang (*Hierarchical Thresholds*)**: Resolusi ambang otomatis dengan prioritas bertingkat: **tipe > produk > global**. Antarmuka dan API menampilkan nilai ambang berlaku secara transparan beserta label asal sumbernya (`dari tipe`, `dari produk`, `dari global`).
- **Daftar Pantauan (*Watchlist*)**: Pengguna dapat menambahkan tipe atau produk ke dalam daftar pantauan khusus dengan ambang batas dini masing-masing.
- **Batas Jeda 15 Menit di Backend & Penggabungan Konsolidasi**: Jeda pengiriman (*cooldown*) minimal 1 menit, default 15 menit, dan dilarang disetel 0 menit. Peringatan yang terjadi dalam rentang jeda ditahan di antrean dan dikonsolidasi menjadi satu pesan ringkasan lengkap. Tombol pesan uji (*test message*) juga mematuhi jeda 15 menit.
- **Anti-Duplikat Berbasis Status**: Barang dengan status alert yang sama tidak dikirimkan berulang kali; status direset saat stok naik di atas ambang batas (`NORMAL`).
- **Sanitasi & Deduplikasi Penerima**: Mendukung grup WhatsApp (`...-group` atau `...@g.us`) dan nomor telepon individual; nomor duplikat otomatis dibersihkan sehingga hanya dikirim satu kali.
- **Ekstensibilitas Estimasi Sisa Hari**: Metode penentuan estimasi hari sisa pakai (`estimateDaysRemaining`) dirancang ekstensibel tanpa mengubah skema tabel.
- **Pengujian Otomatis**: Lulus 13/13 pengujian di `backend/src/tests/v125Paket6WaAlert.test.ts`.

---

## 🚀 [v1.2.5] - Paket 5: Kamera dan Laporan Cetak - 2026-11-08
- **Input Stok via Kamera di Menu Keluar/Masuk (`StockInOutModal.tsx`)**: Integrasi pemindai kamera barcode/QR (memanfaatkan kembali aliran kamera `navigator.mediaDevices.getUserMedia` dan video targeting overlay) pada modal Barang Masuk (IN) dan Barang Keluar (OUT).
- **Penanganan Scan Presisi**: Pemindaian otomatis mendeteksi kode SKU, Barcode, atau ID fisik. Kode valid memvalidasi ketersediaan stok fisik dan mengisi form secara instan; kode tidak valid atau barang tidak ditemukan ditolak dengan notifikasi kesalahan yang jelas.
- **Validasi Transaksi Keluar**: Transaksi keluar (OUT) menolak pemrosesan jika barang kosong (0 unit) atau kuantitas melebihi stok yang tersedia.
- **Template Cetak Laporan Formal Presisi (`PrintReportModal.tsx`)**: Template cetak dokumen A4 resmi berstandar korporat dengan Kop Surat resmi PT. Solusi Informatika Lapangan, logo institusi, judul audit, periode laporan, tanggal & waktu cetak, nama pencetak (*printed by*), tabel data mutasi dengan header berulang di tiap halaman (`thead { display: table-header-group; }`), serta lembar tanda tangan pengesahan (Admin Logistik, Teknisi Lapangan, Supervisor IT).
- **Isolasi Cetak Kertas**: Konfigurasi `@page { size: A4 portrait; margin: 12mm 15mm 15mm 15mm; }` dan aturan `@media print` yang secara ketat menyembunyikan navbar, footer, sidebar, filter toolbar, dan tombol interaktif (`.no-print { display: none !important; }`).
- **Pengujian Otomatis**: Lulus 15/15 pengujian di `backend/src/tests/v125Paket5CameraPrint.test.ts`.

---

## 🚀 [v1.2.5] - Paket 4: Katalog dan Produk (Storage Box, Tipe Stok, Kategori Barang, Kondisi Item) - 2026-11-07
- **Daftar Storage Box**: Submenu/tab view terintegrasi di Katalog untuk melihat daftar semua box dan rincian isinya (produk, tipe, jumlah, kondisi). Satu box mendukung penyimpanan campuran berbagai suku cadang.
- **Tipe Satuan Stok**: Input manual dengan tag saran interaktif (*clickable suggestions*) dari nilai yang pernah digunakan (misal: `unit`, `roll`, `meter`, `pcs`, `box`, `set`) untuk konsistensi penulisan data.
- **Kategori Barang**: Pembeda jenis produk `Alat` (toolkit / equipment) vs `Barang Habis Pakai` di form produk dan filter toolbar katalog.
- **Kondisi Item**: Pelacakan kondisi item fisik (`Baru`, `Baik`, `Perlu Perbaikan`, `Rusak`) beserta catatan kondisi. Item berkondisi `Rusak` tidak dihitung sebagai stok tersedia dan dicegah secara atomik saat permohonan (*request*) teknisi.
- **Pengujian Otomatis**: Lulus 13/13 pengujian di `backend/src/tests/v125Paket4Catalog.test.ts`.

---

## 🚀 [v1.2.0] - 2026-11-06 (Rilis Final Versi 1.2.0 Lengkap)

### 📦 Pembaruan Tahap 4 s/d 8 (Tuntas & Terverifikasi 100%)
- **Tahap 4 (Antarmuka Katalog Toko Online)**:
  - Tampilan kartu produk ala online shop dengan indikator total stok segala tipe, detail sebaran box penyimpanan, riwayat mutasi dari audit log, dan modal Rincian ID Fisik.
  - Lulus 14/14 pengujian otomatis (`tahap4CatalogView.test.ts`).
- **Tahap 5 (Barang Keluar, Arsip, & Restore)**:
  - Soft delete barang keluar (`status = 'keluar'`) tunggal maupun massal (Tier 2 `approve`).
  - Halaman dan filter pencarian Arsip lengkap.
  - Pemulihan (restore) barang dari Arsip ke Box pilihan dengan validasi kesesuaian produk (`confirm_product_matched`) dan pencegahan duplikasi ID yang sedang aktif.
  - Lulus 15/15 pengujian otomatis (`tahap5ArchiveRestore.test.ts`).
- **Tahap 6 (Alur Request Teknisi & Persetujuan Cepat Atomik)**:
  - Skema tabel `request` (`07_v2_request_schema.sql`).
  - Persetujuan cepat: 1 approval cukup dari 3 peran (`developer`, `admin`, `warehouse_admin`).
  - Proteksi *race condition* / double approval atomik (`UPDATE request SET status = 'disetujui' WHERE id = ? AND status = 'menunggu'`).
  - Pengurangan stok otomatis (*auto-deduct*) dan pencatatan transaksi mutasi `AKT-YYYYMMDD-NNNN`.
  - Lulus 11/11 pengujian otomatis (`tahap6Requests.test.ts`).
- **Tahap 7 (Label Batch & Cetak A4 Presisi)**:
  - Modul cetak presisi `BatchLabelPrintModal.tsx` dan endpoint `/api/catalog/labels`.
  - Dimensi kartu label tetap **190 × 89 mm**, 2 tabel 5×3 (maks. 10 produk per kartu).
  - Titik potong celah presisi **195 × 94 mm** di celah 5 mm antar label.
  - Generator vektor SVG QR Code tajam resolusi tinggi (bebas blur).
  - Pilihan slot 1-3 dan 1-3 label per lembar A4 untuk efisiensi kertas sisa.
  - Lulus 8/8 pengujian otomatis (`tahap7Labels.test.ts`).
- **Tahap 8 (Notifikasi Fonnte, Audit Keamanan & Dokumentasi)**:
  - Service `NotificationService.ts` untuk pengiriman otomatis alert WhatsApp Fonnte saat request barang dibuat.
  - Pengiriman asinkron dan terisolasi tanpa memblokir transaksi database.
  - Sistem tema gelap/terang berbasis token CSS (`--color-*`) dengan disiplin zero-pill border.
  - Dokumentasi sistem lengkap di `docs/v1.2.0/PANDUAN_SISTEM_V1.2.0.md` dan `docs/STATUS.md`.
  - Total pengujian otomatis seluruh tahap: **97/97 tes (100% LULUS)**.

---

## 🌟 [v1.2.0-tahap3] - 2026-11-06 (Box, Item Fisik Ber-ID, Stok Jumlah & Input Kamera)

### 📦 Manajemen Box Storage & Pemindaian Stok (Single & Bulk)
- **Skema Fisik Box & Item (`06_v2_stock_schema.sql`)**: 3 tabel relasional (`box`, `item`, `stok_jumlah`) mendukung lokasi box campuran, pencatatan item fisik ber-ID unik, dan stok jumlah bulk.
- **Pemindaian Kamera & Scan Beruntun**: Komponen `StockInputModal.tsx` dengan pengintegrasian kamera browser/scanner, pemindaian SN beruntun, serta validasi pola regex (`pola_id`) dan pencegahan ID duplikat secara real-time.
- **Transaksi Massal N Unit 1 Activity ID**: Seluruh pemrosesan batch N unit (misal 20 SN sekaligus) dicatat sebagai **1 transaksi tunggal** dengan ID aktivitas `AKT-YYYYMMDD-NNNN` dan detail baris per unit.
- **Penguncian Aturan ID Automatis**: Memasukkan stok fisik pertama kali secara otomatis mengubah `id_dikunci = 1` pada tipe varian terkait untuk menjamin konsistensi format.
- **Relokasi Antar Box (`pindah_box`)**: Fitur pemindahan item atau stok jumlah antar box dengan dialog `BoxContentModal.tsx` yang mencatat riwayat transaksi `pindah_box`.
- **Pengujian Otomatis (`tahap3Stock.test.ts`)**: 17/17 pengujian lulus 100% mencakup pembuatan box, validasi regex, penolakan SN duplikat, batch 20 SN 1 activity ID, stok jumlah, kueri isi box terstruktur, dan relokasi item antar box.

---

## 🌟 [v1.2.0-tahap2] - 2026-11-06 (Katalog Bertingkat: Jenis, Atribut, Produk & Tipe)

### 🏷️ Hierarki Katalog Dinamis (Jenis, Atribut, Produk, dan Tipe)
- **Skema Relasional Terstruktur (`05_v2_catalog_schema.sql`)**: 6 tabel relasional (`jenis`, `atribut`, `atribut_opsi`, `produk`, `tipe`, `tipe_nilai`) dengan relasi foreign key dan cascade constraint.
- **Pembentukan Nama Tipe Otomatis (`generateTipeName`)**: Nama varian tipe dibentuk secara otomatis dari atribut yang memiliki penanda `masuk_nama = 1` berurutan berdasarkan kolom `urutan` (contoh: `"12V / 1A"`, `"12V / 3A / Jack 5.5mm"`, `"Cat6 / 305m"`).
- **Aturan ID per Tipe**: Konfigurasi per varian (`scan_sn`, `otomatis`, `manual`, `tanpa_id`), format `prefix_id`, validasi regex `pola_id`, dan penguncian `id_dikunci` setelah stok pertama masuk.
- **Tombol Tambah Atribut Inline di Modal Produk**: Di halaman pembuatan produk, jika Jenis yang dipilih belum memiliki atribut, sistem langsung menampilkan tombol `+ Tambah Atribut untuk Jenis Ini` di dalam modal tanpa perlu berpindah layar.
- **Filter Spesifikasi Dinamis**: Filter katalog secara dinamis menghasilkan pilihan dropdown/checkbox untuk atribut `pilihan` dan input rentang angka untuk atribut `angka` (contoh: "Arus ≥ 2A").
- **Pengujian Otomatis (`tahap2Catalog.test.ts`)**: 13/13 pengujian lulus 100% mencakup pembuatan jenis, relasi atribut, auto-naming tipe, penolakan nama duplikat, validasi atribut wajib, penambahan opsi baru dinamis, dan koreksi aturan ID.

---

## 🔒 [v1.2.0-tahap1] - 2026-11-06 (Fondasi Keamanan, Sesi Server & Sampah 14 Hari)

### 🛡️ Sesi Server & Konfirmasi Bertingkat
- **Server-Authoritative Sessions (`sesi`)**: Access token 15 menit, refresh token berotasi, deteksi anti-replay reuse token, dan batas kuota sesi tunggal per akun (`MAX_SESI_PER_AKUN = 1`).
- **Konfirmasi Bertingkat (Tier 0-3)**: Penegakan verifikasi server dengan token sekali pakai (TTL 120s), proteksi penghapusan tingkat 3 (wajib ketik nama objek + verifikasi password).
- **Log Aktivitas Append-Only (`transaksi`)**: Format ID Aktivitas harian `AKT-YYYYMMDD-NNNN` untuk setiap mutasi dan aksi administratif.
- **Sampah Hapus Permanen 14 Hari (`sampah_hapus`)**: Penyimpanan snapshot data sebelum pemusnahan mutlak, dilengkapi CLI pemulihan `npm run sampah -- --list / --pulihkan <id> [--dry-run]`.
- **Pengujian Otomatis (`tahap1Foundation.test.ts`)**: 19/19 pengujian lulus 100%.

---

## 🌟 [v1.1.0] - 2026-11-05 (Soft Delete Recycle Bin, Production Auth & Demo Removal)

### 🗑️ Modul Antarmuka Kotak Sampah (Soft Delete Recycle Bin & Restore)
- **Komponen `TrashModal.tsx`**: Antarmuka visual khusus untuk mengelola barang inventori yang dihapus sementara (*soft-deleted*).
- **Pemulihan Barang (1-Click Restore)**: Admin dan Supervisor dapat memulihkan barang kembali ke katalog aktif kapan saja tanpa merusak nomor SKU, riwayat mutasi masuk/keluar, maupun audit trail transaksi.
- **Pemusnahan Permanen (Hard Delete)**: Opsi penghapusan permanen dari database MariaDB dengan dialog konfirmasi keamanan via endpoint `DELETE /api/inventory/items/:id/permanent`.
- **Integrasi Tombol Katalog**: Tombol "Kotak Sampah" lengkap dengan indikator badge jumlah item yang berada di tempat sampah pada toolbar katalog inventori.

### 🔐 Penyempurnaan Autentikasi Internal & Penghapusan Akun Demo
- **Penghapusan Fitur Akun Demo**: Tombol pembantu preset demo pada layar login (`LoginScreen.tsx`) telah dihapus total guna kesiapan sistem produksi riil.
- **Otentikasi Internal Fleksibel**: Mesin verifikasi kata sandi (`authService.ts`) mendukung format kata sandi langsung (*plain-text*) maupun *hash PBKDF2* (100.000 iterasi). Staf IT dapat membuat akun via skrip `npm run setup:admin`, API endpoint `POST /api/auth/users`, atau query SQL manual di database MariaDB tanpa risiko terkunci.
- **Pencarian Username Bebas Sensitivitas Karakter**: Mendukung login dengan toleransi huruf besar/kecil (`case-insensitive`) dan pembersihan spasi otomatis.

---

## 🚀 [v1.0.0-rebuild] - 2026-11-03 (Full On-Premise Rebuild & MariaDB Migration)

### 🏗️ Rebuild Total Arsitektur On-Premise Single-Office
- **Penghapusan Total Firebase**: Menghapus 100% Firebase Authentication, Firestore SDK, `firestore.rules`, `firebase-blueprint.json`, dan `firebase-applet-config.json`. Seluruh aplikasi berjalan mandiri di server lokal.
- **Penghapusan Konsep Multi-Tenant & Workspace**: Menghapus selector workspace, kolom `workspace_id`, dan tipe `DatabaseWorkspace`. Aplikasi dikonsolidasi untuk 1 kantor/kantor cabang ISP tunggal.
- **Database MariaDB 11.x & Pemisahan 2 File Data**: Mengadopsi MariaDB 11.x via Express 5 & TypeScript dengan struktur skema terisolasi 100% antara data autentikasi (`01_auth_schema.sql` / `auth_seed.json`) dan data bisnis inventaris (`02_inventory_schema.sql` / `items_seed.json`).
- **Autentikasi Server-Authoritative & Sesi Cookie**: Otentikasi berbasis HTTP-only session cookie dengan algoritma PBKDF2 SHA-256 (100.000 iterasi + 16-byte random salt). Perlindungan brute-force rate-limiting dan verifikasi peran server-side pada setiap REST endpoint.
- **Konsolidasi WhatsApp Gateway (Fonnte)**: Menyatukan modul notifikasi WhatsApp ke dalam `backend/src/integrations/whatsapp/` (`provider.ts`, `fonnte.ts`, `templates.ts`) dan `backend/src/routes/whatsapp.ts`. Menghapus duplikasi kode legacy pada `server/whatsapp-gateway.js`.
- **Integrasi REST API Auto-Deduct Tiket Lapangan**: Endpoint `/api/tickets/consume` dengan enkripsi Bearer token untuk auto-deduct stok dari Jira, Zendesk, GLPI, atau aplikasi mobile teknisi.
- **Layanan Backup & Pemulihan Tanpa Kebocoran Kredensial**: `backupService.ts` menghasilkan ekspor JSON murni data bisnis (barang & transaksi) tanpa menyertakan kredensial atau hash akun pengguna (`Zero Account Leakage`).
- **Sanitasi Ekspor Data (CWE-1236)**: Mempertahankan fungsi `sanitizeFormulaInput()` pada ekspor CSV, Excel, dan PDF untuk mencegah serangan formula injection.
- **Dukungan Akses Jarak Jauh Cloudflare Tunnel**: Konfigurasi `docker-compose.yml` dan dokumen `docs/DEPLOY.md` untuk akses HTTPS jarak jauh aman melalui Cloudflare Tunnel tanpa membuka port MariaDB ke internet publik.

---

## 🔒 [v0.3.1] - 2026-10-30 (Security Remediation Release)

### 🛡️ Remidiasi Menyeluruh Temuan Audit Keamanan (SEC-01 s/d SEC-05)
- **`[SEC-01]` Pengerasan Aturan Firestore**: Mengganti aturan terbuka publik `allow read, write: if true;` dengan aturan autentikasi wajib `isSignedIn()` (`request.auth != null`) serta validasi panjang `isValidId()` untuk seluruh koleksi `workspaces/{workspaceId}/**`. Mengisolasi tes koneksi diagnostik pada `/test/{docId}`. Aturan berhasil dideploy ke Firebase.
- **`[SEC-02]` Enforce RBAC Otoritas Server-Side**: Menambahkan endpoint backend `POST /api/security/verify-action` untuk memverifikasi tindakan administratif destruktif (seperti pengosongan dan reset database) dengan validasi kredensial server dan role supervisor/admin.
- **`[SEC-03]` Penutupan Celah Bypass WA Gateway**: Menghilangkan celah bypass otentikasi saat environment variable kosong. Middleware `authenticateWaProxy` pada `server.ts` dan `server/whatsapp-gateway.js` kini mewajibkan `X-App-Secret-Key` atau `Bearer Token` valid secara *fail-closed*.
- **`[SEC-04]` Mitigasi Dependensi & Verifikasi Runtime**: Memverifikasi runtime isolasi paket, lolos build TypeScript tanpa galat, dan memitigasi celah dependensi.
- **`[SEC-05]` Pemasangan HTTP Security Headers**: Menambahkan middleware HTTP security headers standar industri pada `server.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 1; mode=block`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Permissions-Policy`).
- **Pembaruan Runtime ke Node.js 26 LTS (Masa Dukungan hingga 2029)**: Mengonfigurasi dukungan runtime Node.js 26 LTS dengan dukungan aktif jangka panjang hingga 2029, memperbarui `@types/node` ke versi `^26.6.6`, dan memutakhirkan endpoint `/api/health` dengan informasi detail runtime Node.js 26.
- **Penerapan Desain Glassmorphism (Variation 5)**: Mengintegrasikan desain modern *frosted glassmorphism* (`.glass` dengan backdrop-filter blur 14px), tipografi `Inter` untuk display/sans dan `Space Mono` untuk metrik & kode, hero banner analitik dengan kontrol rentang tanggal 7/14/30 hari, kartu KPI individual beraksen emerald & amber, penataan grafik tren Recharts, serta quiet glass footer `v0.3.1`.
- **Dashboard Modal Audit (`SecurityReportModal.tsx`)**: Memperbarui status seluruh temuan audit SEC-01 s/d SEC-05 menjadi teratasi (*100% Resolved*) dengan badge `v0.3.1 (Security Patched)`.

---

## 🚀 [v0.3.0] - 2026-10-30

### 🛡️ Implementasi Sistem Pelaporan Keamanan & Audit Interaktif
- **Komponen Dashboard Keamanan Baru (`SecurityReportModal.tsx`)**: Pembuatan modal visual interaktif yang merangkum hasil temuan dari `AUDIT_REPORT.md` untuk diakses khusus oleh Admin & Supervisor.
- **Kartu Temuan & Filter Kategori**: Penataan kartu temuan `SEC-01` s/d `SEC-05` dan kontrol positif dengan filter keparahan (*Critical, High, Medium, Positif*), tag lokasi file:line, deskripsi risiko, dan contoh solusi kode.
- **Pelacak Remidiasi & Task Progress**: Fitur *checklist* tugas perbaikan yang tersimpan secara otomatis di `localStorage` untuk memantau persentase penyelesaian remidiasi secara real-time.
- **Analisis Ukuran Bundle & Performa**: Tab analisis *chunk size* (1.67 MB) dengan rekomendasi optimasi *lazy loading* dan *code splitting*.
- **Integrasi Tombol Navigasi Admin**: Penambahan tombol "Audit System" di header utama dan menu dropdown aplikasi (`Navbar.tsx`).

### 🛡️ Penyelesaian Audit Keamanan & Performa System (`AUDIT_REPORT.md`)
- **Pelaksanaan Audit 5-Fase**: Penyelesaian audit menyeluruh mencakup Inventaris Teknologi (Fase 1), Audit Keamanan & Privasi (Fase 2), Performa & Efisiensi Resource (Fase 3), Kualitas Kode & Offline Sync (Fase 4), serta Peta Jalan Remidiasi (Fase 5).
- **Identifikasi Temuan Kritis**: Evaluasi aturan Firestore terbuka (`SEC-01`), client-side RBAC enforcement (`SEC-02`), bypass otorisasi WA gateway (`SEC-03`), kerentanan `npm audit` (`SEC-04`), dan HTTP security headers (`SEC-05`).
- **Pencatatan Kontrol Keamanan Positif**: Penegasan standar hashing PBKDF2 (100k SHA-256 iterations) dan sanitasi ekspor formula Excel/CSV (**CWE-1236**).

### 📄 Pembuatan Dokumentasi Teknis Komprehensif (`DOCUMENTATION.md`)
- **Penerbitan DOCUMENTATION.md**: Penyusunan file panduan teknis utama di root folder yang mencakup:
  - **Setup Lingkungan**: Tabel konfigurasi `.env`, prasyarat Node.js/Bun, serta perintah instalasi dan kompilasi produksi.
  - **Arsitektur Modul**: Diagram sistem ASCII, penjelasan `InventoryContext` (*Optimistic UI & Offline Queue*), `AuthContext` (*PBKDF2 & RBAC*), `ThemeContext`, dan Express WA Gateway Proxy.
  - **Panduan Fitur API**: Endpoint Express Proxy `/api/whatsapp/send`, header otorisasi `X-App-Secret-Key`, perintah cURL, serta contoh payload JSON lengkap untuk respons `200 OK`, `401 Unauthorized`, `400 Bad Request`, dan `500 Error`.
  - **Prosedur Pemeliharaan**: Prosedur backup/restore harian Firestore, kliring cache PWA/localStorage, dan tabel *troubleshooting*.

### ⚙️ Optimasi Bundler & PWA Cache
- **Peningkatan Batas Workbox Cache**: Pembaruan konfigurasi `maximumFileSizeToCacheInBytes` (5 MB) pada `vite.config.ts` untuk memastikan kelancaran kompilasi Service Worker PWA saat build.

---

## 📦 [v0.2.9] - 2026-10-30

### 🎨 Pembaruan Antarmuka & Tema (UI/UX Refinements)
- **Perbaikan Garis Pemisah Tema Gelap**: Menghapus garis pemisah putih tajam pada kelompok menu sidebar tema gelap dan menggantinya dengan border subtle `dark:border-slate-800/60`.
- **Tema Gelap Profil Pengguna**: Menyelaraskan komponen profil pengguna di header dengan tema gelap (`dark:bg-slate-800/80` & `dark:text-slate-200`), menghilangkan efek "pill putih" menyilaukan.
- **Optimasi Viewport Seluler**: Memperbaiki padding modal dan keterbacaan menu navigasi pada layar ponsel.

### 📖 Dokumentasi Suite
- Penerbitan suite dokumentasi awal pada direktori `docs/` (`ARSITEKTUR.md`, `DATA.md`, `PERAN_DAN_AKSES.md`, `PANDUAN_PENGGUNA.md`, `DEPLOY_DAN_OPERASIONAL.md`, `TEMA_DAN_DESAIN.md`, `CHANGELOG.md`).

---

## 📦 [v0.2.4] - 2026-10-25
- Penambahan mode tampilan Gelap / Terang / Sistem via `ThemeContext`.
- Integrasi PWA Service Worker untuk dukungan penggunaan offline.
- Peningkatan batas alert stok minimum pada katalog barang.

---

## 📦 [v0.1.0] - 2026-10-10
- Peluncuran versi perdana aplikasi FieldOps IT.
- Katalog Inventaris, Pencatatan Mutasi Barang Masuk/Keluar.
- Checklist Tas Lapangan Teknisi.
