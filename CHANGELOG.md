# CHANGELOG.md - Riwayat Versi & Perubahan FieldOps IT

![Version](https://img.shields.io/badge/version-v1.4.1-emerald.svg)

Semua perubahan penting dan riwayat rilis proyek **FieldOps IT** dicatat secara kronologis dalam file ini.

## 🛠️ [v1.4.2-session-hardening] - Penguatan Keamanan Sesi & Panel Perangkat Aktif - 2026-12-20
- **Batas Waktu & Kuota Sesi (`22_v142_session_hardening.sql`, `SettingService`, `memorySeed.ts`)**:
  - Memperketat kebijakan sesi menjadi **Access Token 15 menit** (`900` detik) dengan rotasi otomatis, **Idle Timeout 6 jam** (`360` menit), **Batas Mutlak 12 jam**, dan kuota maksimal **2 perangkat aktif per akun** (login perangkat ke-3 otomatis mencabut sesi paling lama tidak aktif).
  - Menambah kolom `access_token_hash` pada tabel `sesi` beserta indeksnya dan mencabut sesi lama tanpa hash penuh agar seluruh pengguna wajib masuk ulang sekali.
- **Validasi Kriptografis, Cookie `HttpOnly`, & Proteksi Asal (`SessionService`, `authMiddleware.ts`, `auth.ts`, `server.ts`, `httpClient.ts`)**:
  - Memvalidasi hash SHA-256 penuh dari token akses dan pengikatan `device_id_hash` wajib dengan perbandingan waktu konstan (`timingSafeEqual`).
  - Menghapus penyimpanan `fieldops_token` dari `localStorage`, menghapus pengiriman token mentah di respons JSON, menghapus cookie duplikat lama `fieldops_session`, menggunakan `Max-Age` dinamis sesuai batas sesi, serta menerapkan atribut cookie aman (`HttpOnly; Secure; SameSite=None; Partitioned` pada HTTPS, `SameSite=Lax` pada HTTP lokal) dan verifikasi `Origin` pada mutasi berbasis cookie.
  - Menambahkan rotasi refresh token otomatis *single-flight* pada `httpClient.ts` saat token akses kedaluwarsa serta menampilkan pemberitahuan ramah di layar login bila sesi berakhir.
- **Manajemen Perangkat & Sesi Aktif (`ActiveSessionsPanel.tsx`, `UserRoleSwitcher.tsx`, `UserManagementTab.tsx`, `Navbar.tsx`, `UserActivityLogsTab.tsx`)**:
  - Menambahkan tab **Active Sessions** bagi seluruh pengguna (termasuk pintasan di dropdown profil) untuk melihat perangkat aktif, mencabut perangkat lain, atau keluar dari semua perangkat sekaligus.
  - Menambahkan modal **Sesi Aktif** pada daftar akun di `UserManagementTab` agar Admin/Developer dapat melihat dan mencabut sesi per perangkat sesuai hierarki peran, lengkap dengan pencatatan audit (`cabut_sesi_mandiri`, `cabut_seluruh_sesi_mandiri`, `cabut_sesi_admin`).

## 🛠️ [v1.4.2-period-report-unify] - Penyatuan Sidebar Reports & Activity serta Judul Dinamis Period Report - 2026-12-20
- **Penghapusan Menu Duplikat `Weekly Reports` (`AppSidebar.tsx`)**:
  - Menghapus pintasan duplikat `Weekly Reports` dari grup *Alat Operasional* pada sidebar agar indikator aktif tidak berpindah-pindah saat berganti antara sub-tab laporan dan log aktivitas.
  - Menu utama **`Reports & Activity`** tetap aktif untuk kedua sub-tab dan mempertahankan sub-tab terakhir yang dibuka (dengan pengaman izin peran di `ReportsAndActivityView`).
- **Penggantian Label ke `Period Report` & Judul Dinamis (`DashboardPeriodFilter.tsx`, `ReportsAndActivityView.tsx`, `WeeklyReport.tsx`, `Navbar.tsx`, `PrintReportModal.tsx`, `excelExporter.ts`, `TransactionHistory.tsx`)**:
  - Menambahkan helper `getPeriodReportLabels(mode)` sebagai satu sumber kebenaran judul dinamis (*Mingguan* / *Bulanan* / *Tahunan* / *Menyeluruh*) untuk layar `Period Report`, matriks pergerakan, pratinjau cetak A4, dan ekspor Excel `.xlsx` (termasuk baris subjudul `Periode:` bersanitasi CWE-1236).
  - Mengganti label sub-tab dan tajuk hasil pencarian global dari `Weekly Report` / `Laporan Mingguan` menjadi **`Period Report`**; kunci internal `'report'`, query `?sub=report`, dan endpoint `/api/reports/weekly` dipertahankan agar tetap kompatibel.

## 🛠️ [v1.4.2-theme-phase-2e2b] - Migrasi Layar Katalog ke Token Semantik - 2026-12-20
- **Migrasi 5 Berkas Katalog (`CatalogBoxesTab.tsx`, `ProductSummaryTable.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogManageTab.tsx`, `CatalogV2Manager.tsx`)**:
  - Memigrasikan seluruh utilitas warna literal, pasangan `dark:`, dan `[var(--color-...)]` ke token/alias `@theme inline` (`bg-inset/elevated/surface-nested/hover/accent-soft/accent-solid`, `border-line/line-subtle/line-strong/accent/success-line/danger-line/danger`, `text-fg/fg-sub/fg-muted/fg-label/accent-text/on-solid`, `success/warning/danger`) tanpa mengubah tata letak, radius, animasi, logika, maupun area cetak.
  - Menurunkan aksen emerald dekoratif pada angka stok/item aktif, eyebrow pengantar, ikon folder/header modal (`Pencil`, `ArrowRightLeft`), dan kode pola ID menjadi netral (`text-fg`/`text-fg-muted`/`text-fg-label`), serta menyeragamkan kotak ikon header Kartu 01–04 di `CatalogManageTab.tsx` ke `bg-inset border border-line text-fg-muted`.
- **Allowlist & Dokumentasi (`scripts/lint-colors-arbitrary.allowlist.json`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Memangkas allowlist sementara `[var(--color-` dari **8** menjadi **3** berkas tersisa (`SNPatternSettingsModal.tsx`, `StockInputModal.tsx`, `TicketIntegrationHub.tsx`; 28 temuan); aturan inti `lint:colors` tetap 0 temuan.

## 🛠️ [v1.4.2-theme-phase-2e2a] - Migrasi Komponen Fondasi, Dashboard, Modal Kecil, & Penyeragaman Pola Bersama - 2026-12-20
- **Migrasi 11 Komponen ke Token Semantik (`Modal.tsx`, `Card.tsx`, `AlertBanner.tsx`, `Pagination.tsx`, `Dashboard.tsx`, `CategoryDonutChart.tsx`, `TopMovingBarChart.tsx`, `BoxManagerModal.tsx`, `UserApprovalsTab.tsx`, `WhatsAppConfigModal.tsx`, `TrashModal.tsx`)**:
  - Memigrasikan seluruh utilitas warna dan `[var(--color-...)]` ke alias `@theme inline` (`bg-card/inset/elevated/surface-nested/code/hover/dropdown/toast`, `border-line/line-subtle/warning-line`, `text-fg/fg-sub/fg-muted/fg-label/code-fg`, `success/warning/danger/info-*`) tanpa mengubah API prop, tata letak, radius, animasi, logika, maupun area cetak.
  - Menurunkan aksen emerald dekoratif pada kotak ikon header `BoxManagerModal.tsx` dan `WhatsAppConfigModal.tsx` menjadi netral (`bg-inset text-fg-sub`) sesuai batas aksen 60-30-10.
- **Penyeragaman Pola Bersama (`MobileAccessModal.tsx`, `BatchLabelPrintModal.tsx`, `UserRoleSwitcher.tsx`, `App.tsx`, `LoginScreen.tsx`, `AppSidebar.tsx`)**:
  - Menerapkan `.ui-modal-header` (`MobileAccessModal:114`, `BatchLabelPrintModal:414`), `.ui-header-chip` (`BatchLabelPrintModal:424`), dan `.ui-logo-tile` (`UserRoleSwitcher:220`, `App.tsx:384`, `LoginScreen.tsx:141`, `AppSidebar.tsx:813`). Kotak wadah terminal 4 sisi di `GoLiveModal:387, 469` dan `SecurityReportModal:486` tetap dilewati karena membungkus prosa & `<pre>` bersarang.
- **Allowlist & Dokumentasi (`scripts/lint-colors-arbitrary.allowlist.json`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Memangkas allowlist sementara `[var(--color-` dari **19** menjadi **8** berkas tersisa untuk Fase 2E-2b/2c; aturan inti `lint:colors` tetap 0 temuan.

## 🛠️ [v1.4.2-theme-phase-2e1] - Token & Kelas Pola Warna Bersama serta Aturan Lint `[var(--color-` - 2026-12-20
- **Role Token Baru & Kelas Bersama (`frontend/src/theme/palette.ts`, `frontend/src/index.css`, `frontend/src/dev/PalettePreview.tsx`)**:
  - Menambahkan 14 role semantik baru (`surface-nested`, `modal-header-*`, `header-chip-*`, `header-icon-*`, `code-*`, `logo-tile-*`) beserta alias `@theme inline` pelengkap (`dropdown`, `input`, `success/warning/danger/info-hover`, `btn-secondary-*`, `btn-outline-*`, `btn-ghost-hover`) dengan nilai OKLCH identik mode terang maupun gelap.
  - Menambahkan kelas bersama `.ui-modal-header`, `.ui-header-chip`, `.ui-header-icon`, `.ui-code-block`, `.ui-logo-tile` dan kartu pratinjau "Pola Warna Bersama (Fase 2E-1)" pada `/dev/palette`.
- **`StatusPill` & Pembersihan Utilitas Arbitrer (`CardKit.tsx`, `UserRoleSwitcher.tsx`, komponen Fase 2B/2C/2D)**:
  - Menambahkan `tone="accent"` dan `tone="neutral"` pada `StatusPill` (mempertahankan `emerald` dan `slate`), menghapus override `!bg-*/!text-*/!border-*` di `UserRoleSwitcher.tsx`, menerapkan kelas bersama pada kecocokan persis, serta membersihkan seluruh utilitas `[var(--color-...)]` dari berkas yang sudah dimigrasikan tanpa mengubah tampilan, radius, tata letak, animasi, maupun area cetak.
- **Penjaga Lint & Dokumentasi (`scripts/lint-colors.mjs`, `scripts/lint-colors-arbitrary.allowlist.json`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Menambahkan aturan lint gagal untuk pola `[var(--color-` dengan allowlist terpisah berisi 19 berkas yang belum dimigrasikan (`132` temuan) sambil mempertahankan `scripts/lint-colors.allowlist.json` tetap kosong dan seluruh pengecualian cetak/QR utuh.

## 🛠️ [v1.4.2-reports-pagination] - Batch Tampil & Pagination Bergaya Catalog pada Reports & Activity - 2026-12-19
- **Batch Tampil & Pagination di Kedua Tab (`WeeklyReport.tsx`, `TransactionHistory.tsx`)**:
  - Memakai ulang `CatalogDisplayToolbar`, `CatalogPaginationFooter`, `paginateBatch`, dan `useCatalogDisplayState` (`10`, `25`, `50`, `100` per halaman; default **25**) pada matriks produk **Weekly Report** (`reports_weekly`) dan log mutasi **Activity Log** (`reports_activity`) dengan penyimpanan preferensi terpisah di `localStorage`.
  - Halaman otomatis kembali ke `1` saat filter periode, jenis mutasi, atau kata kunci pencarian berubah; kontrol batch/pagination disembunyikan saat cetak (`no-print`), sedangkan **Ekspor Excel / CSV** tetap mengunduh seluruh data terfilter pada periode aktif.

## 🛠️ [v1.4.2-reports-period-filter] - Filter Periode Tersinkron pada Reports & Activity - 2026-12-19
- **Filter Popover Bersama di Kedua Tab (`DashboardPeriodFilter.tsx`, `ReportsAndActivityView.tsx`, `WeeklyReport.tsx`, `TransactionHistory.tsx`)**:
  - Memperluas `DashboardPeriodFilter` dengan opsi opsional `allowAll` (tab **Semua** / **Semua Waktu**) tanpa mengubah 3 mode di halaman Home.
  - Mengganti kontrol segmen `Pekan Ini | Pekan Lalu | Semua` menjadi tombol **Filter** popover yang tersinkron antara **Weekly Report** dan **Activity Log** dengan periode default **Bulan berjalan** (WIB).
  - Menambahkan validasi rentang tanggal UTC opsional (`dateFrom`, `dateTo`, `label`) pada `GET /api/reports/weekly` (dengan kompatibilitas penuh `?week=current|previous|all`) serta pengambilan data periode langsung dari server di **Activity Log** (batas 500 transaksi) dan **Weekly Report** (batas 1.000 transaksi) disertai peringatan `AlertBanner` bila batas tercapai.

## 🛠️ [v1.4.2-home-stock-in-and-period-filter] - Tombol Barang Masuk & Filter Periode Fleksibel di Home - 2026-12-19
- **Tombol Aksi `Barang Masuk` di Home (`Dashboard.tsx`)**:
  - Menambahkan tombol **Barang Masuk** (`emerald-soft`, ikon `ArrowDownLeft`) berdampingan dengan **Keluarkan Barang** (`primary`) pada hero Home sehingga pengguna dengan izin `stock_in_out` dapat mencatat input maupun output langsung dari beranda melalui `StockInputModal`.
- **Filter Periode Popover Mingguan / Bulanan / Tahunan (`DashboardPeriodFilter.tsx`, `Dashboard.tsx`, `DashboardKpiCards.tsx`, `TrendAreaChart.tsx`, `TopMovingBarChart.tsx`)**:
  - Mengganti kontrol segmen `7 / 14 / 30 Hari` dengan tombol **Filter** yang membuka popover pilihan periode **Mingguan** (Senin–Minggu WIB), **Bulanan** (bulan + tahun), dan **Tahunan** (tahun), dengan periode default **Bulan berjalan**.
  - Mengambil data transaksi sesuai rentang periode langsung dari server (`activityApi.getTransactions` hingga batas 500 transaksi dengan catatan peringatan bila tercapai batas), serta menampilkan agregasi grafik tren **per bulan** untuk filter **Tahun** dan **per hari** untuk filter **Bulan** / **Minggu**.

## 🛠️ [v1.4.2-theme-two-modes] - Penyederhanaan Pemilih Tema (Light/Dark) & Otomatis Ikuti Sistem - 2026-12-19
- **Penghapusan Tombol Tema `System` (`ThemeContext.tsx`, `ThemeSelector.tsx`, `AppSidebar.tsx`)**:
  - Menghapus opsi tombol **System** beserta ikon monitor pada pemilih tema (`grid-cols-3` → `grid-cols-2`) dan menyederhanakan tombol tema cepat di sidebar terlipat menjadi toggle dua arah **Light ↔ Dark**.
  - Memisahkan state preferensi manual internal (`'light' | 'dark' | null`) dari tema efektif yang aktif sehingga perangkat/pengguna baru (termasuk nilai lama `'system'` di `localStorage`) otomatis mengikuti perubahan tema perangkat secara langsung hingga memilih **Light** atau **Dark** secara manual.

## 🛠️ [v1.4.2-server-only-infra-cleanup] - Penghapusan Download Source Code, Cadangan Data, & Pengaturan Web Database/Tunnel - 2026-12-19
- **Penghapusan Download Source Code & Cadangan Data (`App.tsx`, `AppSidebar.tsx`, `CatalogManageTab.tsx`, `CatalogV2Manager.tsx`, `InventoryCatalog.tsx`, `SecurityReportModal.tsx`, `package.json`, `backend/src/server.ts`)**:
  - Menghapus `DownloadModal.tsx`, `DataRestoreModal.tsx`, `projectDownloader.ts`, menu sidebar **Download Source Code**, tautan footer **Unduh Berkas Aplikasi (.ZIP)**, tombol **Pulihkan Data Cadangan** di katalog, serta dependensi `jszip` dan `@types/jszip`.
  - Mencabut endpoint `GET /api/backup/inventory/download` dan cron backup harian `BackupService.initDailyBackupCron()` saat startup server (layanan internal & skrip CLI `test:backup` tetap dipertahankan).
- **Mode Read-Only Status Database & Cloudflare Tunnel (`DatabaseSetupPanel.tsx`, `TunnelSetupPanel.tsx`, `SettingsHub.tsx`, `setupApi.ts`, `backend/src/routes/setup.ts`, `permissions.ts`)**:
  - Menghapus formulir edit `.env`, input kata sandi/token, tombol simpan/hapus token, serta endpoint `POST /api/setup/database` dan `POST /api/setup/tunnel`; keduanya kini hanya dapat dikonfigurasi langsung melalui server (`.env` / CLI `setup:db` & `setup:tunnel`).
  - Mempertahankan panel status koneksi baca-saja (*read-only*), tombol **Periksa Ulang Status**, serta panduan QR akses ponsel pada **Cloudflare Tunnel**. Memperbarui label dan deskripsi izin `setup_database` / `setup_tunnel`.

## 🛠️ [v1.4.2-theme-phase-2d-complete] - Migrasi Token Semantik Batch 3+4 & Penutup Fase 2D (`lint:colors` Ketat) - 2026-12-19
- **Migrasi 12 Komponen `reports-dashboard` & `users-wa-settings` (`TransactionHistory.tsx`, `BatchLabelPrintModal.tsx`, `ChecklistView.tsx`, `WeeklyReport.tsx`, `TrendAreaChart.tsx`, `UserActivityLogsTab.tsx`, `UserManagementTab.tsx`, `RoleMatrixTab.tsx`, `WaConfigTab.tsx`, `WaLogsTab.tsx`, `WaThresholdsTab.tsx`, `SystemCheckPanel.tsx`)**:
  - Memigrasikan seluruh kelas warna ke token semantik (`bg-page/card/inset/elevated/hover/toast/code`, `border-line/line-subtle`, `text-fg/fg-sub/fg-muted/fg-label/accent-text`, `success/warning/danger/info-*`), memetakan `blue/sky/cyan` informasi ke `info-*`, `indigo` dekoratif ke netral, dan menurunkan aksen emerald dekoratif sesuai prinsip 60-30-10 tanpa mengubah tata letak, radius, animasi, logika, maupun area cetak A4 (`BatchLabelPrintModal.tsx` `.print-sheet` / QR).
- **Alias Baru & Pratinjau Palet (`frontend/src/index.css`, `frontend/src/dev/PalettePreview.tsx`)**:
  - Menambahkan 3 alias `@theme inline` (`--color-toast`, `--color-chart-inflow`, `--color-chart-outflow`) yang merujuk langsung ke variabel `palette.ts` serta menampilkannya pada `/dev/palette`.
- **Penutup Fase 2D (`scripts/lint-colors.allowlist.json`, `scripts/lint-colors.mjs`, `AGENTS.md`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Mengosongkan `scripts/lint-colors.allowlist.json` (`[]`), menyederhanakan `MIGRATED_FILES` agar seluruh `frontend/src` diawasi ketat `npm run lint:colors`, menambahkan pengecualian cetak/QR terarah untuk `BatchLabelPrintModal.tsx` (`#000`, `#fff`, `#ffffff`, `#111`), serta memperbarui invarian #3 di `AGENTS.md` dan daftar alias di `docs/TEMA_DAN_DESAIN.md`.

## 🛠️ [v1.4.2-catalog-table-only] - Mode Tampilan Tabel Tunggal & 3 Kolom Mobile di Seluruh Sub-Tab Catalog - 2026-12-18
- **Toolbar & Penghapusan Pengalih Mode (`components/catalog/CatalogDisplayControls.tsx`)**:
  - Menghapus mode tampilan **Kartu** (`card`) dan **Daftar Ringkas** (`list`) beserta tombol pengalih mode dari toolbar Katalog; menyisakan indikator rentang data dan pemilih **Batch Tampil** (`10 / 25 / 50 / 100`) per halaman.
- **Tabel Responsif Tunggal 3 Kolom Mobile (`CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `CatalogManageTab.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menjadikan **Tabel** sebagai mode tampilan satu-satunya di seluruh sub-tab **Catalog** (**Products**, **Categories**, **Storage Boxes**, dan **Manage & Settings** Kartu 01/02/03).
  - Menyusun ulang tabel **Categories**, **Storage Boxes**, dan **Manage & Settings** memakai grid CSS responsif yang pas **3 kolom di layar mobile (`< 768px`) tanpa gulir horizontal** (kotak centang aksi massal menyatu di kolom pertama pada tab Manage). Kartu ringkasan KPI atas (`CatalogSummaryCards`) dan dropdown 3 kartu kondisi pada baris Products tetap dipertahankan.

## 🛠️ [v1.4.2-mobile-staggered-cards] - Tata Letak Kartu Staggered 2 Kolom & Urutan Animasi Mobile - 2026-12-18
- **Komponen `MobileStaggeredGrid` & Responsivitas KPI (`common/MobileStaggeredGrid.tsx`, `common/CardKit.tsx`, `common/Skeleton.tsx`, `hooks/useStaggerIn.ts`)**:
  - Menambahkan `MobileStaggeredGrid` untuk menyusun kartu secara **staggered 2 kolom** pada layar mobile (`< 640px` / `< 768px`) dengan urutan baca kiri-ke-kanan dan tinggi kartu mandiri (`items-start`) tanpa ruang kosong canggung maupun pemotongan bayangan.
  - Memperbarui `BentoKpiTile` agar beradaptasi secara vertikal ringkas pada layar mobile sambil mempertahankan tata letak horizontal desktop (`sm+`), serta menambahkan `orderStaggerTargets` di `useStaggerIn` dan `Dashboard` agar animasi muncul bertahap (`motion`) tetap bergelombang kiri-ke-kanan.
- **Penerapan Lintas Layar Mobile (`DashboardKpiCards.tsx`, `CatalogSummaryCards.tsx`, `CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `ChecklistView.tsx`, `WeeklyReport.tsx`, `TransactionHistory.tsx`, `SettingsHub.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menerapkan tata letak kartu staggered 2 kolom di mobile untuk kartu KPI pada **Home**, **Catalog**, **Bag Check**, dan **Reports** (plus bento `1 + 2` pada **Activity Logs**), kartu mode **Kartu** di **Products**, **Categories**, dan **Storage Boxes** (dilengkapi `useStaggerIn`), kartu **5 Produk Teratas**, serta strip kesehatan & 8 kartu modul **Settings**.

## 🛠️ [v1.4.2-expanding-push-sidebar] - Expanding Sidebar Desktop/Tablet + Hover Tooltip & Push Sidebar Mobile dengan Slide Down/Up Bottom Nav - 2026-12-18
- **Navigasi Sidebar Terpadu (`components/AppSidebar.tsx`, `components/Navbar.tsx`, `App.tsx`, `index.css`)**:
  - Mengganti *floating Master Dropdown* dan tab navigasi atas Desktop dengan **Expanding Sidebar permanen** di Desktop/Tablet (`>= 768px`, `72px` ikon-only ↔ `260px` melebar, preferensi tersimpan di `localStorage`) yang membagi menu secara rapi ke dua grup datar (**Navigasi Utama** dan **Alat Operasional**) tanpa sub-dropdown.
  - Menambahkan **tooltip kustom Desktop** (`role="tooltip"`, animasi `motion` 120 ms terkoordinat di layer atas agar tidak terpotong area gulir) saat kursor mouse diarahkan atau fokus keyboard ke menu sidebar maupun kontrol footer.
  - Merampingkan bar atas (*header*) agar fokus pada judul halaman aktif / pemicu menu mobile, pencarian global, status terakhir refresh WIB (`DataSyncStatus`), tombol PWA, dan profil akun.
- **Push Sidebar Mobile & Koordinasi Bottom Nav (`components/AppSidebar.tsx`, `components/MobileBottomNav.tsx`, `App.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menggunakan **model Push Sidebar (`276px`)** pada layar Mobile (`< 768px`) yang mendorong seluruh kanvas utama ke kanan disertai scrim klik-tutup dan pembersihan `transform` otomatis saat tertutup agar modal `fixed` tetap aman.
  - Menyinkronkan `MobileBottomNav` dengan animasi **slide down** saat Push Sidebar dibuka dan **slide up** saat ditutup (menghormati `prefers-reduced-motion`) sehingga menu mobile tidak lagi bertabrakan dengan bar navigasi bawah.

## 🛠️ [v1.4.2-integration-stock-parity] - Paritas Pembacaan Stok Standar (`serial`/`quantity`) & `roll_meter` di API Integrasi (PostgreSQL, MariaDB, & MemoryStore) - 2026-12-18
- **Layanan Pembacaan Stok Terpadu & Filter Integrasi (`backend/src/services/ticketInventoryService.ts`, `backend/src/routes/ticketIntegration.ts`, `backend/src/routes/cableTicketIntegration.ts`)**:
  - Menyatukan endpoint `GET /api/tickets/stock` dengan rute baru `GET /api/integrasi/ticket/stock` (serta alias `/barang` dan `/produk`) untuk membaca seluruh produk aktif baik tipe stok standar (`per_id`/`serial`, `jumlah`/`quantity`) maupun `roll_meter`.
  - Mempertahankan kompatibilitas `GET /api/integrasi/ticket/jenis-kabel` (bawaan `roll_meter`) sekaligus mendukung parameter opsional `?include_all=true`, `?all=true`, `?mode_stok=...`, dan `?tracking=...`.
  - Menambahkan filter `tracking`/`modeStok` (`all`, `standard`, `serial`, `quantity`, `roll_meter`), `jenisId`, `kategori`, `kategoriBarang`, `stockStatus`, `inStockOnly`, menaikkan default `limit` dari `50` ke `200` (mendukung `limit=all` hingga `1000` + flag `hasMore`), memperbaiki blokir salah item standar saat `roll_status = ''` di `POST /api/tickets/consume`, dan menstandarkan pencarian `LOWER(...) LIKE ?` di `/api/tickets/logs` agar peka-kasus identik di PostgreSQL.
- **Normalisasi Tipe, Paritas Provider DB, & Dokumentasi (`backend/src/services/catalogService.ts`, `backend/src/db/postgresCompat.ts`, `backend/src/db/migrations/21_v142_integration_pg_parity.sql`, `backend/src/db/memoryHandlers/catalogMemory.ts`, `backend/src/db/memoryHandlers/stockMemory.ts`, `frontend/src/components/TicketIntegrationHub.tsx`, `docs/INTEGRASI_TIKET.md`, `docs/DEPLOY.md`)**:
  - Menambahkan helper kanonik `normalizeModeStok`, menormalkan pembacaan sebaran box & daftar SN aktif untuk menangani `roll_status` kosong (`''` vs `NULL`), case-insensitive `status`/`kondisi`, serta koersi angka `BIGINT`/`DECIMAL` PostgreSQL; melengkapi `TABLE_CONFLICT_KEYS` di `postgresCompat.ts` untuk `ticket_consumptions`, `ticket_idempotency`, dan `ticket_integration_logs`.
  - Menambahkan migrasi idempoten lintas-provider `21_v142_integration_pg_parity.sql` dan menyinkronkan dokumentasi API serta cuplikan kode integrasi di `TicketIntegrationHub.tsx` dan `docs/INTEGRASI_TIKET.md`.

## 🛠️ [v1.4.2-postgres-compat-fix] - Perbaikan Aktivasi Mode Demo, Refresh Aktivitas (`GROUP BY`), & Kompatibilitas PostgreSQL - 2026-12-17
- **Perbaikan Aktivasi Mode Demo & Upsert (`backend/src/db/postgresCompat.ts`, `backend/src/db/database.ts`, `backend/src/db/migrator.ts`, `backend/src/services/backupService.ts`)**:
  - Mengkualifikasi referensi kolom sisi kanan pada `ON CONFLICT ... DO UPDATE SET` dengan nama tabel target (mis. `pengaturan.keterangan`) agar penyimpanan `DEMO_MODE` lewat `SettingService.set()` tidak ditolak PostgreSQL (`column reference "keterangan" is ambiguous`), serta menentukan target konflik natural ketika penyisipan tidak menyertakan `id` (mis. `jenis_id, nama` pada pemulihan produk).
  - Menambahkan parser `INT8` PostgreSQL menjadi angka JS aman (`COUNT`/`SUM`), sinkronisasi otomatis sequence `SERIAL` setelah migrasi & restorasi cadangan, pemetaan `MODIFY COLUMN ... NULL / NOT NULL / DEFAULT`, serta pemeliharaan indeks `idx_stok_jumlah_is_demo` setelah *rename* tabel v1.4.0.
- **Perbaikan Refresh Riwayat Aktivitas & Standarisasi SQL (`backend/src/services/activityLogService.ts`, layanan katalog/stok/kabel/sampah/WA/konsolidasi, & `routes/ticketIntegration.ts`)**:
  - Melengkapi `GROUP BY` di `ActivityLogService.getLogs()` (`t.id, u.name, u.username, u.role, ur.name, up.name`) agar pembaruan data (*refresh* / `/api/activities`) tidak gagal dengan `column "u.name" must appear in the GROUP BY clause`.
  - Mengubah seluruh literal string berpetik ganda (`"..."`) ke petik tunggal standar SQL (`'...'`), mengirim nilai boolean murni (`true`/`false`) untuk kolom `BOOLEAN` (`wa_config`, `wa_thresholds`, `api_keys`), menyelaraskan label diagnostik dinamis `PostgreSQL`/`MariaDB` (`systemSetupService.ts`, `demoDataService.ts`), dan menyinkronkan ulang status pengaturan di `SystemCheckPanel.tsx`.

## 🛠️ [v1.4.1-demo-sandbox] - Sandbox Eksklusif Mode Demo ON/OFF Khusus Developer - 2026-12-16
- **Saklar ON/OFF Mode Demo Khusus Developer (`components/settings/SystemCheckPanel.tsx`, `routes/setup.ts`, `utils/demoMode.ts`)**:
  - Mengubah bawaan `DEMO_MODE` ke `false` (Mode Operasional Nyata) dan mengganti tombol pengalih dengan saklar ON/OFF (`Switch`) eksklusif di **Settings -> System Check** yang hanya dapat diubah oleh akun berperan **`developer`** (`requireRole(['developer'])` pada `POST /api/setup/demo-mode`).
  - Mengisi contoh data demo secara otomatis dan idempoten (`DemoDataService.seedDemoData()`) saat Developer menyalakan saklar untuk pertama kali ketika jumlah entitas `is_demo = 1` masih `0`.
- **Isolasi Sandbox Eksklusif (`is_demo = 1` vs `is_demo = 0`) (`db/migrations/20_v142_demo_mode_sandbox_complete.sql`, seluruh layanan & adapter memori)**:
  - Menambahkan kolom terindeks `is_demo` ke `checklists` dan `sampah_hapus` (melengkapi 14 tabel aktif) serta mempartisi seluruh kueri baca/ubah/hapus melalui `demoModeSqlPredicate` dan `getDemoPartitionFilter`.
  - Ketika Mode Demo **ON**, hanya data demo (`is_demo = 1`) yang tampil dan dapat dimodifikasi, seluruh data nyata (`is_demo = 0`) tersembunyi & terlindungi, dan setiap penambahan atau perubahan baru (katalog, stok, roll kabel, tas checklist, sampah, transaksi, maupun API Key) otomatis tercatat sebagai `is_demo = 1`.
  - Ketika Mode Demo **OFF**, seluruh data dan perubahan selama Mode Demo langsung disembunyikan tanpa memengaruhi data produksi, serta tetap dapat dibersihkan melalui `npm run demo:clean`.

## 🛠️ [v1.4.1-catalog-product-table] - Tabel Produk Ringkas 5/3 Kolom & Menu Aksi (⋮) di Catalog - 2026-12-10
- **Komponen Tabel Produk Responsif (`components/catalog/ProductSummaryTable.tsx`)**:
  - Membuat `ProductTableHeader` dan `ProductTableRow` dengan satu sumber logika data untuk dua tata letak responsif:
    - **Desktop/Tablet (`>= 768px`)**: 5 kolom (`Nama Produk` + kategori kecil, `Jumlah Total` + sub-info meter untuk kabel `roll_meter`, `Normal` klik-rincian, `Rusak` klik-rincian dengan peredaman abu-abu saat `0`, dan `Aksi ⋮`).
    - **Mobile (`< 768px`)**: 3 kolom tanpa gulir horizontal (`Produk`, `Total`, `Kondisi / Aksi`), menampilkan label bertumpuk non-klik (`Normal X`, `Rusak Y`) di kiri tombol `⋮` berarea sentuh minimal `44px`.
  - Menambahkan dropdown aksi `⋮` (`rounded-3xl`, fade + turun `150 ms` via `motion`, tutup pada klik luar/`Esc`, penyaringan berdasarkan izin `catalog_manage`) dengan aksi `Edit Produk`, `Pindahkan Produk`, dan `Hapus Produk` (`ConfirmDeleteModal`).
- **Integrasi & Tampilan Bawaan (`components/catalog/CatalogV2Manager.tsx`, `docs/UI_ANIMASI.md`)**:
  - Memasang `ProductTableHeader` dan `ProductTableRow` ke mode **Tabel Padat** (menjadi tampilan bawaan `catalog_produk_v2`, tetap mempertahankan mode **Kartu** dan **Daftar Ringkas** serta dropdown 3 kartu kondisi saat baris diklik) beserta skeleton pemuatan bertata letak tabel dan stagger `useStaggerIn`.

## 🛠️ [v1.4.1-nav-refresh-sync] - Persistensi Navigasi Saat Refresh, Status Data Terupdate, & Auto-Refresh 5 Menit - 2026-12-10
- **Persistensi Posisi Halaman Saat Refresh & Navigasi Back/Forward (`utils/navigationState.ts`, `InventoryContext.tsx`)**:
  - Menyimpan tab utama (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), sub-tab (`Products`/`Categories`/`Storage Boxes`/`Manage & Settings`, `Weekly Report`/`Activity Log`, `Bag Inspection`/`Tool Bags`/`History`), `section` Settings aktif, serta detail stok produk (`?product=...&cond=...`) ke parameter URL dan `sessionStorage` dengan validasi RBAC serta dukungan tombol **Back/Forward** (`popstate`).
  - Memastikan browser reload (`F5`) maupun tombol **Refresh** di aplikasi tetap mempertahankan layar aktif tanpa kembali ke `Home`.
- **Informasi Status Data Terupdate & Terakhir Refresh WIB (`common/DataSyncStatus.tsx`, `CardKit.tsx`, `Navbar.tsx`, `utils/timezone.ts`)**:
  - Menampilkan waktu tepat terakhir refresh dalam zona **WIB** (`HH:MM:SS WIB`), usia relatif (`Baru saja`, `X menit lalu`), sumber pembaruan, serta keterangan **Auto-refresh tiap 5 menit** di **Top Bar** (`md+`, klik untuk refresh cepat), **Master Dropdown Footer**, dan **Kartu Hero Halaman** (`PageHeroCard`).
- **Auto-Refresh Penuh Tiap 5 Menit Tanpa Saklar Nonaktif (`InventoryContext.tsx` & Layar Aktif)**:
  - Menjadwalkan pembaruan otomatis penuh setiap **5 menit** (`300.000 ms`) secara senyap (otomatis selalu aktif tanpa tombol jeda, direset saat refresh manual dijalankan) serta menyinkronkan ulang widget sekunder (`CatalogV2Manager`, `ProductStockDetailScreen`, `Dashboard`, `WeeklyReport`, `SettingsHub`) lewat `syncRevision` tanpa menutup modal atau mengedipkan skeleton.

## 🛠️ [v1.4.1-ui-conformance] - Kesesuaian Sistem UI, Kontras WCAG 2.2 AA, Aksesibilitas, & Modal Cetak A4 - 2026-12-09
- **Tahap 1 (Prioritas Tinggi — Kontras, Lapisan z-index, Mobile Input, & Fokus Tunggal)**:
  - Menggelapkan latar tombol/badge/avatar berisi ke `emerald-700`/`800`, `amber-700`/`800`, `cyan-700`/`800`, dan `rose-700` agar teks putih memenuhi kontras WCAG 2.2 AA di mode terang dan gelap.
  - Menyeragamkan skala `z-index` (tooltip grafik `z-[20]`, header `z-30`, bottom nav `z-40`, `Modal` `z-50`/`z-[60]`, dropdown `z-[64]`/`z-[65]`, toast `z-[70]`), menetapkan ukuran input mobile 16 px (`text-base sm:text-sm`) dan area sentuh minimal 44 px, serta menghilangkan cincin fokus ganda pada kontrol pill.
- **Tahap 2 (Prioritas Sedang — Token *Slate Charcoal*, Tipografi, Visualisasi, & Aksesibilitas)**:
  - Menghapus seluruh hex gelap hardcoded pada komponen antarmuka dan menggantinya dengan token CSS (`--color-surface-code`, `--chart-slot-1..6`, `--chart-slot-other`), menaikkan teks non-cetak `< 12px` ke `text-xs` (kecuali badge mikro `StatusPill`), membatasi bobot teks maksimal `font-semibold` (600), serta menghapus `uppercase` dekoratif pada header/eyebrow.
  - Menambahkan komponen `FormField` (`components/common/FormField.tsx`) untuk pesan galat validasi inline (`LoginScreen`), *Tab/Shift+Tab focus trap* dan kunci gulir body di `Modal`, tabel dapat digulir keyboard di `Table`, `aria-live="polite"` di `ToastContainer`, tautan lompat ke `#main-content` di `App.tsx`, serta pengelompokan donat kategori `Dashboard` maksimal 6 irisan + `"Lainnya"` dengan ringkasan pembaca layar `.sr-only`.
- **Tahap 3 (Prioritas Rendah — Keselarasan Tata Letak, Teks UI, & *Lazy Load*)**:
  - Menyamakan padding horizontal header/main/footer (`px-4 sm:px-6 lg:px-8`), menyelaraskan urutan label menu utama `Navbar`, menghilangkan seluruh tanda pisah panjang (`—`) pada teks UI, serta memuat `StockInputModal` secara lazy (`React.lazy` + `ModalSkeleton`) di `CatalogV2Manager`.
- **Tahap 4 (Tiga Modal Cetak A4 — `PrintDocumentModal`, `PrintReportModal`, & `BatchLabelPrintModal`)**:
  - Merapikan bar kontrol layar `.no-print` memakai `ModalHeader`, `Segmented`, dan `Checkbox` bersama, mengganti `<h1>` kop surat ke `<h2>`/`<h3>`, serta mengonversi QR Code dan ikon kubus pada `BatchLabelPrintModal` ke elemen JSX `<svg>` murni tanpa `dangerouslySetInnerHTML`, sambil mempertahankan seluruh dimensi cetak fisik A4 `210mm × 296mm` dan label `190 × 89 mm`.

## 🛠️ [v1.4.1-ui-stage8b] - Komponen `Checkbox`, `Radio`, & `Switch` Bersama (Tahap 8B) - 2026-12-09
- **Komponen Baru `Checkbox`, `Radio`, & `Switch` (`frontend/src/components/common/`)**:
  - `Checkbox.tsx`: merender `<input type="checkbox">` asli (`peer sr-only`) dengan dukungan `label`, `description`, `indeterminate` (sinkron via `ref`), ukuran `sm`/`md`, nada warna `emerald`/`blue`, serta perluasan area sentuh mobile ≥ 44px (`min-h-[44px] sm:min-h-0` berlabel atau overlay sentuh `-inset-3.5 sm:inset-0` tanpa memperbesar tinggi baris tabel padat).
  - `Radio.tsx`: merender `<input type="radio">` asli dengan dukungan `label`, `description`, ukuran `sm`/`md`, dan nada warna `emerald`/`rose` berbasis token tema terang & *Slate Charcoal*.
  - `Switch.tsx`: merender `<input type="checkbox" role="switch">` asli (`aria-checked`) dengan thumb simetris, `statusText` (`ON`/`OFF`/`Aktif`/`Nonaktif`), track gelap berbasis token `--color-surface-elevated` + `--color-border-subtle` (tanpa hex gelap hardcoded maupun border putih), serta cincin fokus emerald dan status `disabled` yang jelas.
- **Migrasi 16 Berkas di 3 Grup Folder**:
  - **Grup 1 (`settings/`, `whatsapp/`, `users/`)**: `settings/TunnelSetupPanel.tsx`, `settings/DatabaseSetupPanel.tsx`, `whatsapp/WaConfigTab.tsx` (saklar master, 3 kejadian alert, saklar 4 slot penerima, & saklar dual gateway), `whatsapp/WaThresholdsTab.tsx`, dan `users/UserManagementTab.tsx` (19 slider `FeatureKey`).
  - **Grup 2 (`catalog/`, `stock/`)**: `catalog/ProductStockDetailScreen.tsx` (select-all `indeterminate` + baris), `catalog/CatalogManageTab.tsx` (10 checkbox tabel/kartu/daftar produk, kategori, assign anggota, & box dengan `stopPropagation`), `catalog/CatalogV2Manager.tsx` (4 radio), `catalog/CatalogImportModal.tsx` (2 radio), dan `stock/BoxContentModal.tsx` (2 checkbox item & non-SN).
  - **Grup 3 (Root `components/`)**: `ChecklistView.tsx`, `BatchLabelPrintModal.tsx`, `SNPatternSettingsModal.tsx` (4 checkbox), `WeeklyReport.tsx` (3 penandatangan), `SecurityReportModal.tsx` (daftar remediasi `tone="blue"`), dan `TicketIntegrationHub.tsx` (4 checkbox).
- **Tetap Individual**:
  - Tombol pilih roll kabel berbasis `<button>`/`IconButton` (`catalog/CableRollsModal.tsx`), kartu pilih kategori label klik (`BatchLabelPrintModal.tsx`), serta tombol toolbar `Pilih Semua` berbasis `Button` + ikon `CheckSquare`/`Square`.

## 🛠️ [v1.4.1-ui-stage8a] - Komponen `Tabs` & `Segmented` Bersama (Tahap 8A) - 2026-12-09
- **Komponen Baru `Tabs` & `Segmented` (`frontend/src/components/common/Tabs.tsx`)**:
  - Membungkus `SlidingTabsTrack` dan `SlidingTab` menjadi API deklaratif (`items`, `value`, `onChange`, `variant`: `'underline' | 'pill'`, `surface`, `tone`, `size`: `'xs' | 'sm' | 'md'`, `fullWidth`, `bordered`, `leadingSlot`, serta slot `icon`, `count`, `badge`, dan `disabled` per item).
  - Menggunakan token desain `--color-surface-*` dan `--color-border-*` (tanpa hex gelap hardcoded `dark:bg-[#...]`), hover eksklusif pointer presisi, `aria-selected` untuk `role="tablist"` (`Tabs`), dan `aria-pressed` untuk `role="group"` (`Segmented`), serta mempertahankan perpindahan konten instan tanpa menambah animasi baru.
- **Peningkatan `SlidingTabs.tsx` & `CardKit.tsx`**:
  - Menambahkan dukungan navigasi panah keyboard (`ArrowLeft`, `ArrowRight`, `Home`, `End`) dan *roving `tabIndex`* otomatis pada `SlidingTabsTrack`/`SlidingTab`, serta menyelaraskan token `HeroSegmentedTrack` dan `aria-pressed` pada `HeroSegmentedButton`.
- **Migrasi 13 Berkas (14 Kontrol Tab/Segmen)**:
  - **Katalog & Stok**: `catalog/CatalogDisplayControls.tsx`, `catalog/ProductStockDetailScreen.tsx`, `catalog/CableRollsModal.tsx`, `StockInOutModal.tsx`, dan `stock/StockInputModal.tsx`.
  - **Modal, Checklist, & Pengaturan**: `SecurityReportModal.tsx` (tab laporan & filter keparahan), `UserRoleSwitcher.tsx`, `WhatsAppConfigModal.tsx`, `GoLiveModal.tsx`, `ChecklistView.tsx` (*Inspection Phase*), `TicketIntegrationHub.tsx` (*Simulator Mode*), `users/UserActivityLogsTab.tsx`, dan `MobileAccessModal.tsx`.
- **Tetap Individual**:
  - Navigasi utama `Navbar.tsx` dan `MobileBottomNav.tsx` (memicu *View Transitions* & lekukan *spring*), `ThemeSelector.tsx` (`radiogroup` transisi tema 950 ms), serta grup tombol status baris alat di `ChecklistView.tsx`.

## 🛠️ [v1.4.1-ui-stage7b] - Komponen `Table` & `Pagination` Bersama (Tahap 7B) - 2026-12-09
- **Komponen Baru `Table` (`frontend/src/components/common/Table.tsx`)**:
  - Menyediakan primitif `Table`, `THead`, `TBody`, `Tr`, `Th`, dan `Td` berbasis elemen HTML `<table>` asli di dalam pembungkus `overflow-x-auto` tanpa `transform` (mendukung `scrollClassName="print:overflow-visible"` untuk cetak browser).
  - Menyediakan ukuran sel (`size`: `'sm' | 'md'`), pembatas sudut konsentris opsional (`framed` → `rounded-[var(--radius-inner)]`), `THead sticky`, `Td align` / `mono` (`font-mono tabular-nums`) / `nowrap`, serta penerusan penuh `ref` dan atribut `data-*` (termasuk `data-anim-item` untuk animasi stagger GSAP) langsung ke `<tr>` dengan hover terbatas pada perangkat pointer presisi (`@media(hover:hover) and (pointer:fine)`).
- **Komponen Baru `Pagination` (`frontend/src/components/common/Pagination.tsx`)**:
  - Komponen presentasi murni untuk navigasi halaman berbentuk pill (`Button`, `aria-label`, `aria-current="page"`, ellipsis otomatis untuk `pageCount > 7`, mode `compact`, `totalLabel`, serta pemilih jumlah per halaman `10`/`25`/`50`/`100` via `<Select>`).
- **Migrasi Grup A & Grup B (17 Berkas)**:
  - **Grup A (`users/`, `whatsapp/`, `settings/`, `reports/`, `stock/`)**: `users/UserActivityLogsTab.tsx` (header sticky), `whatsapp/WaLogsTab.tsx`, `whatsapp/WaThresholdsTab.tsx`, `settings/SystemCheckPanel.tsx`, dan `WeeklyReport.tsx`.
  - **Grup B (`catalog/` & Root)**: `catalog/CatalogDisplayControls.tsx` (membungkus `<Pagination>` dengan persistensi `localStorage` tetap utuh), `catalog/ProductStockDetailScreen.tsx`, `catalog/CatalogBrowseCategoriesTab.tsx`, `catalog/CatalogImportModal.tsx`, `catalog/CableRollsModal.tsx`, `catalog/CatalogBoxesTab.tsx`, `catalog/CatalogV2Manager.tsx`, `catalog/CatalogManageTab.tsx`, `GoLiveModal.tsx`, `SNPatternSettingsModal.tsx`, `TransactionHistory.tsx`, dan `TicketIntegrationHub.tsx`.
- **Tetap Individual (Sesuai Persetujuan)**:
  - Lembar cetak formal A4 (`reports/PrintReportModal.tsx`, `PrintDocumentModal.tsx`), matriks perbandingan 3-kolom kartu (`users/RoleMatrixTab.tsx`), serta daftar non-tabel berbasis baris/kartu `divide-y`.

## 🛠️ [v1.4.1-ui-stage7a] - Komponen `Card` & `CardInset` Bersama (Tahap 7A) - 2026-12-09
- **Komponen Baru `Card` & `CardInset` (`frontend/src/components/common/Card.tsx`)**:
  - Menstandarkan kartu permukaan dasar (`variant`: `'default' | 'inset' | 'flat'`) dengan satu node DOM root agar utilitas padding statis (`none`, `xs`, `sm`, `md`, `lg`, `xl`) berada di elemen yang sama dengan `.glass` / `.ui-concentric` dan penyelarasan `--r-pad` → `--radius-inner` di `index.css` bekerja konsisten.
  - Mendukung prop polimorfik `as` (`div`, `section`, `form`, dll.), penerusan `ref` dan atribut `data-anim-*` untuk animasi GSAP/Motion tanpa `transition-all`, serta `interactive` yang hanya menerapkan angkat hover pada perangkat pointer presisi (`@media(hover:hover) and (pointer:fine)`).
- **Migrasi Grup A (`settings/`, `whatsapp/`)**:
  - `settings/TunnelSetupPanel.tsx`, `settings/DatabaseSetupPanel.tsx`, `settings/SystemCheckPanel.tsx` (4 `Card`, 4 `CardInset`), dan `whatsapp/WaConfigTab.tsx` (4 `CardInset`).
- **Migrasi Grup B (`dashboard/`, `catalog/`, root `components/`, & 6 wrapper `embedded`)**:
  - **Dashboard & Laporan**: `Dashboard.tsx`, `dashboard/TrendAreaChart.tsx`, `dashboard/CategoryDonutChart.tsx`, `dashboard/TopMovingBarChart.tsx`, dan `WeeklyReport.tsx`.
  - **Operasional & Pengaturan**: `TransactionHistory.tsx`, `ChecklistView.tsx`, `SettingsHub.tsx`, dan `TicketIntegrationHub.tsx` (mempertahankan panel gelap *Live Response Inspector*).
  - **Katalog**: `catalog/ProductStockDetailScreen.tsx`, `catalog/CatalogBoxesTab.tsx`, `catalog/CatalogDisplayControls.tsx`, `catalog/CatalogManageTab.tsx`, `catalog/CatalogBrowseCategoriesTab.tsx`, dan `catalog/CatalogV2Manager.tsx`.
  - **Mode `embedded` Pengaturan**: `DataRestoreModal.tsx`, `SecurityReportModal.tsx`, `MobileAccessModal.tsx`, `SNPatternSettingsModal.tsx`, `UserRoleSwitcher.tsx`, dan `WhatsAppConfigModal.tsx`.
  - Menghapus radius hardcoded yang tidak perlu pada `.ui-inset` (seperti `rounded-2xl`, `rounded-[1rem]`, `rounded-[0.75rem]`) sehingga seluruh sudut dalam otomatis konsentris via `--radius-inner`, dan memastikan tidak ada sisa kartu manual yang terlewat di luar daftar pengecualian yang disetujui.

## 🛠️ [v1.4.1-ui-stage6] - Penyatuan `StatusPill` & `Spinner` Bersama (Tahap 6) - 2026-12-09
- **Perluasan `StatusPill` (`components/common/CardKit.tsx`)**:
  - Memperluas varian `StatusPillTone` (`emerald`/`success`, `amber`/`warning`, `rose`/`danger`, `info`/`cyan`, `blue`, `indigo`, `slate`, `dark`) berbasis token CSS semantik `--color-{success,warning,danger,info}-*` agar kontras mode terang & gelap memenuhi WCAG AA tanpa border putih.
  - Menambahkan opsi `size` (`xs` | `sm` | `md`), `bordered`, `mono`, dan `uppercase` secara *backward-compatible* untuk 13 pemakaian `StatusPill` sebelumnya.
- **Komponen Baru `Spinner` (`components/common/Spinner.tsx`)**:
  - Menyatukan seluruh ukuran spinner (`xs`: `w-3 h-3`, `sm`: `w-3.5 h-3.5`, `md`: `w-4 h-4`, `lg`: `w-6 h-6`) berbasis `<Loader2 className="animate-spin">` dengan pewarisan `currentColor`, label `sr-only` opsional (`role="status"`), dan ketahanan terhadap `prefers-reduced-motion: reduce`.
  - Mengganti `<Loader2>` di dalam `Button` & `IconButton` (`components/common/Button.tsx`) serta 5 spinner `<RefreshCw className="animate-spin">` di luar `Button` (`CatalogBoxesTab.tsx`, `ProductStockDetailScreen.tsx`, `BoxContentModal.tsx`, `BoxManagerModal.tsx`, `StockInputModal.tsx`) dengan `Spinner`.
- **Migrasi Pill Status & Label Semantik**:
  - Memigrasikan 30 pill/badge status & metadata manual ke `StatusPill` pada `users/UserManagementTab.tsx`, `users/UserApprovalsTab.tsx`, `users/RoleMatrixTab.tsx`, `UserRoleSwitcher.tsx`, `Navbar.tsx`, `PWAInstallButton.tsx`, `App.tsx`, `SNPatternSettingsModal.tsx`, `TrashModal.tsx`, `DownloadModal.tsx`, `GoLiveModal.tsx`, `SecurityReportModal.tsx`, `DataRestoreModal.tsx`, `BatchLabelPrintModal.tsx` (area `.no-print`), serta lencana metode HTTP `GET`/`POST` di `TicketIntegrationHub.tsx`.
  - Tetap mempertahankan komponen individual untuk tombol ubah kondisi dinamis `9px` (`BoxContentModal.tsx:662`), segmen filter/tab kapsul, titik indikator tanpa teks (`MobileBottomNav`, legenda chart/kondisi), counter notifikasi navbar/tab, chip antrean SN, lembar cetak A4 (`PrintDocumentModal.tsx:124`), header/inspector gelap khusus, dan `Skeleton`.

## 🛠️ [v1.4.1-ui-stage4d] - Penutup Tahap 4: Migrasi Modal Cetak, Modal Berisiko, Transaksi & 5 Modal `CatalogV2Manager` - 2026-12-08
- **Migrasi Modal Cetak ke `Modal` Bersama (Opsi A dengan Isolasi `@media print`)**:
  - `PrintDocumentModal.tsx` (`size="lg"`), `reports/PrintReportModal.tsx` (`size="xl"`), dan `BatchLabelPrintModal.tsx` (`size="xl"`, `!max-w-6xl`, kelas `.batch-label-modal-box.print-modal-panel`) kini memakai `components/common/Modal.tsx` dengan `closeOnBackdrop={false}` & `closeOnEsc={false}`.
  - Menambahkan aturan `@media print` pada `frontend/src/index.css` untuk `#root:has(.print-modal-panel)` dan `:is(.fixed.inset-0):has(> .print-modal-panel)` guna menyembunyikan seluruh non-modal (baik di root `App.tsx` maupun bersarang di dalam `WeeklyReport`) serta menetralkan `position: fixed`, `transform`, `animation`, `backdrop-filter`, `max-height`, dan `overflow` tanpa mengubah dimensi A4 `.print-sheet` (`210mm × 296mm`), `.report-print-container` (`12mm 15mm`), maupun kartu label `190 × 89 mm`.
- **Migrasi Modal Berisiko & Ledger (`layer="base"`, `z-50`)**:
  - `DataRestoreModal.tsx` (`size="md"`, `!max-w-2xl`, mempertahankan mode `embedded` pada `DatabaseSetupPanel` serta pembersihan `err: any` → `err: unknown`), `GoLiveModal.tsx` (`size="lg"`, `!max-w-3xl`, mempertahankan header Slate gelap & `SlidingTabsTrack`), serta modal *Detail Mutasi & Koreksi Audit* pada `TransactionHistory.tsx` (`size="md"`, `!max-w-lg`, mempertahankan validasi alasan `minLength={5}` dan stempel WIB).
- **Migrasi 5 Modal `CatalogV2Manager.tsx` yang Ditunda dari 4C (`catalog/CatalogV2Manager.tsx`)**:
  - Memigrasikan `editingProductTarget` (`size="md"`, `!max-w-lg`, mempertahankan `editProdPolaRef`, `editProdConfirmRef`, `editProdReauthRef`), `isAddJenisOpen` (`size="md"`), `editingJenis` (`size="md"`), `movingProductTarget` (`size="md"`), dan `categoryDeleteChoice` (`size="md"` di bawah `ConfirmDeleteModal` `layer="nested"` `z-[60]`), sekaligus membersihkan sisa `dark:bg-[#...]` dan border terang di dalam shell/header/footer seluruh modal Tahap 4D.
- **Audit Penutup Backdrop/Modal (`frontend/src`)**:
  - Seluruh modal dialog tengah telah termigrasi ke `Modal` bersama; elemen `fixed inset-0` yang sengaja tetap individual hanya `MobileInputScanSheet.tsx` (bottom sheet ber-gesture tarik), `Navbar.tsx` (`z-40` click-outside dropdown), dan `Skeleton.tsx` (`ModalSkeleton` fallback Suspense `z-[60]`).

## 🛠️ [v1.4.1-ui-stage4c] - Migrasi 7 Modal Stok & Katalog ke Komponen `Modal` Bersama - 2026-12-08
- **Migrasi 7 Modal Tahap 4C ke `components/common/Modal.tsx`**:
  - **Stok & Box**: `stock/StockInputModal.tsx` (`size="lg"`), `StockInOutModal.tsx` (`size="lg"`, `!max-w-3xl`, mempertahankan header Slate gelap & `SlidingTabs`), `stock/BoxContentModal.tsx` (`size="lg"`, `layer="base"` di bawah `ConfirmDeleteModal` `layer="nested"`), dan `stock/BoxManagerModal.tsx` (`size="md"`, `!max-w-lg`, sekaligus pembersihan `err: any` → `err: unknown`).
  - **Katalog & Roll Kabel**: `catalog/CableRollsModal.tsx` (`size="xl"`, `!max-w-5xl`, mempertahankan alur koreksi multi-roll `adjust-batch` + konfirmasi `"approve"` dan pembulatan sentimeter), `catalog/CatalogImportModal.tsx` (`size="xl"`, `!max-w-5xl`, mempertahankan pratinjau validasi & impor atomik), serta modal **Buat Produk Baru** pada `catalog/CatalogV2Manager.tsx` (`isAddProductOpen`, `size="md"`, mempertahankan ref `newProdPolaRef` dan validasi pola ID).
  - **Pelapisan Toast & Token Tema**: Memperbarui `ToastContainer.tsx` dari `z-50` menjadi `z-[70]` agar notifikasi toast selalu berada di atas modal `layer="base"` (`z-50`) maupun `layer="nested"` (`z-[60]` / `ConfirmDeleteModal` / `ModalSkeleton`). Seluruh 7 modal tetap mengunci `closeOnBackdrop={false}` dan `closeOnEsc={false}`, mempertahankan fokus & ref scan/SN, serta mengganti sisa `dark:bg-[#...]` dan border putih dengan token desain `--color-surface-inset` / `--color-border-subtle` / `--radius-inner`.
- **Ditunda ke Tahap 4C-2 & Tetap Individual**:
  - 5 modal lain di `catalog/CatalogV2Manager.tsx` (`editingProductTarget`, `isAddJenisOpen`, `editingJenis`, `movingProductTarget`, `categoryDeleteChoice`) ditunda ke **Tahap 4C-2** (batas maksimal 7 modal per tahap).
  - Panel/drawer inline di dalam `ProductStockDetailScreen.tsx` (`editingItem`, `moveTarget`, `deleteSjTarget`), `BoxContentModal.tsx` (`movingTarget`, `deletingStokTarget`, `editingConditionItem`), dan `CableRollsModal.tsx` (`selectedDetailRoll`) tetap individual karena berbentuk sub-panel inline, bukan dialog tengah `fixed`.

## 🛠️ [v1.4.1-ui-stage4b] - Migrasi 8 Modal Sederhana & Bertumpuk ke Komponen `Modal` Bersama - 2026-12-08
- **Migrasi 8 Modal Tahap 4B ke `components/common/Modal.tsx`**:
  - **Lapisan Bertumpuk (`layer="nested"`, `z-[60]`)**: `common/ConfirmDeleteModal.tsx` (`size="sm"`, mempertahankan konfirmasi ketik `"delete"`, alur re-autentikasi, dan `autoFocus`), `users/UserManagementTab.tsx` (`size="lg"`, modal *Atur Fitur Akun* dengan guard `isSavingFeatures`, `ModalHeader`/`ModalBody`/`ModalFooter`), serta `whatsapp/WaThresholdsTab.tsx` (`size="sm"`, modal *Atur Ambang Khusus* di atas `WhatsAppConfigModal`).
  - **Lapisan Dasar (`layer="base"`, `z-50`)**: `SNPatternSettingsModal.tsx` (`size="lg"`), `SecurityReportModal.tsx` (`size="xl"`), `WhatsAppConfigModal.tsx` (`size="xl"`), `UserRoleSwitcher.tsx` (`size="xl"`, kompatibel `ModalSkeleton` lazy di `App.tsx`), serta `PWAInstallButton.tsx` (`size="sm"`, `!max-w-sm`). Keempat modal pengaturan tetap mempertahankan mode `embedded` pada `SettingsHub`.
  - **Kesetaraan Perilaku & Token Tema**: Seluruh 8 modal secara eksplisit menetapkan `closeOnBackdrop={false}` dan `closeOnEsc={false}` agar tidak menambah jalur penutupan yang sebelumnya tidak ada, memakai `rounded-[var(--radius-inner)]` dan token `--color-surface-inset` / `--color-border-subtle` (menghapus `dark:bg-[#...]` dan border putih `border-slate-200` pada shell/header/footer).
- **Modal Ditunda (`4C/4D`) & Tetap Individual**:
  - 14 modal berisiko mutasi stok/ledger atau pemulihan/Go-Live (`TransactionHistory.tsx`, `StockInputModal.tsx`, `StockInOutModal.tsx`, `BoxContentModal.tsx`, `BoxManagerModal.tsx`, `CatalogImportModal.tsx`, `CableRollsModal.tsx`, 6 modal `CatalogV2Manager.tsx`, `DataRestoreModal.tsx`, `GoLiveModal.tsx`) ditunda ke Tahap 4C/4D; 3 modal cetak A4 dan `MobileInputScanSheet` tetap individual.

## 🛠️ [v1.4.1-ui-stage4a] - Komponen `Modal` Bersama & Migrasi 3 Modal Contoh - 2026-12-08
- **Komponen Baru `frontend/src/components/common/Modal.tsx`**:
  - Menstandarkan shell `Modal` (plus slot opsional `ModalHeader`, `ModalBody`, `ModalFooter`) dengan ukuran `sm`/`md`/`lg`/`xl`, lapisan `layer?: 'base' | 'nested'` (`z-50` / `z-[60]`), backdrop seragam `.ui-modal-backdrop backdrop-blur-xs`, panel `ui-surface-modal ui-concentric rounded-3xl border-[var(--color-border-default)]`, dan animasi masuk standar `animate-in fade-in zoom-in-95 duration-200` tanpa animasi keluar.
  - Menyertakan aksesibilitas `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, penutupan via `Escape` berbasis tumpukan modal aktif (hanya menutup modal teratas), klik backdrop aman (`onMouseDown` + `onClick`), dan pemulihan fokus ke pemicu saat tutup tanpa mencuri fokus dari elemen ber-`autoFocus` atau fokus otomatis ref di dalam panel.
- **Migrasi 3 Modal Contoh**:
  - `DownloadModal.tsx`: beralih ke `Modal` (`size="md"`), `ModalHeader`, `ModalBody`, `ModalFooter`, serta sudut dalam `--radius-inner`.
  - `TrashModal.tsx`: beralih ke `Modal` (`size="xl"`, `className="max-h-[85vh]"`), `ModalHeader`, `ModalBody`, `ModalFooter`, serta sudut dalam `--radius-inner` sambil menjaga toolbar cari & `Input`.
  - `MobileAccessModal.tsx`: beralih ke `Modal` (`size="lg"`), `ModalBody`, `ModalFooter`, serta sudut dalam `--radius-inner` pada mode dialog dengan tetap mempertahankan header gradien emerald dan mode `embedded` untuk `TunnelSetupPanel`.

## 🛠️ [v1.4.1-ui-stage3b4b] - Migrasi `FormControls` Batch 3B-4b & Penutup Tahap 3B (`ChecklistView`, `TicketIntegrationHub`) - 2026-12-08
- **Migrasi `Input` & `Select` pada 2 Berkas Terakhir Batch 3B-4b (31 kontrol dimigrasi; 5 checkbox dilewati)**:
  - `ChecklistView.tsx`: memigrasikan 9 kontrol (`7 Input`, `2 Select`) — identitas tas & catatan inspeksi (`:663, :676, :1063`), filter katalog & alat kustom `size="sm"` (`:701, :1187`), pilih produk/tas (`:714, :1045`), jumlah `number` (`:739`), dan nomor seri (`:758`) dengan mempertahankan nilai, urutan fase `KEBERANGKATAN`/`KEPULANGAN`, dan validasi; melewati 1 `<input type="checkbox">` filter kategori Alat (`:691`).
  - `TicketIntegrationHub.tsx`: memigrasikan 22 kontrol (`11 Input`, `11 Select`) — form simulator & baris item `size="sm"` (`:1136–:1382`, mempertahankan `readOnly={isQtyLocked}`, `min`/`step`/`max`, `parseFloat`/`parseInt`), buat API key baru (`:1608–:1673`), edit inline API key `size="sm"` (`:1881–:1917`), serta filter log integrasi `size="sm"` (`:2214–:2259`, wrapper `.relative` ikon `Search` utuh); melewati 4 `<input type="checkbox">` (`:1155, :1692, :1703, :1714`).
- **Audit Penutup Tahap 3B (`frontend/src`)**:
  - Total 49 elemen `<input>`/`<select>`/`<textarea>` manual tersisa (di luar 3 definisi primitif `common/FormControls.tsx` dan 2 komentar JSDoc `utils/timezone.ts`): 48 sengaja individual (36 checkbox, 6 radio, 4 input file, 2 kolom cari global `Navbar.tsx`) dan 1 kontrol di luar daftar cakupan sebelumnya (`catalog/CatalogDisplayControls.tsx:204` `<select>` *Batch Tampil*). Seluruh kontrol form aktif telah bebas dari `dark:bg-[#...]`.

## 🛠️ [v1.4.1-ui-stage3b4a] - Migrasi `FormControls` Batch 3B-4a (Auth, Keamanan, Audit, Laporan, Cetak Label) - 2026-12-08
- **Migrasi `Input` & `Select` pada 9 Berkas (24 kontrol dimigrasi; 11 kontrol dilewati)**:
  - `LoginScreen.tsx`: memigrasikan 4 `Input` (`:184` username, `:203` email, `:236` password, `:255` confirmPassword) dengan mempertahankan wrapper `.relative`, ikon kiri (`!pl-10 !pr-4 !py-2.5 !text-sm`), `ref`, `required`, serta alur masuk/reset kata sandi.
  - `common/ConfirmDeleteModal.tsx`: memigrasikan 2 `Input` konfirmasi ketik `"delete"` (`:177`, `mono`) dan verifikasi sandi (`:196`) tanpa mengubah logika `trim().toLowerCase() === 'delete'` maupun fokus kesalahan.
  - `UserRoleSwitcher.tsx`: memigrasikan `Input size="sm"` reset sandi (`:214`).
  - `TrashModal.tsx`: memigrasikan `Input` pencarian kotak sampah (`:101`, `!pl-9 !pr-3`, wrapper `.relative` ikon `Search` utuh).
  - `StockInOutModal.tsx`: memigrasikan `Input` pencarian SN/item berikon `Search` (`:626`, `mono !pl-9 !pr-3`, wrapper `.relative` & `Enter` scan utuh), melengkapi 9 kontrol lain dari Tahap 3A; melewati 1 `<input type="file">` scan foto (`:584`).
  - `TransactionHistory.tsx`: memigrasikan 2 `Input size="sm"` koreksi audit (`:612` alasan `minLength={5}` dan `:626` `datetime-local` `mono` WIB).
  - `WeeklyReport.tsx`: memigrasikan 6 `Input size="sm"` kop surat & penandatangan laporan (`:681, :692, :703, :727, :738, :751`), melewati 1 `<input type="checkbox">` ikuti nama akun login (`:759`).
  - `SNPatternSettingsModal.tsx`: memigrasikan 5 `Input size="sm"` (`:425` nama, `:441` contoh SN `mono`, `:473` format sederhana `mono`, `:493` regex lanjutan `maxLength={100}` `mono`, `:530` uji pola `mono`), melewati 4 `<input type="checkbox">` (`:510, :560, :570, :580`).
  - `BatchLabelPrintModal.tsx`: memigrasikan 1 `Select` (`:429` slot awal A4) dan 1 `Input` (`:459` `baseUrl` `mono`) di dalam sidebar `.no-print`, melewati 1 `<input type="checkbox">` titik potong (`:446`).
  - **Pengecualian tercatat**: `SecurityReportModal.tsx` (`:605` `checkbox`), `Navbar.tsx` (`:664, :848` pencarian global individual), dan `MobileInputScanSheet.tsx` (`:276` `input[type="file"]`).

## 🛠️ [v1.4.1-ui-stage3b3c] - Migrasi `FormControls` Batch 3B-3c (`CatalogV2Manager.tsx`) - 2026-12-08
- **Migrasi `Input`, `Select`, & `Textarea` pada `catalog/CatalogV2Manager.tsx` (35 kontrol dimigrasi; 4 radio dilewati)**:
  - **Filter Toolbar (`:1131`, `:1144`, `:1154`)**: memigrasikan 3 `Select` (`!w-auto`) tanpa mengubah penyaringan kategori/perputaran/jenis barang maupun state tampilan & paginasi.
  - **Modal Buat Produk Baru (`:1677–:1983`)**: memigrasikan 11 kontrol (`7 Input`, `3 Select`, `1 Textarea` `radius="inset"`), termasuk `newProdPolaRef` (`invalid`), input uji regex `size="sm"` (`!w-auto flex-1 min-w-0`), input panjang roll (`step="0.01" min="0.01"`), dan stok awal `pr-12` dalam wrapper `.relative`; melewati 2 `<input type="radio">` perputaran (`:1709`, `:1718`).
  - **Modal Ubah Produk & Aturan ID, Buat Kategori, Ubah Kategori, Pindah Produk, & Hapus Kategori (`:2054–:2654`)**: memigrasikan 21 kontrol (`13 Input`, `7 Select`, `1 Textarea` `radius="inset"`), termasuk field perubahan aturan ID terkunci `size="sm"` (`editProdAlasan`, `editProdConfirmRef`, `editProdReauthRef`), penghapusan `as any` menjadi union type eksplisit pada handler `Select` yang dimodifikasi, dan `Select size="sm"` tujuan pemindahan pada modal hapus kategori; melewati 2 `<input type="radio">` mode hapus kategori (`:2637`, `:2679`).

## 🛠️ [v1.4.1-ui-stage3b3b] - Migrasi `FormControls` Batch 3B-3b (`CatalogManageTab`, `ProductStockDetailScreen`) - 2026-12-08
- **Migrasi `Input` & `Select` pada 2 Berkas Katalog (12 kontrol dimigrasi; 12 checkbox dilewati)**:
  - `catalog/CatalogManageTab.tsx`: memigrasikan 2 `Select` (`:359` filter kategori produk dan `:396` tujuan pindah kategori massal dengan `className="!w-auto"`) dan 1 `Input` pencarian anggota kategori berikon `Search` (`:1089`, `size="sm"`, `className="pl-8 pr-3"`, wrapper `.relative` utuh), serta melewati 10 `<input type="checkbox">` pilih-massal (`:471, :558, :628, :816, :887, :953, :1117, :1244, :1309, :1368`).
  - `catalog/ProductStockDetailScreen.tsx`: memigrasikan 9 kontrol (`5 Input`, `4 Select`) seluruhnya `size="sm"` pada toolbar cari & filter status (`:531` `Input` `pl-8 pr-3` dengan debounce 220ms utuh, `:541` `Select` `!w-auto`), drawer ubah kondisi (`:620` `Select`, `:638` `Input`), drawer pindah box/produk/jumlah (`:693, :711` `Select`, `:732` `Input` `mono` `number`, `:749` `Input`), dan form hapus parsial stok jumlah (`:825` `Input` `mono` `number` `!w-24 !px-2.5` dengan pemanggilan `ConfirmDeleteModal` Tier 3 `"delete"` & `freeQty` tetap identik), serta melewati 2 `<input type="checkbox">` (`:1000`, `:1045`).

## 🛠️ [v1.4.1-ui-stage3b3a] - Migrasi `FormControls` Batch 3B-3a (`catalog/` Bagian 1) - 2026-12-08
- **Migrasi `Input` & `Select` pada `CatalogImportModal.tsx` & `CableRollsModal.tsx` (5 kontrol dimigrasi; 2 berkas tab tanpa kontrol form lokal)**:
  - `catalog/CatalogImportModal.tsx`: memigrasikan kolom URL Google Spreadsheet (`:319`) ke `Input` (`mono`, `type="url"`, `className="flex-1 min-w-0"`), dengan tetap mempertahankan penuh handler validasi URL/pratinjau serta melewati `<input type="file">` (`.xlsx`/`.csv` di `:296`) dan 2 `<input type="radio">` mode konflik (`:345`, `:357`).
  - `catalog/CableRollsModal.tsx`: memigrasikan 1 `Select` filter status (`:431`, `size="sm"`, `!w-auto`) dan 3 `Input` pada tab koreksi roll — sisa meter per roll (`:766`, `size="sm"`, `mono`, `invalid={Boolean(item.error)}`, `!w-28 !px-2.5 text-right tabular-nums`), alasan penyesuaian (`:811`, `ref={adjustReasonRef}`), dan kata konfirmasi `"approve"` (`:825`, `ref={confirmWordRef}`, `mono`) — sambil mempertahankan persis `step="0.01"`, `min`, `max`, `inputMode="decimal"`, pembulatan/konversi sentimeter, alur koreksi multi-roll (`adjust-batch`), `setCustomValidity`, dan konfirmasi `"approve"`.
  - `catalog/CatalogBoxesTab.tsx` dan `catalog/CatalogBrowseCategoriesTab.tsx`: diperiksa dan dikonfirmasi memiliki 0 kontrol `<input>`/`<select>`/`<textarea>` lokal (memakai pencarian global & `CatalogDisplayToolbar`, tidak diubah).

## 🛠️ [v1.4.1-ui-stage3b2] - Migrasi `FormControls` Batch 3B-2 (`stock/`, `reports/`) - 2026-12-08
- **Migrasi `Input`, `Select`, & `Textarea` pada 4 Berkas `stock/` (24 kontrol dimigrasi; `reports/` 0 kontrol)**:
  - `stock/StockInputModal.tsx`: memigrasikan 10 kontrol (7 `Input`, 2 `Select`, 1 `Textarea` `mono radius="sm"` pada SN roll kustom `:804`), termasuk kolom cari produk berikon `Search` (`:443`, wrapper `.relative` utuh) dan seluruh field ber-`ref`/`onKeyDown`/numeric/decimal (`:642`, `:718`, `:743`, `:767`, `:785`, `:856`) tanpa mengubah validasi, fokus pasca-scan, atau konversi meter/unit. Melewati 1 `<input type="file">` unggah foto scan (`:582`).
  - `stock/TransactionAttributionFields.tsx`: memigrasikan 4 kontrol (1 `Select` `actorId` `:105` dan 3 `Input` termasuk `readOnly/disabled` `:120`, `datetime-local` ber-`ref` & `invalid` `:138`, serta alasan atas nama `:166`) sambil mempertahankan penuh pemisahan `actor_id` vs `recorded_by`, `setCustomValidity`, dan konversi waktu WIB.
  - `stock/BoxContentModal.tsx`: memigrasikan 7 kontrol sub-dialog Pindah Box/Produk, Hapus Stok Non-SN, dan Ubah Kondisi (3 `Select` `size="sm"` di `:816, :835, :986` dan 4 `Input` `size="sm"` di `:855, :873, :928, :1004`), melewati 2 `<input type="checkbox">` pilih item/stok (`:631`, `:719`).
  - `stock/BoxManagerModal.tsx`: memigrasikan 3 `Input` `size="sm"` (cari box berikon `Search` `:121`, kode box `mono` `:152`, dan keterangan lokasi `:166`).
  - `reports/PrintReportModal.tsx`: diperiksa dan dikonfirmasi memiliki 0 kontrol `<input>`/`<select>`/`<textarea>` (tidak diubah).

## 🛠️ [v1.4.1-ui-stage3b1] - Migrasi `FormControls` Batch 3B-1 (`users/`, `whatsapp/`, `settings/`) - 2026-12-08
- **Migrasi `Input` & `Select` pada 5 Berkas (`users/`, `whatsapp/`, `settings/`)**:
  - `users/UserActivityLogsTab.tsx`: memigrasikan kolom cari log (`:208`) ke `Input` dengan `className="pl-8 pr-7"` tanpa mengubah wrapper `.relative`, ikon `Search`, maupun tombol hapus `IconButton`.
  - `whatsapp/WaConfigTab.tsx`: memigrasikan 10 `Input` (termasuk kolom cooldown berikon `Clock`, 2 input `time`, 2 ambang global, label/nomor 4 slot penerima, nama/URL/token dual gateway) serta 2 `Select` (`gatewayMode` & `provider` dengan `size="sm"`), sambil mempertahankan seluruh 6 checkbox/saklar ON/OFF (`sr-only peer`), tata letak slot, dan penanganan token/secret.
  - `whatsapp/WaThresholdsTab.tsx`: memigrasikan kolom cari matriks ambang dan 2 input ambang modal (`dark:bg-[#2a3445]` → token `--color-surface-input`) ke `Input size="sm"`.
  - `settings/TunnelSetupPanel.tsx`: memigrasikan input `CLOUDFLARE_TUNNEL_TOKEN` (`password`) dan `CLOUDFLARE_PUBLIC_URL` (`url`) ke `Input`.
  - `settings/SystemCheckPanel.tsx`: memigrasikan 3 `Input` termasuk URL publik berikon `Globe` (`pl-9 pr-3`) serta kolom kata sandi diagnostik dengan tombol lihat/sembunyikan (`pl-3 pr-9`) tanpa mengubah tata letak toggle `showTestPassword` atau wrapper `.relative`.
- **Konsistensi 3A & Pengecualian**:
  - Memverifikasi `users/CreateUserTab.tsx` (4 `Input` + 1 `Select`) dan `settings/DatabaseSetupPanel.tsx` (6 `Input`) dari Tahap 3A tetap konsisten; melewati 10 `<input type="checkbox">` (termasuk 4 saklar ON/OFF `sr-only peer`) sesuai cakupan.

## 🛠️ [v1.4.1-ui-stage3a] - Komponen Bersama `FormControls` (`Input`, `Select`, `Textarea`) & Migrasi 3 Berkas Contoh - 2026-12-08
- **Komponen Bersama `FormControls` (`frontend/src/components/common/FormControls.tsx`)**:
  - Membuat primitif `Input` (`rounded-full px-4`), `Select` (`rounded-full px-4`, panah bawaan browser konsisten tanpa wrapper tambahan), dan `Textarea` (`radius`: `'inner'` memakai formula `--r-outer`/`--r-pad` setara `--radius-inner`, serta `'modal'`, `'card'`, `'inset'`, `'sm'`) dengan dukungan React 19 `ref` sebagai prop, `size` (`sm` | `md`), `invalid`, `mono`, dan penerusan seluruh atribut native (`name`, `id`, `required`, `disabled`, `aria-*`, `data-*`).
  - Menyatukan latar & border melalui token CSS (`bg-[var(--color-surface-input)]`, `border-[var(--color-border-default)]`, `text-[var(--color-text-main)]`, `placeholder:text-[var(--color-text-muted)]`) tanpa hex hardcoded dan tanpa border putih, dengan cincin fokus sage-emerald konsisten (`focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30`), sambil tetap menjaga selektor `label:has(+ :is(input, select).rounded-full)` (`index.css:401-404`) dan validasi global `formValidation.ts`.
- **Migrasi 3 Berkas Contoh**:
  - `components/users/CreateUserTab.tsx`: 4 `Input` + 1 `Select` dimigrasi (validasi `shakeFormInvalidFields` & pesan galat tetap identik).
  - `components/settings/DatabaseSetupPanel.tsx`: 6 `Input` termasuk `password` & `number` dimigrasi (`checkbox` dilewati sesuai cakupan).
  - `components/StockInOutModal.tsx` (dipilih sebagai contoh ber-`Textarea` berisiko terendah dibanding `CatalogV2Manager.tsx` dan `StockInputModal.tsx`): 5 `Input` + 3 `Select` + 1 `Textarea` (`radius="modal"`) dimigrasi; `<input type="file">` (`:583`) dan input cari berikon (`:625`) tetap dipertahankan.

## 🛠️ [v1.4.1-ui-stage2d3] - Penyelarasan & Migrasi `Button` Batch 2D-3 (`Dashboard`, `dashboard/*`, `ChecklistView`, `TicketIntegrationHub`, `MobileInputScanSheet`) & Audit Global `<button>` - 2026-12-08
- **Penyelarasan `contrast` → `primary` & Konsistensi Footer Modal Batch 2D-3**:
  - Memetakan 3 tombol grafik/riwayat yang sebelumnya memakai `variant="contrast"` (`dark:bg-slate-100 dark:text-slate-900`) ke `variant="primary"` (`bg-slate-900 text-white dark:bg-emerald-600 dark:text-white`) pada `Dashboard.tsx:593` (*Semua Riwayat*), `dashboard/TrendAreaChart.tsx:178` (*Lihat Detail Mutasi*), dan `dashboard/TopMovingBarChart.tsx:93` (*Laporan Lengkap*), sehingga mode terang tetap slate gelap kontras tinggi dan mode gelap selaras dengan aksen sage-emerald tanpa pill putih mencolok.
  - Menyeragamkan 3 tombol `Batal` modal di `TicketIntegrationHub.tsx` (`:1725, :1833, :1920`) dari `variant="outline"` ke `variant="secondary"`, sambil mempertahankan penuh seluruh handler API key, salin token, guard `loading`, urutan fase `KEBERANGKATAN`/`KEPULANGAN` di `ChecklistView.tsx`, grafik Recharts, animasi `motion`/`CountUp`/`data-anim-*`, serta tata letak bottom-sheet & modal `MobileInputScanSheet.tsx`.
  - Total cakupan Batch 2D-3: 48 komponen `Button`/`IconButton` (41 `Button`, 7 `IconButton` seluruhnya ber-`aria-label`) di 9 berkas (`Dashboard.tsx`, 4 berkas `dashboard/*`, `ChecklistView.tsx`, `TicketIntegrationHub.tsx`, `MobileInputScanSheet.tsx`). Membiarkan utuh `Navbar.tsx`, `MobileBottomNav.tsx`, 3 `HeroSegmentedButton` rentang grafik, 4 `HeroTab` + 2 `SlidingTab`, 3 kartu KPI klik `BentoKpiTile`, 4 segmen bahasa kode di `TicketIntegrationHub.tsx`, serta 3 kartu opsi besar `<button>` di `MobileInputScanSheet.tsx`.
- **Audit Global Sisa `<button>` Manual (`frontend/src`)**:
  - Seluruh 49 kemunculan tag `<button` di `frontend/src` telah teraudit tuntas: 4 berasal dari primitif bersama (`Button.tsx` 2, `SlidingTabs.tsx` 1, `CardKit.tsx` 1), 45 merupakan kontrol individual yang memang sengaja dipertahankan (navigasi `Navbar`/`MobileBottomNav`, tab/segmen filter, kartu opsi/KPI, pemilih baris/mode stok, serta lencana mikro), dan **0** tombol CTA/aksi/ikon yang tersisa belum termigrasi.

## 🛠️ [v1.4.1-ui-stage2d2] - Penyelarasan & Migrasi `Button` Batch 2D-2 (`StockInOutModal`, `UserRoleSwitcher`, `SettingsHub`, `TransactionHistory`, `ReportsAndActivityView`, `WeeklyReport`) - 2026-12-08
- **Penyelarasan Varian, Konfirmasi Destruktif, & Kelas Cetak Batch 2D-2**:
  - Memetakan tombol `+ Keranjang` (mode Tanpa SN / sebelumnya `sky-600` / `info`) di `StockInOutModal.tsx:793` ke `variant="primary"`, serta mempertahankan penuh seluruh *handler* Barang Keluar (Keranjang Keluar, Meter FIFO, Keluar Roll Utuh), perhitungan stok, dan guard `submitting`/`disabled`.
  - Memperkuat tombol konfirmasi akhir hapus akun di `UserRoleSwitcher.tsx:222` memakai `variant={pendingAction.type === 'delete' ? 'danger' : 'primary'}` dan menyeragamkan tombol `Batal` di `UserRoleSwitcher.tsx:229` serta `TransactionHistory.tsx:633` ke `variant="secondary"`.
  - Menambahkan kelas `no-print` secara eksplisit pada 3 tombol kontrol `Button` di `WeeklyReport.tsx` (`:508, :638, :662`) sambil mempertahankan isolasi cetak A4 dan alur validasi koreksi audit `minLength={5}` di `TransactionHistory.tsx`.
  - Total cakupan Batch 2D-2: 38 komponen `Button`/`IconButton` (32 `Button`, 6 `IconButton` seluruhnya ber-`aria-label`) di 6 berkas, dengan sengaja melewati 16 tab/segmen (`SlidingTab`, `HeroTab`, `HeroSegmentedButton`) dan kartu `<button>` di `SettingsHub.tsx` (`:374, :417`).

## 🛠️ [v1.4.1-ui-stage2d1] - Penyelarasan & Migrasi `Button` Batch 2D-1 (`DataRestoreModal`, `GoLiveModal`, `MobileAccessModal`, `BatchLabelPrintModal`, `SecurityReportModal`, `PrintDocumentModal`, `SNPatternSettingsModal`, `PWAInstallButton`, `ConfirmDeleteModal`) - 2026-12-07
- **Penyelarasan Cetak, PWA, & Konsistensi Footer/Inline Batch 2D-1**:
  - Menempelkan kelas `no-print` secara eksplisit pada `className` seluruh komponen `Button`/`IconButton` di `BatchLabelPrintModal.tsx` (`:324, :333, :356, :639`) dan `PrintDocumentModal.tsx` (`:76, :85`) sambil mempertahankan wadah `.no-print` dan isolasi layout cetak A4.
  - Menyatukan tombol `Mengerti` di modal panduan iOS `PWAInstallButton.tsx:88` ke `variant="primary"` (`bg-slate-900 dark:bg-emerald-600`, bebas hex `dark:bg-[#3a465c]`) serta menyeragamkan tombol `Batal` hapus baris di `SNPatternSettingsModal.tsx:353` menjadi `variant="secondary"`.
  - Memverifikasi seluruh handler, urutan pemanggilan, logika `disabled`, guard `loading`/`submitting`, serta alur konfirmasi Tier 3 (`"delete"` + re-autentikasi) pada `DataRestoreModal.tsx`, `GoLiveModal.tsx`, dan `ConfirmDeleteModal.tsx`, serta memastikan `SecurityReportModal.tsx` tidak menyisakan tombol `dark:bg-blue-600` (dipetakan ke `secondary` dan `emerald`).
  - Total cakupan Batch 2D-1: 51 komponen `Button`/`IconButton` (35 `Button`, 16 `IconButton` seluruhnya ber-`aria-label`) di 9 berkas, serta sengaja melewati 8 `SlidingTab` (`GoLiveModal.tsx:116-170`, `SecurityReportModal.tsx:314-351`) dan 12 `<button>` terender non-aksi (kartu pilih URL & tab OS `MobileAccessModal.tsx`, pemilih jumlah label per lembar `BatchLabelPrintModal.tsx`, dan pill filter keparahan `SecurityReportModal.tsx`).

## 🛠️ [v1.4.1-ui-stage2c3] - Penyelarasan & Migrasi `Button` Batch 2C-3 (`CatalogV2Manager.tsx`) - 2026-12-07
- **Penyelarasan Tombol `info-soft` & Verifikasi `CatalogV2Manager.tsx` (2.749 baris)**:
  - Memetakan tombol `Kelola Roll Kabel` di panel dropdown 3 kartu produk (`CatalogV2Manager.tsx:939`) dari `variant="info-soft"` (cyan-soft) ke `variant="secondary"`, selaras dengan Batch 2C-1 & 2C-2 (total diff kode komponen: 1 baris di `CatalogV2Manager.tsx`).
  - Memverifikasi 36 komponen `Button`/`IconButton` (23 `Button`, 13 `IconButton` seluruhnya ber-`aria-label`) di seluruh 3 blok berkas: seluruh tombol `Batal`/`Tutup` modal memakai `variant="secondary"`, aksi utama modal memakai `variant="primary"`, pemicu hapus memakai `variant="danger-soft"` menuju `ConfirmDeleteModal` Tier 3 (`"delete"`), serta seluruh guard `loading` (`savingProductEdit`, `savingJenis`, `movingProdSubmitting`) dan handler mutasi/impor tetap utuh.
  - Sengaja melewati 9 `<button>` mentah non-aksi (3 kartu kondisi dropdown `:828, :852, :874`, 1 mikro-chip sugesti satuan `:1760`, 5 kartu pemilih mode stok/aturan ID `:1785, :1799, :1845, :2111, :2123`), 4 `HeroTab` sub-menu (`:995-1039`), 3 pembungkus baris/kartu produk klik (`:1231, :1329, :1419`), serta `CatalogDisplayToolbar`/`CatalogPaginationFooter` (`CatalogDisplayControls.tsx`).

## 🛠️ [v1.4.1-ui-stage2c2] - Penyelarasan & Migrasi `Button` Batch 2C-2 (`CatalogManageTab`, `ProductStockDetailScreen`) - 2026-12-07
- **Konsistensi Tombol Drawer & Penyelarasan Batch 2C-2**:
  - Menyeragamkan tombol `Batal` dan `Tutup` pada seluruh drawer inline (`editingItem`, `moveTarget`, `deleteSjTarget`) di `ProductStockDetailScreen.tsx` menjadi `variant="secondary"`, serta memetakan tombol `Kelola Roll Kabel` dari `variant="info-soft"` ke `variant="secondary"` agar konsisten dengan aksi sekunder lainnya.
  - Mempertahankan penuh seluruh handler mutasi dan aksi destruktif (hapus tunggal/parsial/penuh/massal, pindah unit/Storage Box/produk, ubah kondisi, konfirmasi `ConfirmDeleteModal` Tier 3 dengan kata `"delete"`), logika `disabled`, dan guard `loading`/`submitting` (`bulkMovingProducts`, `assigningMembers`, `savingCondition`, `moveSubmitting`).
  - Total cakupan Batch 2C-2: 58 tombol aksi `Button`/`IconButton` di 2 berkas (`CatalogManageTab.tsx` 37, `ProductStockDetailScreen.tsx` 21 aksi + 2 kontrol pagination `Prev`/`Next`); sengaja melewati 3 tab kondisi `SlidingTab` (`All Stock`, `New / Good`, `Damaged` di `ProductStockDetailScreen.tsx:498-512`) dan toolbar/pagination bawaan `CatalogDisplayControls.tsx` (di luar cakupan).

## 🛠️ [v1.4.1-ui-stage2c1] - Penyelarasan & Migrasi `Button` Batch 2C-1 (`CatalogBoxesTab`, `CatalogBrowseCategoriesTab`, `CatalogImportModal`, `CableRollsModal`) - 2026-12-07
- **Penyelarasan Tombol `cyan-600` (`CableRollsModal.tsx`) & Verifikasi Batch 2C-1**:
  - Memetakan tombol CTA `Sesuaikan N Roll` dan submit `Simpan Penyesuaian (N Roll)` di `CableRollsModal.tsx` dari varian `info` (`bg-cyan-600`) ke `variant="primary"` (`bg-slate-900 dark:bg-emerald-600`), serta tombol baris `Koreksi` dari `variant="info-soft"` ke `variant="secondary"`, sambil mempertahankan penuh alur koreksi multi-roll, guard `submittingAdjust`, validasi alasan, dan konfirmasi kata `"approve"`.
  - Memastikan handler atomik dan guard `loading`/`disabled` pada `CatalogImportModal.tsx` (`handlePreview` dan `handleCommit`) tetap utuh, serta seluruh `IconButton` di keempat berkas memiliki `aria-label`.
  - Total cakupan Batch 2C-1: 42 tombol `Button`/`IconButton` di 4 berkas (`CatalogBoxesTab.tsx` 9, `CatalogBrowseCategoriesTab.tsx` 17, `CatalogImportModal.tsx` 6, `CableRollsModal.tsx` 10); sengaja melewati 3 kartu metrik kondisi (`CatalogBrowseCategoriesTab.tsx:655-685`), 2 segmen tab sumber impor (`CatalogImportModal.tsx:247-278`), dan baris pemilih roll kiri (`CableRollsModal.tsx:697-725`).

## 🛠️ [v1.4.1-ui-stage2b] - Penyelarasan & Migrasi `Button` Batch 2B (`stock/`, `reports/`) - 2026-12-07
- **Konsistensi Tombol Footer Modal & Penyelarasan Batch 2B**:
  - Menyeragamkan seluruh tombol `Batal` pada footer form/sub-modal ke `variant="secondary"` di `BoxManagerModal.tsx` dan `BoxContentModal.tsx`, dengan mempertahankan seluruh handler mutasi stok, urutan pemanggilan, dan guard `submitting` / `movingSubmitting` (prop `loading` pada `Button` otomatis menonaktifkan tombol saat proses berlangsung).
  - Total cakupan Batch 2B (`stock/`, `reports/`): 34 tombol `Button`/`IconButton` di 4 berkas (`BoxManagerModal.tsx`, `BoxContentModal.tsx`, `StockInputModal.tsx`, `PrintReportModal.tsx`) + `TransactionAttributionFields.tsx` tanpa tombol; sengaja melewati 4 tombol segmen mode input (`StockInputModal.tsx:514-561`) dan 1 badge kondisi mini (`BoxContentModal.tsx:648-655`).

## 🛠️ [v1.4.1-ui-stage2a] - Penyelarasan & Migrasi `Button` Batch 2A (`users/`, `whatsapp/`, `settings/`) - 2026-12-07
- **Varian `warning` (`Button.tsx`) & Penyelarasan Batch 2A**:
  - Menambahkan varian `warning` (`bg-amber-600 text-white`) pada `frontend/src/components/common/Button.tsx` dan menerapkannya pada tombol toggle `DEMO_MODE` di `SystemCheckPanel.tsx`.
  - Memetakan tombol `Atur Fitur` di `UserManagementTab.tsx` ke `variant="secondary"` (aturan tombol biru/indigo ad-hoc) dan mengganti status tombol konfirmasi `Hapus Token` di `TunnelSetupPanel.tsx` menggunakan prop `loading={isSaving}`.
  - Total cakupan Batch 2A (`users/`, `whatsapp/`, `settings/`): 40 tombol `Button`/`IconButton` di 10 berkas (plus `RoleMatrixTab.tsx` tanpa tombol) dan 1 blok 4 segmen tab filter (`UserActivityLogsTab.tsx:231`) yang sengaja dilewati.

## 🛠️ [v1.4.1-ui-stage2] - Migrasi Menyeluruh Komponen Bersama `Button` & `IconButton` (Tahap 2) - 2026-12-07
- **Perluasan Varian & Token `Button` / `IconButton` (`frontend/src/components/common/Button.tsx`, `frontend/src/index.css`)**:
  - Menambahkan varian semantik & kontras pada `Button`: `emerald-soft`, `amber`, `amber-soft`, `info`, `info-soft`, dan `contrast`, serta pada `IconButton`: `emerald-soft`, `amber-soft`, dan `info-soft` dengan kontrol border halus bebas hex hardcoded di tema gelap.
  - Menambahkan token CSS semantik `--color-warning-hover`, `--color-warning-border`, serta `--color-info-bg/fg/hover/border` pada mode terang dan gelap *Slate Charcoal* (`frontend/src/index.css`).
- **Migrasi 47 Berkas Fitur Lanjutan (`frontend/src/components/**`, `App.tsx`)**:
  - Memigrasikan seluruh tombol aksi, tombol modal/batal/simpan, dan tombol ikon di layar utama, navbar, laporan, checklist tas, manajemen user, konfigurasi WhatsApp, integrasi tiket, form stok masuk/keluar, manajemen roll kabel, serta seluruh layar/tab katalog (`CatalogV2Manager.tsx`, `CatalogManageTab.tsx`, `CatalogBrowseCategoriesTab.tsx`, `ProductStockDetailScreen.tsx`, `CatalogBoxesTab.tsx`, `CatalogDisplayControls.tsx`, `CatalogImportModal.tsx`) ke `Button` dan `IconButton`.
  - Pengecualian disengaja dipertahankan pada kontrol non-tombol aksi standar: tab segmen pill (`SlidingTabs`, filter pill inline), kartu opsi/metrik/mode besar, selector baris daftar roll kiri, mikro-chip sugesti teks, tombol tengah navigasi bawah mobile (`MobileBottomNav.tsx`), dan tautan `<a>` eksternal.

## 🛠️ [v1.4.1-ui-stage1] - Komponen Bersama `Button` & `IconButton` (Tahap 1) - 2026-12-06
- **Komponen Bersama `Button` & `IconButton` (`frontend/src/components/common/Button.tsx`)**:
  - Menyatukan komponen tombol kapsul (`rounded-full`) dengan varian `primary` (`bg-slate-900 dark:bg-emerald-600`), `emerald` (`bg-emerald-600`), `secondary`, `outline`, `ghost`, `link`, `danger`, dan `danger-soft`, ukuran (`xs`/`sm`/`md`/`lg`), `leftIcon`, `rightIcon`, `fullWidth`, status `loading` dengan spinner kecil `animate-spin` + `disabled` otomatis, serta `IconButton` dengan prop wajib `aria-label`.
  - Efek hover dikunci khusus perangkat penunjuk mouse (`@media (hover: hover) and (pointer: fine)`), mematuhi aturan *zero-pill border* di tema gelap, dan membaca token CSS baru pada `frontend/src/index.css` (`--color-btn-secondary-bg/hover/fg`, `--color-btn-outline-bg/hover`, `--color-btn-ghost-hover`, `--color-success-hover/border`, `--color-danger-hover/border`).
- **Migrasi Sampel Tahap 1 (`LoginScreen.tsx`, `DownloadModal.tsx`, `TrashModal.tsx`)**:
  - Memigrasikan seluruh tombol pada ketiga berkas contoh ke `Button` dan `IconButton` tanpa mengubah perilaku fungsional aplikasi.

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
