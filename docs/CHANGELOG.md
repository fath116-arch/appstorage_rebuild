# CHANGELOG.md - Riwayat Versi & Perubahan FieldOps IT

![Version](https://img.shields.io/badge/version-v1.4.1-emerald.svg)

Semua perubahan penting dan riwayat rilis proyek **FieldOps IT** dicatat secara kronologis dalam file ini.

---

## 🛠️ [v1.4.2-session-hardening] - Penguatan Keamanan Sesi & Panel Perangkat Aktif - 2026-12-20
- **Batas Waktu & Kuota Sesi**: Access token **15 menit** dengan rotasi otomatis, idle **6 jam**, batas mutlak **12 jam**, kuota maksimal **2 perangkat aktif per akun**, dan migrasi `22_v142_session_hardening.sql` (`access_token_hash`).
- **Penguatan Cookie, Token, & Origin**: Validasi penuh hash token dan `device_id_hash` wajib (`timingSafeEqual`), penghapusan token dari `localStorage` & respons JSON, penghapusan cookie duplikat lama, atribut cookie aman (`HttpOnly; Secure; SameSite=None; Partitioned` pada HTTPS), verifikasi `Origin` untuk mutasi berbasis cookie, dan auto-refresh *single-flight*.
- **UI Perangkat & Sesi Aktif**: Panel `ActiveSessionsPanel.tsx` tersedia untuk seluruh pengguna (tab **Active Sessions** & dropdown profil) maupun Admin/Developer (modal per akun di `UserManagementTab.tsx`) beserta pencatatan log aktivitas terkait.

## 🛠️ [v1.4.2-period-report-unify] - Penyatuan Sidebar Reports & Activity serta Judul Dinamis Period Report - 2026-12-20
- **Penghapusan Menu Duplikat `Weekly Reports`**:
  - Menghapus pintasan `Weekly Reports` dari grup *Alat Operasional* di `AppSidebar.tsx`; menu utama **`Reports & Activity`** kini mempertahankan sub-tab terakhir yang dibuka dan tetap disorot aktif untuk kedua sub-tab.
- **Label `Period Report` & Judul Dinamis**:
  - Menambahkan helper `getPeriodReportLabels(mode)` di `DashboardPeriodFilter.tsx` dan menerapkannya pada `ReportsAndActivityView.tsx`, `WeeklyReport.tsx`, `PrintReportModal.tsx`, `excelExporter.ts`, serta `TransactionHistory.tsx` (baris subjudul `Periode:` bersanitasi CWE-1236).
  - Memperbarui tajuk hasil pencarian global di `Navbar.tsx` menjadi **`Period Report`** dan menyelaraskan `docs/UI_ANIMASI.md` serta `docs/STATUS.md`.

## 🛠️ [v1.4.2-theme-phase-2e2b] - Migrasi Layar Katalog ke Token Semantik - 2026-12-20
- **Migrasi 5 Berkas Katalog**:
  - Memigrasikan `CatalogBoxesTab.tsx`, `ProductSummaryTable.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogManageTab.tsx`, dan `CatalogV2Manager.tsx` ke token/alias `@theme inline` tanpa mengubah tata letak, radius, animasi, logika, maupun area cetak.
  - Menurunkan aksen emerald dekoratif pada angka stok/item aktif, eyebrow pengantar, ikon folder/header modal (`Pencil`, `ArrowRightLeft`), dan kode pola ID menjadi netral (`text-fg`/`text-fg-muted`/`text-fg-label`), serta menyeragamkan kotak ikon header Kartu 01–04 di `CatalogManageTab.tsx` ke `bg-inset border border-line text-fg-muted`.
- **Allowlist & Dokumentasi**:
  - Mengurangi `scripts/lint-colors-arbitrary.allowlist.json` dari 8 menjadi 3 berkas tersisa (`SNPatternSettingsModal.tsx`, `StockInputModal.tsx`, `TicketIntegrationHub.tsx`; 28 temuan); aturan inti `lint:colors` tetap 0 temuan.

## 🛠️ [v1.4.2-theme-phase-2e2a] - Migrasi Komponen Fondasi, Dashboard, Modal Kecil, & Penyeragaman Pola Bersama - 2026-12-20
- **Migrasi 11 Komponen ke Token Semantik**:
  - Memigrasikan `Modal.tsx`, `Card.tsx`, `AlertBanner.tsx`, `Pagination.tsx`, `Dashboard.tsx`, `CategoryDonutChart.tsx`, `TopMovingBarChart.tsx`, `BoxManagerModal.tsx`, `UserApprovalsTab.tsx`, `WhatsAppConfigModal.tsx`, dan `TrashModal.tsx` ke token/alias `@theme inline` tanpa mengubah API prop, tata letak, radius, animasi, logika, maupun area cetak.
  - Menurunkan ikon header dekoratif emerald di `BoxManagerModal.tsx` dan `WhatsAppConfigModal.tsx` menjadi `bg-inset text-fg-sub`.
- **Penyeragaman Pola Bersama**:
  - Menerapkan `.ui-modal-header` (`MobileAccessModal`, `BatchLabelPrintModal`), `.ui-header-chip` (`BatchLabelPrintModal`), dan `.ui-logo-tile` (`UserRoleSwitcher`, `App.tsx`, `LoginScreen`, `AppSidebar`). Kotak wadah terminal di `GoLiveModal` dan `SecurityReportModal` dilewati karena berisi prosa & `<pre>` bersarang.
- **Allowlist & Dokumentasi**:
  - Mengurangi `scripts/lint-colors-arbitrary.allowlist.json` dari 19 menjadi 8 berkas tersisa; aturan inti `lint:colors` tetap 0 temuan.

## 🛠️ [v1.4.2-theme-phase-2e1] - Token & Kelas Pola Warna Bersama serta Aturan Lint `[var(--color-` - 2026-12-20
- **Role Token Baru & Kelas Bersama (`palette.ts`, `index.css`, `PalettePreview.tsx`)**:
  - Menambahkan 14 role semantik baru (`surface-nested`, `modal-header-*`, `header-chip-*`, `header-icon-*`, `code-*`, `logo-tile-*`), alias `@theme inline` pelengkap, kelas bersama (`.ui-modal-header`, `.ui-header-chip`, `.ui-header-icon`, `.ui-code-block`, `.ui-logo-tile`), serta kartu pratinjau di `/dev/palette` dengan nilai identik terang/gelap.
- **`StatusPill` & Pembersihan `[var(--color-` (`CardKit.tsx`, `UserRoleSwitcher.tsx`, komponen Fase 2B/2C/2D)**:
  - Menambahkan `tone="accent"` dan `tone="neutral"` pada `StatusPill` (`emerald`/`slate` tetap utuh), menerapkan kelas bersama pada kecocokan persis, serta mengganti seluruh `[var(--color-...)]` pada berkas termigrasi ke alias `@theme inline`.
- **Aturan Lint & Dokumentasi (`scripts/lint-colors.mjs`, `scripts/lint-colors-arbitrary.allowlist.json`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Menambahkan penjaga lint `[var(--color-` dengan allowlist sementara terpisah (19 berkas, 132 temuan); `scripts/lint-colors.allowlist.json` tetap kosong dan pengecualian cetak/QR tidak berubah.

## 🛠️ [v1.4.2-reports-pagination] - Batch Tampil & Pagination Bergaya Catalog pada Reports & Activity - 2026-12-19
- **Batch Tampil & Pagination (`WeeklyReport.tsx`, `TransactionHistory.tsx`)**:
  - Menambahkan bilah **Batch Tampil** (`10/25/50/100`, default **25**) dan navigasi **Pagination** bergaya Catalog pada kedua tab dengan penyimpanan terpisah di `localStorage` (`reports_weekly` & `reports_activity`), reset halaman otomatis saat filter berubah, `no-print` untuk cetak, serta ekspor Excel/CSV tetap mencakup seluruh data terfilter pada periode aktif.

## 🛠️ [v1.4.2-reports-period-filter] - Filter Periode Tersinkron pada Reports & Activity - 2026-12-19
- **Filter Popover Tersinkron (`DashboardPeriodFilter.tsx`, `ReportsAndActivityView.tsx`, `WeeklyReport.tsx`, `TransactionHistory.tsx`, `backend/src/routes/reports.ts`)**:
  - Menerapkan tombol **Filter** popover (**Mingguan**, **Bulanan**, **Tahunan**, **Semua Waktu**; default **Bulan berjalan** WIB) yang tersinkron antara **Weekly Report** dan **Activity Log**.
  - Memperluas `GET /api/reports/weekly` agar menerima rentang `dateFrom`/`dateTo`/`label` tervalidasi (selain `?week=` lama), memperbarui KPI dan nama berkas ekspor sesuai periode aktif, serta menampilkan peringatan `AlertBanner` saat batas tampilan tercapai (500 / 1.000 transaksi).

## 🛠️ [v1.4.2-home-stock-in-and-period-filter] - Tombol Barang Masuk & Filter Periode Fleksibel di Home - 2026-12-19
- **Tombol `Barang Masuk` & Filter Popover (`DashboardPeriodFilter.tsx`, `Dashboard.tsx`, `DashboardKpiCards.tsx`, `TrendAreaChart.tsx`, `TopMovingBarChart.tsx`)**:
  - Menambahkan tombol **Barang Masuk** di samping **Keluarkan Barang** di Home (terjaga izin `stock_in_out`) serta mengganti segmen `7 / 14 / 30 Hari` menjadi tombol **Filter** dengan popover pilihan **Mingguan**, **Bulanan** (default bulan berjalan WIB), dan **Tahunan**.
  - Grafik tren arus barang otomatis diagregasi **per bulan** saat filter **Tahun** dipilih dan **per hari** untuk **Bulan** / **Minggu**, dengan pengambilan data sesuai rentang tanggal dari API (batas 500 transaksi).

## 🛠️ [v1.4.2-theme-two-modes] - Penyederhanaan Pemilih Tema (Light/Dark) & Otomatis Ikuti Sistem - 2026-12-19
- **Penghapusan Opsi `System` (`ThemeContext.tsx`, `ThemeSelector.tsx`, `AppSidebar.tsx`)**:
  - Pemilih tema kini hanya menampilkan **Light** dan **Dark** (2 kolom) dan toggle cepat sidebar terlipat beralih langsung **Light ↔ Dark**. Sebelum pengguna memilih manual (termasuk bila `localStorage` masih menyimpan nilai lama `'system'`), aplikasi terus mengikuti perubahan tema sistem perangkat secara langsung.

## 🛠️ [v1.4.2-server-only-infra-cleanup] - Penghapusan Download Source Code, Cadangan Data, & Pengaturan Web Database/Tunnel - 2026-12-19
- **Penghapusan Download Source Code & Cadangan Data**:
  - Menghapus `DownloadModal.tsx`, `DataRestoreModal.tsx`, `projectDownloader.ts`, menu sidebar & tautan footer unduh `.ZIP`, tombol **Pulihkan Data Cadangan** di katalog, paket `jszip`/`@types/jszip`, rute `GET /api/backup/inventory/download`, serta cron backup harian di `backend/src/server.ts`.
- **Database & Cloudflare Tunnel Read-Only**:
  - Menghapus formulir konfigurasi `.env`, tombol simpan/hapus, dan endpoint `POST /api/setup/database` serta `POST /api/setup/tunnel`; menyisakan tampilan status koneksi read-only (+ panduan QR ponsel untuk Tunnel) dan memperbarui label izin `setup_database` / `setup_tunnel`.

## 🛠️ [v1.4.2-theme-phase-2d-complete] - Migrasi Token Semantik Batch 3+4 & Penutup Fase 2D (`lint:colors` Ketat) - 2026-12-19
- **Migrasi 12 Komponen `reports-dashboard` & `users-wa-settings`**:
  - Memigrasikan `TransactionHistory.tsx`, `BatchLabelPrintModal.tsx` (chrome layar saja; area cetak A4 tetap utuh), `ChecklistView.tsx`, `WeeklyReport.tsx`, `TrendAreaChart.tsx`, `UserActivityLogsTab.tsx`, `UserManagementTab.tsx`, `RoleMatrixTab.tsx`, `WaConfigTab.tsx`, `WaLogsTab.tsx`, `WaThresholdsTab.tsx`, dan `SystemCheckPanel.tsx` ke token semantik lengkap beserta penurunan aksen emerald dekoratif (60-30-10).
- **Alias Baru (`index.css`, `PalettePreview.tsx`)**:
  - Menambahkan `--color-toast`, `--color-chart-inflow`, dan `--color-chart-outflow` pada `@theme inline` dan memperbarui `/dev/palette`.
- **Penutup Fase 2D (`scripts/lint-colors.allowlist.json`, `scripts/lint-colors.mjs`, `AGENTS.md`, `docs/TEMA_DAN_DESAIN.md`)**:
  - Mengosongkan allowlist (`[]`), menyederhanakan `MIGRATED_FILES`, menambah pengecualian cetak/QR terarah `BatchLabelPrintModal.tsx`, serta menyinkronkan aturan token semantik di `AGENTS.md` dan `docs/TEMA_DAN_DESAIN.md`.

## 🛠️ [v1.4.2-catalog-table-only] - Mode Tampilan Tabel Tunggal & 3 Kolom Mobile di Seluruh Sub-Tab Catalog - 2026-12-18
- **Penghapusan Mode Kartu & Daftar Ringkas (`CatalogDisplayControls.tsx`)**:
  - Menghapus pengalih mode tampilan **Kartu / Tabel Padat / Daftar Ringkas** di seluruh layar **Catalog**, menyisakan indikator jumlah data dan pemilih **Batch Tampil** (`10 / 25 / 50 / 100`).
- **Tabel Grid Responsif Lintas Sub-Tab (`CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `CatalogManageTab.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menjadikan **Tabel** sebagai tampilan tunggal pada **Products**, **Categories** (daftar kategori & produk kategori), **Storage Boxes**, serta **Manage & Settings** (Kartu 01/02/03) dengan tata letak **3 kolom pas layar mobile (`< 768px`) tanpa gulir horizontal** sambil mempertahankan `CatalogSummaryCards` dan dropdown 3 kondisi pada baris Products.

## 🛠️ [v1.4.2-mobile-staggered-cards] - Tata Letak Kartu Staggered 2 Kolom & Urutan Animasi Mobile - 2026-12-18
- **Komponen `MobileStaggeredGrid` & `BentoKpiTile` Responsif (`MobileStaggeredGrid.tsx`, `CardKit.tsx`, `Skeleton.tsx`, `useStaggerIn.ts`)**:
  - Menyusun kartu pada layar mobile (`< 640px` / `< 768px`) dalam tata letak **staggered 2 kolom** berurutan baca kiri-ke-kanan dengan tinggi mandiri (`items-start`), tata letak tile KPI mobile yang lebih ringkas, skeleton KPI 2 kolom, serta pengurutan animasi `orderStaggerTargets` agar stagger `motion` mengalir kiri-ke-kanan.
- **Cakupan Layar Mobile (`DashboardKpiCards.tsx`, `CatalogSummaryCards.tsx`, `CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `CatalogBoxesTab.tsx`, `ChecklistView.tsx`, `WeeklyReport.tsx`, `TransactionHistory.tsx`, `SettingsHub.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menerapkan kartu staggered mobile pada kartu KPI (**Home**, **Catalog**, **Bag Check**, **Reports**, serta bento `1 + 2` **Activity Logs**), tampilan **Kartu** di **Products**, **Categories**, dan **Storage Boxes** (dengan `useStaggerIn`), **5 Produk Teratas**, serta strip kesehatan & 8 kartu modul **Settings**.

## 🛠️ [v1.4.2-expanding-push-sidebar] - Expanding Sidebar Desktop/Tablet + Hover Tooltip & Push Sidebar Mobile dengan Slide Down/Up Bottom Nav - 2026-12-18
- **Expanding Sidebar & Header Ringkas (`AppSidebar.tsx`, `Navbar.tsx`, `App.tsx`, `index.css`)**:
  - Mengganti *floating dropdown* menu utama dengan **Expanding Sidebar permanen** pada Desktop/Tablet (`72px` ↔ `260px`, simpan di `localStorage`) berisi dua grup datar (**Navigasi Utama** & **Alat Operasional**) tanpa sub-dropdown, dilengkapi **tooltip kustom hover Desktop** (`motion` 120 ms, koordinat fixed agar tidak terpotong gulir) serta bar atas yang lebih ringkas.
- **Push Sidebar Mobile & Slide Down/Up `MobileBottomNav` (`AppSidebar.tsx`, `MobileBottomNav.tsx`, `App.tsx`, `docs/UI_ANIMASI.md`)**:
  - Menerapkan **Push Sidebar** (`276px`) di layar `< 768px` dengan animasi dorong kanvas utama dan sinkronisasi **slide down / slide up** pada `MobileBottomNav` (menghormati `prefers-reduced-motion`) untuk menghilangkan tumpang-tindih navigasi di mobile.

## 🛠️ [v1.4.2-integration-stock-parity] - Paritas Pembacaan Stok Standar & `roll_meter` pada API Integrasi - 2026-12-18
- **Pembacaan Stok Terpadu (`ticketInventoryService.ts`, `ticketIntegration.ts`, `cableTicketIntegration.ts`)**:
  - Menambahkan `GET /api/integrasi/ticket/stock` (`/barang`, `/produk`) dan opsi `?include_all=true`/`?mode_stok=...` pada `/api/integrasi/ticket/jenis-kabel` agar barang standar (`serial`/`per_id` & `quantity`/`jumlah`) maupun `roll_meter` terbaca lengkap; memperluas `GET /api/tickets/stock` dengan filter `tracking`/`modeStok`, `jenisId`, `inStockOnly`, `limit=200` (`all` hingga `1000`), `hasMore`, serta perbaikan deteksi item non-roll saat `roll_status = ''` di `/consume`.
- **Paritas PostgreSQL, MariaDB, MemoryStore, & Dokumentasi (`catalogService.ts`, `postgresCompat.ts`, `21_v142_integration_pg_parity.sql`, `stockMemory.ts`, `catalogMemory.ts`, `TicketIntegrationHub.tsx`, `INTEGRASI_TIKET.md`, `DEPLOY.md`)**:
  - Menormalkan `mode_stok`, status aktif/kondisi case-insensitive, `roll_status` kosong (`''` -> `NULL`), koersi numerik PostgreSQL, `TABLE_CONFLICT_KEYS` integrasi tiket, pencarian `LOWER(...) LIKE ?` di `/api/tickets/logs`, dan sinkronisasi dokumentasi UI & REST API.

## 🛠️ [v1.4.2-postgres-compat-fix] - Perbaikan Aktivasi Mode Demo, Refresh Aktivitas (`GROUP BY`), & Kompatibilitas PostgreSQL - 2026-12-17
- **Perbaikan Aktivasi Mode Demo & Upsert (`postgresCompat.ts`, `database.ts`, `migrator.ts`, `backupService.ts`)**:
  - Mengkualifikasi kolom target di ekspresi `DO UPDATE SET` untuk mencegah ambiguitas `EXCLUDED`, memilih target konflik natural bila `id` tidak disisipkan, memetakan nullability & `DEFAULT` pada `MODIFY COLUMN`, memelihara indeks `idx_stok_jumlah_is_demo`, menormalisasi `INT8`, dan menyinkronkan sequence `SERIAL` setelah migrasi/restorasi.
- **Perbaikan Refresh Aktivitas (`GROUP BY`) & Standarisasi SQL (`activityLogService.ts`, layanan backend, `SystemCheckPanel.tsx`)**:
  - Melengkapi kolom hasil join (`u.name`, `u.username`, `u.role`, `ur.name`, `up.name`) pada `GROUP BY` `ActivityLogService.getLogs()`, mengganti literal petik ganda menjadi petik tunggal `'...'`, mengirim boolean murni untuk kolom `BOOLEAN`, dan menyelaraskan label diagnostik PostgreSQL/MariaDB.

## 🛠️ [v1.4.1-catalog-product-table] - Tabel Produk Ringkas 5/3 Kolom & Menu Aksi (⋮) di Catalog - 2026-12-10
- **Komponen Tabel Produk (`components/catalog/ProductSummaryTable.tsx`)**:
  - Menambahkan `ProductTableHeader` dan `ProductTableRow` dengan grid 5 kolom desktop (`>= 768px`: `Nama Produk`, `Jumlah Total`, `Normal`, `Rusak`, `Aksi ⋮`) dan 3 kolom mobile (`< 768px`: `Produk`, `Total`, `Kondisi / Aksi` dengan label bertumpuk `Normal X`/`Rusak Y` non-klik + tombol `⋮` ≥ `44px`) tanpa gulir horizontal.
  - Menyematkan menu aksi `⋮` (`rounded-3xl`, animasi `motion` 150 ms, klik-luar & `Esc`, disaring izin `catalog_manage`) untuk `Edit Produk`, `Pindahkan Produk`, dan `Hapus Produk` (`ConfirmDeleteModal`).
- **Integrasi Layar Catalog (`components/catalog/CatalogV2Manager.tsx`, `docs/UI_ANIMASI.md`)**:
  - Mengganti mode **Tabel Padat** menjadi tampilan bawaan tab **Products** (`catalog_produk_v2`) sambil mempertahankan mode **Kartu**, **Daftar Ringkas**, dropdown 3 kartu kondisi, animasi `useStaggerIn`, serta skeleton pemuatan tabel.

## 🛠️ [v1.4.1-nav-refresh-sync] - Persistensi Navigasi Saat Refresh, Status Data Terupdate, & Auto-Refresh 5 Menit - 2026-12-10
- **Persistensi Navigasi Lintas Refresh (`utils/navigationState.ts`, `InventoryContext.tsx`, `CatalogV2Manager.tsx`, `ChecklistView.tsx`)**:
  - Menyinkronkan tab utama, sub-tab (`Catalog`, `Bag Check`, `Reports & Activity`), seksi `Settings`, dan rincian produk (`?product=...&cond=...`) ke URL query string + `sessionStorage` dengan fallback RBAC serta event `popstate`, sehingga browser reload (`F5`) dan klik **Refresh** tidak kembali ke `Home`.
- **Komponen Status Data & Waktu Refresh WIB (`common/DataSyncStatus.tsx`, `CardKit.tsx`, `Navbar.tsx`, `utils/timezone.ts`)**:
  - Menampilkan status sinkronisasi, jam terakhir refresh (`HH:MM:SS WIB` + usia relatif), serta jadwal **Auto-refresh tiap 5 menit** secara seragam pada Top Bar (`md+`), Master Dropdown Footer, dan `PageHeroCard`.
- **Pembaruan Latar Belakang 5 Menit Penuh (`InventoryContext.tsx`, `Dashboard.tsx`, `WeeklyReport.tsx`, `CatalogV2Manager.tsx`, `ProductStockDetailScreen.tsx`, `SettingsHub.tsx`)**:
  - Menjalankan auto-refresh otomatis tiap 5 menit tanpa saklar nonaktif dan menyinkronkan ulang data sekunder di layar aktif melalui `syncRevision` secara senyap.

## 🛠️ [v1.4.1-ui-conformance] - Kesesuaian Sistem UI, Kontras WCAG 2.2 AA, Aksesibilitas, & Modal Cetak A4 - 2026-12-09
- **Kesesuaian Aturan Desain & UI (`TEMA_DAN_DESAIN.md` & `UI_ANIMASI.md`)**:
  - **Tahap 1**: Memenuhi kontras WCAG 2.2 AA pada tombol/badge/avatar berisi (`emerald-700`/`800`, `amber-700`/`800`, `cyan-700`/`800`, `rose-700`), menstandarkan skala `z-index` (header `z-30`, dropdown `z-[64]`/`z-[65]`, toast `z-[70]`, tooltip Recharts `z-[20]`), ukuran input mobile 16 px (`min-h-[44px]`), dan fokus border tunggal.
  - **Tahap 2**: Menghapus seluruh hex gelap hardcoded di komponen ke token `--color-*` / `--chart-slot-*`, menaikkan teks non-cetak ke ≥ 12 px dan bobot ≤ 600, menambahkan `FormField`, *focus trap* + kunci gulir `Modal`, gulir keyboard `Table`, `aria-live="polite"` toast, tautan lompat `#main-content`, serta pengelompokan donat kategori maksimal 6 irisan + `"Lainnya"` dengan ringkasan `.sr-only`.
  - **Tahap 3**: Menyamakan padding `px-4 sm:px-6 lg:px-8` header/main/footer, menyelaraskan daftar menu `Navbar`, menghapus em-dash (`—`) pada teks UI, dan memuat `StockInputModal` secara lazy di `CatalogV2Manager`.
  - **Tahap 4**: Menggunakan `ModalHeader`, `Segmented`, dan `Checkbox` di kontrol `.no-print` pada `PrintDocumentModal`, `PrintReportModal`, dan `BatchLabelPrintModal`, menyesuaikan hierarki heading kop surat (`h2`/`h3`), dan mengganti string `dangerouslySetInnerHTML` QR & ikon kubus menjadi JSX `<svg>` murni tanpa mengubah ukuran fisik A4 (`210mm × 296mm` / `190 × 89 mm`).

## 🛠️ [v1.4.1-ui-stage8b] - Komponen `Checkbox`, `Radio`, & `Switch` Bersama (Tahap 8B) - 2026-12-09
- **Komponen Baru `Checkbox`, `Radio`, & `Switch` (`frontend/src/components/common/Checkbox.tsx`, `Radio.tsx`, `Switch.tsx`)**:
  - Membungkus elemen `<input>` HTML asli (`peer sr-only`) dengan dukungan `label`, `description`, `indeterminate`, `size` (`sm`/`md`), nada `emerald`/`blue`/`rose`, target sentuh mobile ≥ 44px tanpa mengubah tinggi baris tabel padat, serta token desain terang & *Slate Charcoal* tanpa border putih atau hex hardcoded.
  - Memigrasikan 16 berkas pada 3 grup folder (`settings/`, `whatsapp/`, `users/`, `catalog/`, `stock/`, dan root `components/`), sambil mempertahankan picker non-input di `CableRollsModal.tsx`, `BatchLabelPrintModal.tsx`, dan tombol toolbar `Pilih Semua` tetap individual.

## 🛠️ [v1.4.1-ui-stage8a] - Komponen `Tabs` & `Segmented` Bersama (Tahap 8A) - 2026-12-09
- **Komponen Baru `Tabs` & `Segmented` (`frontend/src/components/common/Tabs.tsx`)**:
  - Menyatukan sub-tab dan segmen mode/filter di luar `PageHeroCard` berbasis `SlidingTabs` (`items`, `value`, `onChange`, `size`, `fullWidth`, `ariaLabel`, slot `icon`/`count`/`badge`, dan token *Slate Charcoal* tanpa `dark:bg-[#...]`).
  - Memperluas `SlidingTabs.tsx` (`ArrowLeft`/`ArrowRight`/`Home`/`End` + *roving `tabIndex`*) serta `HeroSegmentedTrack`/`HeroSegmentedButton` di `CardKit.tsx` (`aria-pressed` & token desain).
  - Memigrasikan 13 berkas (`CatalogDisplayControls`, `ProductStockDetailScreen`, `CableRollsModal`, `StockInOutModal`, `StockInputModal`, `SecurityReportModal`, `UserRoleSwitcher`, `WhatsAppConfigModal`, `GoLiveModal`, `ChecklistView`, `TicketIntegrationHub`, `UserActivityLogsTab`, `MobileAccessModal`), sementara `Navbar`, `MobileBottomNav`, `ThemeSelector`, dan status baris `ChecklistView` tetap individual.

## 🛠️ [v1.4.1-ui-stage2] - Migrasi Menyeluruh Komponen Bersama `Button` & `IconButton` - 2026-12-07
- **Komponen Bersama `Button` & `IconButton` (`frontend/src/components/common/Button.tsx`, `frontend/src/index.css`)**:
  - Menyatukan primitif tombol pill (`rounded-full`) dengan 14 varian `Button` (`primary` `bg-slate-900 dark:bg-emerald-600`, `emerald`, `emerald-soft`, `secondary`, `outline`, `ghost`, `link`, `danger`, `danger-soft`, `amber`, `amber-soft`, `info`, `info-soft`, `contrast`), ukuran `xs`/`sm`/`md`/`lg`, prop `loading` (spinner `animate-spin` tetap berputar saat `prefers-reduced-motion` + `disabled` otomatis), `leftIcon`/`rightIcon`, `fullWidth`, dan `IconButton` (`aria-label` wajib).
  - Menambahkan token CSS `--color-btn-*`, `--color-success-hover/border`, `--color-warning-hover/border`, `--color-info-*`, dan `--color-danger-hover/border` tanpa hex gelap hardcoded dan dengan hover eksklusif perangkat mouse (`@media (hover: hover) and (pointer: fine)`).
- **Cakupan Migrasi (`50` Berkas)**:
  - Menuntaskan migrasi Tahap 1 (`LoginScreen.tsx`, `DownloadModal.tsx`, `TrashModal.tsx`) dan Tahap 2 di seluruh komponen `App.tsx`, navigasi, modal, grafik, laporan, checklist tas, settings, user accounts, WhatsApp, integrasi tiket, stok/box/kabel roll, serta seluruh modul katalog, sambil menjaga tab segmen, kartu opsi bento, selector baris, mikro-chip, dan tautan eksternal tetap terpisah.

## 🚀 [v1.4.1] - Restyle UI Bento & Mobile Floating Notch, Concentric Corners & Isolasi Splash 1,3 Detik, Sliding Tabs & View Transitions, Tema Gelap Slate Charcoal + Layered Shadow WCAG AA, Validasi Formulir Global, & Navigasi `Home` - 2026-12-05
Merangkum 5 commit GitHub pasca-`v1.4.0` (`867f63c`, `7d1ee38`, `c681ded`, `fafcf05`, `a49dc66`) serta sinkronisasi versi ke **`v1.4.1`**:
- **1. Sistem Desain Baru, *Concentric Nested Rounded Corners*, & Isolasi Layar Pembuka (`867f63c`, `7d1ee38`, `a49dc66`)**:
  - Kartu utama solid (`.glass`, `--radius-card: 2rem`), aturan sudut konsentris `r_inner = max(0px, r_outer - padding)` (`.ui-concentric`, `.ui-inset`, `.ui-skeleton-nested`), normalisasi modal/dropdown `rounded-3xl`, kontrol pill + `label:has(...)`, serta kit komponen (`CardKit`, `Skeleton`, `CountUp`, `PageEnter`).
  - Layar pembuka `#app-splash` diisolasi **khusus pra-login** (`data-skip-splash="1"`) dengan durasi minimal **`1,3 detik`** (`MIN_VISIBLE_MS = 1300`) untuk menyelesaikan animasi `sp-text-shimmer`; reload pasca-login (`F5`) maupun tombol **Refresh** langsung mempertahankan header dan merender `AppShellSkeleton` / `PageSkeleton` shimmer penuh.
- **2. Animasi `motion`, *Sliding Tabs*, Geser Konten, & *View Transitions* (`c681ded`, `867f63c`)**:
  - Mengganti transisi tab ke highlight spring bersama (`SlidingTabsTrack` / `SlidingTab`), menambahkan geser konten horizontal antar-subtab (`TabSlideView`), animasi lingkaran melebar *View Transitions API* saat pindah menu (`750 ms`) dan ganti tema (`950 ms`), serta bar navigasi bawah mobile *floating notch* (`MobileBottomNav.tsx`) di mana nama menu hanya tampil pada tab aktif dengan tombol tengah tetap **Input & Scan** (`MobileInputScanSheet.tsx`). Seluruh animasi menghormati `prefers-reduced-motion`.
- **3. Overhaul Tema Gelap *Slate Charcoal*, *Layered Shadow* 4 Tingkat, & Kontras WCAG AA (`fafcf05`)**:
  - Mengganti kanvas gelap menjadi *Slate Charcoal* bertingkat tanpa hitam pekat (`#181d26` Layer 0 hingga `#3a465c` Layer 4+), menambahkan `.ui-shadow-1` s/d `.ui-shadow-4` beserta kelas elevasi permukaan, menurunkan saturasi palet *sage-emerald* (`#4c9475`) & grafik secara moderat, serta meningkatkan kontras teks/ikon hingga **WCAG AA (`>= 4.5:1`)**.
- **4. Penyempurnaan Settings UI, Validasi Formulir Global, Navigasi `Home`, & UX Writing (`a49dc66`, `fafcf05`)**:
  - Menambahkan validasi visual global (`formValidation.ts`: batas/bayangan hijau `[data-field-valid="true"]` saat valid, goyang merah `ui-field-shake` 420 ms + `[data-field-invalid="true"]` + auto-fokus saat kosong/salah, tanpa tooltip bawaan browser) di seluruh formulir halaman, `SettingsHub`, dan modal.
  - Mengubah menu utama `Dashboard` → **`Home`**, menyeragamkan label menu/dropdown/sub-tab ke bahasa Inggris ringkas, dan menyelaraskan teks operasional/validasi/empty state Bahasa Indonesia sesuai `UX_WRITING.md`.
- **5. Sinkronisasi Versi `1.4.1` & Verifikasi**:
  - Memperbarui versi di `package.json` (root, `backend/`, `frontend/`), `version.ts`, `/api/health`, `BackupService`, serta seluruh dokumentasi root & `docs/`. Terverifikasi via `npm run lint`, `npm run build`, dan suite pengujian `backend/src/tests/`.
- **6. Optimasi Performa, Aksesibilitas, & Konfigurasi Lighthouse (T1–T8)**:
  - Menambahkan landmark `<main id="main-content">` di `LoginScreen.tsx`, memecah bundel via `React.lazy` (`Dashboard`, `InventoryCatalog`, `StockInputModal`, `StockInOutModal`, `MobileInputScanSheet` + preload pasca-login) & impor dinamis `excelExporter.ts`, memuat Google Fonts non-blokir (`index.html`), membuat `logo-128.webp` (128×128 px) untuk komponen UI, menambah cache 30 hari aset statis non-`/assets/` (`server.ts`), mengembalikan `200 { success: false, user: null }` pada `GET /api/auth/me` pra-login (`routes/auth.ts`), menonaktifkan `devOptions` PWA & mengatur `build.target: 'es2022'` (`vite.config.ts` tanpa `maximumFileSizeToCacheInBytes`), mengabaikan `frontend/dev-dist/` di `.gitignore`, dan memperbaiki `Dockerfile`.

---

## 🚀 [v1.4.0] - Penghapusan Total Tipe Varian, Dropdown 3 Kartu Kondisi & Layar Stok 3-Tab Produk, Satuan Roll vs Meter Kabel Konsisten, Konsolidasi Dropdown Utama, & Startup Database Bersih + Demo Mode - 2026-12-03
- **0. Konsolidasi Dropdown Utama & Penghapusan Dropdown `Tools` (`Navbar.tsx`)**:
  - Menghapus dropdown **`Tools`** di kanan atas header, menghapus seluruh kelompok lipat pada **Dropdown Utama** kiri atas, memasukkan item alat langsung ke dalam daftar datar Dropdown Utama terurut berdasarkan frekuensi akses (`Dashboard` → `Katalog` → `Log Aktifitas` → `Checklist Tas` → `Laporan` → `Cetak Label A4` → `Ekspor Excel` → `Akses HP & QR Code` → `Download ZIP` → `Setting`), serta memfokuskan **Dropdown Profil** kanan atas khusus akun & sesi.
- **1. Penghapusan Total Fitur & Tabel `Tipe Varian` (`19_v140_remove_tipe_variant.sql`, `CatalogService`, `StockService`, `CableStockService`)**:
  - Menghapus tabel `tipe`, `tipe_nilai`, dan tabel historis `request` melalui migrasi `19_v140_remove_tipe_variant.sql`. Hierarki inventori disederhanakan menjadi **`jenis` → `produk` → `item` / `stok_jumlah`** dengan atribut aturan ID & mode stok (`sumber_id`, `mode_stok`, `prefix_id`, `pola_id`, `roll_length_default`, `id_dikunci`) langsung di tabel `produk` serta `cable_produk_id` di tabel `transaksi`.
  - Menghapus file sisa `v1.3.5` yang tidak terpakai dan menyelaraskan `CONFIRMATION_TIERS` (tanpa `request_approve`, `request_reject`, `delete_type`).
- **2. Dropdown 3 Kartu Kondisi & Layar Stok Produk 3-Tab (`CatalogV2Manager.tsx`, `CatalogBrowseCategoriesTab.tsx`, `ProductStockDetailScreen.tsx`)**:
  - Klik **Produk** di Katalog membuka dropdown 3 kartu: **Jumlah Total** (`stok_total`), **Baru / Normal** (hanya kondisi **`Baru`** + **`Baik`**), dan **Rusak** (`stok_rusak`).
  - Mengklik kartu langsung membuka **`ProductStockDetailScreen.tsx`** (halaman penuh di dalam tab Katalog) pada tab yang sesuai (`Semua Stok`, `Baru / Normal`, atau `Rusak`) melalui endpoint `GET /api/stock/products/:id/items`.
- **3. Satuan Kabel Roll vs Meter Konsisten (`StockInOutModal.tsx`, `TransactionHistory.tsx`, `WeeklyReport.tsx`, `WhatsappAlertService`)**:
  - Katalog & WA Alert mengevaluasi kabel `roll_meter` dalam satuan **Roll aktif (`UTUH + TERBUKA`)** disertai sub-info **Total Meter**.
  - **Masuk** membaca satuan **`Roll`**; **Keluar** gudang memilih **Roll Utuh** (`POST /api/stock/cable/out-rolls`, menolak roll `TERBUKA`) atau **Meter FIFO** (`POST /api/stock/cable/out`); feed Riwayat & Laporan menyesuaikan pembacaan historis tanpa memodifikasi log asli.
- **4. Startup Database Bersih (`is_demo = 0`) & Mode Demo Terisolasi (`DemoDataService`, `is_demo = 1`)**:
  - Startup pertama kali hanya menyemai **`pengaturan`**, **`wa_config`**, dan **4 akun awal** (`auth_seed.json`), sedangkan contoh kategori/produk/box/roll/transaksi/API key dipindahkan sepenuhnya ke `DemoDataService` (`is_demo = 1`).
- **5. Verifikasi**: Seluruh **29/29 test suite `backend/src/tests/*.ts` LULUS 100%**, `npm run lint` bersih, & `npm run build` sukses.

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

## 🚀 [v1.3.1.0] - Sistem Stok Kabel Roll & Meter (`roll_meter`), Koreksi Multi-Roll, Notifikasi WA Detail Roll & Meter, & Integrasi Tiket Dual Route - 2026-11-30
- **1. Skema & Layanan Inti Roll Kabel (`17_v1310_cable_roll_meter.sql`, `cableStockService.ts`, `catalogService.ts`)**:
  - Menambahkan mode stok **`roll_meter`** pada `tipe` (`roll_length_default`), kolom panjang/status roll pada `item` (`length_initial`, `length_remaining`, `roll_status`: `UTUH`/`TERBUKA`/`HABIS`, `opened_at`), tabel `cable_usage_entries`, dan kolom audit `transaksi` (`source`, `external_ref`, `cable_tipe_id`, `on_behalf_of_user_id`, `tx_status`, `stok_minus`, `deficit_meters`, `requested_meters`, `active_ticket_key`) dengan kalkulasi integer-cm presisi & `withTipeLock`.
  - Pemotongan FIFO otomatis memprioritaskan roll `TERBUKA` paling sedikit tersisa lalu roll `UTUH` terlama; defisit meter tetap tercatat aktif (`stok_minus = 1`) dan tampil di Dashboard Admin/Developer.
- **2. Manajemen Multi-Roll, Input/Output, & Migrasi Kabel Legacy (`CableRollsModal.tsx`, `CableLegacyMigrationModal.tsx`, `StockInputModal.tsx`, `StockInOutModal.tsx`, `TechnicianRequestsView.tsx`, `FieldTripChecklistModal.tsx`, `Dashboard.tsx`)**:
  - Mendukung penambahan banyak roll baru sekaligus (`POST /api/stock/cable/in`), pemakaian meter desimal (`POST /api/stock/cable/out`) & Request Teknisi, penyesuaian stok **1 hingga 2+ roll sekaligus dalam 1 transaksi atomik** (`POST /api/stock/cable/rolls/adjust-batch`) dengan konfirmasi Tier-2 `"approve"`, pembatalan ke roll asal via rute tiket, serta migrasi stok kabel legacy (`POST /api/catalog/cable/migrate`).
- **3. Notifikasi WhatsApp Kabel Berjenjang (`whatsappAlertService.ts`, `templates.ts`, `WaThresholdsTab.tsx`)**:
  - Evaluasi ambang dalam satuan **meter** (`tipe > produk > global`, cooldown 15 menit) dengan rincian pesan WA memuat **Roll Utuh**, **daftar Roll Terbuka per meter**, dan **Total Meter Tersisa**.
- **4. Integrasi Tiket Dual Route (`ticketIntegration.ts`, `cableTicketIntegration.ts`, `TicketIntegrationHub.tsx`)**:
  - Mendukung `roll_meter` pada **`/api/tickets/*`** (`/stock`, `/consume`, `/refund` kembali ke roll asal) sekaligus rute khusus **`/api/integrasi/ticket/jenis-kabel`**, **`POST /api/integrasi/ticket/pemakaian-kabel`** (idempoten + upsert bila meter berubah + validasi `USER_NOT_FOUND`), dan **`DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id`**.
- **5. Verifikasi**: `v1310CableRollMeter.test.ts` beserta seluruh suite regresi, `npm run lint`, dan `npm run build` lulus 100%.

---

## 🚀 [v1.3.0.2] - Perbaikan Pencarian Stok Multi-Token (`?search=modem/zte`), Paritas Adapter Memori, & Sinkronisasi UI/Web `v1.3.0.2` - 2026-11-29
- **1. Perbaikan Pencarian Stok Multi-Token (`GET /api/tickets/stock`)**:
  - Memecah query `?search=` dan alias `?q=` berdasarkan pemisah `/[\s/,|-]+/` agar pencarian lintas kolom seperti `modem/zte` cocok terhadap `sku`, `TIPE-<id>`, nama produk, nama varian, kategori, catatan, kode `boxKode`, maupun Serial Number aktif (`kode_id`).
- **2. Paritas Migrasi, Memori, & Simulator (`migrator.ts`, `memoryStore.ts`, `legacyMemory.ts`, `ticketIntegration.ts`)**:
  - Mendaftarkan `16_v1211_ticket_idempotency.sql` pada `MIGRATION_FILES`, menambah store `ticket_consumptions` + `crypto.timingSafeEqual` SHA-256 pada `legacyMemory.ts`, dan mencegah log ganda saat replay idempoten di `/api/tickets/simulate`.
- **3. Sinkronisasi UI, Tampilan Versi Web, & Dokumentasi (`TicketIntegrationHub.tsx`, `version.ts`, `docs/`)**:
  - Memperbarui pengecekan respons `ok`/`duplicate`, pemilihan SN aktif otomatis & kunci `quantity = 1` pada Simulator, tampilan versi web `v1.3.0.2` di `version.ts` & `/api/health`, serta memperbarui `docs/INTEGRASI_TIKET.md`, `docs/DATA.md`, `docs/STATUS.md`, dan `docs/DEPLOY.md`.
- **4. Verifikasi**: `v1210TicketAndCatalog.test.ts` (**30/30 LULUS**), `v1211TicketEnhancements.test.ts` (**22/22 LULUS**), `npm run lint`, & `npm run build` lulus 100%.

---

## 🚀 [v1.3.0.1] - Idempotensi Konsumsi Tiket, Aturan Ketat Serial Number, Kontrak JSON Baru (`/api/tickets/*`), & Kode Galat Semantik - 2026-11-29
- **1. Idempotensi Konsumsi Tiket (Zero-Reset Migration `16_v1211_ticket_idempotency.sql`)**:
  - Menambahkan tabel `ticket_consumptions` (`ticket_id PRIMARY KEY`, `response_json`) beserta backfill aman `INSERT IGNORE` dari riwayat `CONSUME_SUCCESS` yang sudah ada.
  - Pengiriman `ticketId` yang sama secara berurutan maupun paralel (`Promise.all`) dijamin hanya memotong stok **satu kali** dan mengembalikan `HTTP 200` dengan `ok: true, duplicate: true`.
- **2. Aturan Ketat Serial Number & Keamanan SHA-256 (`ticketIntegration.ts`)**:
  - Item dengan `tracking: "serial"` wajib dikirim dengan kode Serial Number fisik dan `quantity = 1` (`400 SERIAL_REQUIRED` / `400 SERIAL_QUANTITY_INVALID`); mendukung alias `qty` selain `quantity`; dan menghapus fallback token non-hash pada `authenticateApiKey` (SHA-256 murni + `crypto.timingSafeEqual`).
- **3. Kontrak Bersih & Kode Galat Semantik (`TicketIntegrationHub.tsx`, `docs/INTEGRASI_TIKET.md`, `docs/DATA.md`)**:
  - Menstandarkan respons ke `{ ok: true/false }`, menambahkan `tracking: "serial" | "quantity"` dan field ringkas di `GET /api/tickets/stock`, serta respons galat `{ ok: false, code, message, retryable }` dengan status `401`, `403`, `404`, dan `409`.
  - Menambahkan pemilihan Serial Number aktif pada Simulator UI dan contoh respons `curl` nyata di `docs/INTEGRASI_TIKET.md`.
- **4. Verifikasi**: Suite `v1210TicketAndCatalog.test.ts` (**30/30 LULUS**), `curl` end-to-end, `npm run lint`, dan `npm run build`.

---

## 🚀 [v1.2.10] - Mode Data Display & Batch Katalog 10/25/50/100, Perbaikan Menyeluruh Integrasi Tiket Eksternal, Endpoint Cek Stok, Log Aktivitas Persisten, & Panduan API Eksternal - 2026-11-29
- **1. Mode Data Display & Batch Pagination pada Seluruh Tab Katalog (`CatalogDisplayControls.tsx`)**:
  - Menambahkan 3 pilihan mode tampilan data (**Kartu**, **Tabel Padat**, dan **Daftar Ringkas**) beserta pilihan ukuran batch **10, 25, 50, atau 100 data per halaman** (disimpan per subtab di `localStorage`) pada seluruh 4 tab Katalog:
    - **Produk & Varian** (`CatalogV2Manager.tsx`): mencakup daftar kartu, tabel padat dengan ekspansi sub-tabel varian inline, dan daftar ringkas.
    - **Jelajah Kategori** (`CatalogBrowseCategoriesTab.tsx`): berlaku baik di tampilan daftar kategori maupun daftar produk di dalam kategori terpilih.
    - **Storage Box** (`CatalogBoxesTab.tsx`): disertai pencarian cepat box dan 3 mode tampilan.
    - **Kelola & Pengaturan** (`CatalogManageTab.tsx`): diterapkan pada Kartu 01 (*Produk & Varian*), Kartu 02 (*Kategori & Anggota*), dan Kartu 03 (*Storage Box*) sambil tetap menjaga seleksi massal lintas batch.
- **2. Audit, Perbaikan, & Perluasan Backend Integrasi Tiket Eksternal (`ticketIntegration.ts`, `15_v1210_ticket_integration_logs.sql`, `16_v1211_ticket_integration_enhancements.sql`, `legacyMemory.ts`, `catalogMemory.ts`, `stockMemory.ts`)**:
  - **Idempotency Retry Webhook (`ticket_idempotency`)**: Pengiriman ulang `ticketId` yang sama pada `POST /api/tickets/consume` atau `POST /api/tickets/refund` mengembalikan respons `200 OK` (`idempotent: true`, `alreadyProcessed: true`) tanpa memotong atau menambah stok ulang (`CONSUME_IDEMPOTENT` / `REFUND_IDEMPOTENT`).
  - **Endpoint Pengembalian Stok Tiket (`POST /api/tickets/refund` & `POST /api/tickets/simulate-refund`)**: Mengembalikan unit SN fisik (`keluar` -> `aktif` dengan box & kondisi) maupun non-SN `stok_jumlah` secara atomik dengan referensi ledger `EXTERNAL_TICKET_REFUND` dan izin scope `tickets.refund`.
  - **Ekspos Serial Number Opsional & Pemilihan Box Asal (`boxKode`)**: `GET /api/tickets/stock?includeSn=true&snLimit=100` menyertakan daftar SN aktif non-`Rusak` (`availableSerialNumbers`) dengan paginasi dinaikkan hingga `1000`, sedangkan `/consume` & `/refund` mendukung penentuan `boxKode` spesifik.
  - **Keamanan API Key & Kapasitas Operasional**: Menambahkan masa berlaku `expiresAt`, pembatasan laju jendela 60 detik per API Key (`rateLimitPerMin`, menolak kelebihan laju dengan `HTTP 429` + `Retry-After` & `X-RateLimit-*` + log `RATE_LIMITED`), dan menaikkan retensi log mode memori hingga `5.000` entri serta batas query `GET /api/tickets/logs` hingga `1000`.
- **3. Log Aktivitas Persisten di Dalam Fitur Integrasi & Dokumentasi Eksternal (`TicketIntegrationHub.tsx`, `docs/INTEGRASI_TIKET.md`)**:
  - Menambahkan tab simulator dual-mode (**Potong Stok** vs **Kembalikan Stok** + pilih `boxKode`, kondisi, & tombol **Uji Retry Idempoten**), pengaturan masa berlaku & rate limit per API Key pada tab **API Keys**, dan tab **Log Aktivitas** lengkap dengan seluruh event baru.
  - Memperbarui tab **Dokumentasi API** dengan URL server dinamis dan snippet `cURL`, `JavaScript`, `Python`, dan `PHP`, serta memperbarui [`docs/INTEGRASI_TIKET.md`](./INTEGRASI_TIKET.md).
- **4. Verifikasi Pengujian**: Terverifikasi lewat `v1211TicketEnhancements.test.ts`, `v1210TicketAndCatalog.test.ts`, `v129CatalogAndStock.test.ts`, `userLogsAndCache.test.ts`, `v128Updates.test.ts`, `npm run lint`, & `npm run build`.

---

## 🚀 [v1.2.9] - Hapus Langsung Stok Non-SN, Rename & Penamaan Manual Tipe, Impor Multi-Tipe, Pindah Storage/Kategori/Tipe, 4-Kartu Pengaturan Katalog, & Hapus Kategori Move/Cascade - 2026-11-26
- **1. Hapus Langsung Stok Non-SN (`stok_jumlah` / Tanpa ID) Tanpa Transaksi Keluar**:
  - **Backend (`stockService.ts`, `routes/stock.ts`, `settingService.ts`, `trashService.ts`, `stockMemory.ts`)**: Menambahkan `DELETE /api/stock/quantity` dan `DELETE /api/stock/quantity/bulk` dengan proteksi `reserved_qty`, konfirmasi Tier 3 ketik `"delete"` (`delete_stok_jumlah`), retensi Kotak Sampah 14 hari, serta perbaikan handler `DELETE FROM STOK_JUMLAH` di `stockMemory.ts`.
  - **Frontend (`CatalogV2Manager.tsx`, `BoxContentModal.tsx`, `TrashModal.tsx`, `stockApi.ts`)**: Menyediakan tombol hapus parsial/penuh dan hapus massal multi-pilih untuk stok jumlah non-SN langsung dari rincian tipe maupun isi Box.
- **2. Penamaan Manual & Rename Varian Tipe Sekaligus Aturan ID**:
  - **Backend & Frontend (`catalogService.ts`, `routes/catalog.ts`, `CatalogV2Manager.tsx`)**: Memungkinkan input `nama_tipe` manual tanpa atribut kategori saat tambah varian, rename `nama_tipe` lewat `PUT /api/catalog/types/:id/id-rule` (dengan konfirmasi `change_id_rule` jika `id_dikunci = 1`), serta hapus varian tipe via `DELETE /api/catalog/types/:id` & `/types/bulk` (`delete_type`).
- **3. Impor Template Multi-Tipe & Pola ID Per Tipe (`ImportService`, `CatalogImportModal.tsx`)**:
  - Template `.xlsx` (`Data_Barang` & `Panduan_Isi`) kini mendukung pengisian beberapa baris tipe varian per produk dengan kolom `Pola_ID`, `Sumber_ID`, `Prefix_ID`, dan `Daftar_Serial_Number` masing-masing tipe.
- **4. Pindah Storage Box, Kategori Produk, & Varian Tipe**:
  - `POST /api/catalog/products/move` (pindah produk antar kategori), `POST /api/catalog/types/:id/move` (pindah tipe antar produk), dan `POST /api/stock/move` (pindah unit `per_id` maupun `jumlah` antar Storage Box dan/atau Tipe kompatibel secara atomik).
- **5. 4-Kartu `Kelola & Pengaturan` Katalog & Hapus Kategori (Pindah Produk vs Cascade)**:
  - Menghapus fitur *Atur Atribut* yang desinkron dari tab `Kelola & Pengaturan` (`CatalogManageTab.tsx`), menggantinya dengan 4 kartu pengaturan mewakili tab Katalog (termasuk pengaturan **Keanggotaan Produk per Kategori** secara manual serta operasi massal), sementara aksi tunggal tetap langsung pada kartu harian.
  - Hapus Kategori (`DELETE /api/catalog/jenis/:id`) menawarkan pilihan **pindahkan produk aktif ke kategori lain** (`mode: 'move_products'`) atau **hapus kategori beserta produknya** (`mode: 'cascade'`, ditolak server jika masih ada stok aktif/dipesan atau request terbuka).
- **6. Verifikasi Pengujian**: Terverifikasi lewat `v129CatalogAndStock.test.ts` (**17/17 LULUS**), `userLogsAndCache.test.ts` (**24/24 LULUS**), `v128Updates.test.ts` (**41/41 LULUS**), `npm run lint`, & `npm run build`.

---

## 🚀 [v1.2.8.5] - Pembaruan Otomatis Senyap Production, Anti-Cache PWA/Proxy, Pemisahan Log Aktivitas User ke Kartu Kelola User, & Kompatibilitas Start Production - 2026-11-26
Fokus rilis pemeliharaan & penyempurnaan dari pembaruan 6 jam terakhir hingga rilis terbaru:
- **1. Kontrol Cache Production & Muat Ulang Otomatis Senyap Tanpa Hapus Cache Browser Manual**:
  - **Identitas Build & Workbox PWA (`frontend/vite.config.ts`, `frontend/src/vite-env.d.ts`)**: Menghasilkan `__APP_BUILD_ID__` unik tiap build dan `dist/build-meta.json` (`fieldops-build-meta`), mengaktifkan `skipWaiting: true`, `clientsClaim: true`, dan `cleanupOutdatedCaches: true`, mengecualikan `/build-meta.json` & `/api/*` di `navigateFallbackDenylist`, memperbaiki `devOptions.enabled: true` (boolean), serta menyelaraskan deskripsi manifest PWA menjadi `"data barang"`.
  - **Header Anti-Cache Server & `/api/health` (`backend/src/server.ts`)**: `GET /api/health` mengekspos `version: '1.2.8.5'`, `buildId`, & `builtAt` tanpa cache. Shell `index.html`, `sw.js`, `registerSW.js`, `manifest.webmanifest`, `build-meta.json`, dan `workbox-*.js` dikirim dengan `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`, sedangkan aset hash `/assets/*` tetap di-cache 1 tahun `immutable`.
  - **Auto-Updater Aman (`frontend/src/utils/appUpdater.ts`, `frontend/src/main.tsx`)**: Mengecek pembaruan Service Worker & membandingkan `buildId` server saat buka halaman, `visibilitychange`, `focus`, dan interval 5 menit. Jika versi berubah, browser membersihkan cache lama dan reload senyap hanya saat tidak ada modal (`z-50`/`[role="dialog"]`) atau input aktif, dengan jeda anti-loop 30 detik di `sessionStorage`.
- **2. Pemisahan Log Aktivitas Login/Logout, Sesi, & Manajemen Akun ke Kartu Kelola User**:
  - **Isolasi Feed Inventaris (`activityLogService.ts`, `authMemory.ts`)**: Mengecualikan `USER_ACTIVITY_ACTIONS` (`login`, `logout`, `cabut_sesi_otomatis`, `deteksi_token_reuse`, `cabut_seluruh_sesi_admin`, `buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `ubah_akses_fitur`, `reset_sandi`, `hapus_akun`) secara bawaan dari `GET /api/activities` & `GET /api/reports/weekly` agar *Riwayat Barang Masuk & Keluar* murni berisi mutasi barang/operasional; menyelaraskan kueri `IN` / `NOT IN`, pencarian `LIKE`, & pengayaan `username_pelaku` pada adapter memori `authMemory.ts`.
  - **Audit Akun Lengkap & Endpoint `GET /api/auth/user-logs` (`routes/auth.ts`)**: Mencatat audit non-blocking seluruh aksi manajemen akun (`buat_akun`, `setujui_akun`, `tolak_akun`, `ubah_status_akun`, `reset_sandi`, `hapus_akun`), memperbaiki `PUT /api/auth/users/:id/features` agar kompatibel dengan payload `feature_permissions` maupun `featurePermissions` + reset `null`, serta menambahkan `GET /api/auth/user-logs` (`requireAuth` + `requireFeature('users_manage')`, Admin & Developer) dengan filter kategori (`all` | `auth` | `session` | `account`) dan pencarian.
  - **Tab `Log Aktivitas User` di Kartu Kelola User (`UserActivityLogsTab.tsx`, `UserRoleSwitcher.tsx`, `api.ts`)**: Menyajikan log otentikasi, sesi, & manajemen akun di dalam kartu **Kelola User** dengan filter kategori, pencarian, timestamp WIB `tabular-nums`, lencana semantik, skeleton loading, & state kosong/error.
- **3. Start Production Cross-Platform & Pengujian (`package.json`, `userLogsAndCache.test.ts`)**:
  - Memperbarui skrip `"start"` menjadi `cross-env NODE_ENV=production tsx backend/src/server.ts`.
  - Terverifikasi melalui `backend/src/tests/userLogsAndCache.test.ts` (**24/24 LULUS**), `v128Updates.test.ts` (**41/41 LULUS**), `npm run lint`, & `npm run build`.

---

## 🚀 [v1.2.8] - Login-Only & Tutup Registrasi Publik, Peleburan Role Admin, Izin Fitur Slider ON/OFF (Developer), Dual WA Gateway, Hapus Massal + Konfirmasi "delete", Impor Excel/Google Sheet, & Istilah "Data Barang" - 2026-11-24
- **1. Layar Login Khusus Masuk (Tutup Pendaftaran Publik)**:
  - Menghapus fitur pendaftaran mandiri dari `LoginScreen.tsx` (hanya Login & Lupa Kata Sandi) dan menutup `POST /api/auth/register` (`HTTP 403 Forbidden`); pembuatan akun hanya melalui dalam aplikasi oleh Admin/Developer atau CLI server `npm run setup:admin`.
- **2. Peleburan Role `admin` & `warehouse_admin` Menjadi 1 Role `admin` (`14_v128_rbac_wa2_and_features.sql`, `permissions.ts`)**:
  - Konsolidasi peran menjadi 3 peran kanonis (`developer`, `admin`, `technician`) dengan normalisasi otomatis alias legacy (`warehouse_admin`/`supervisor`/`superadmin`).
  - Role `admin` memiliki wewenang operasional harian bawaan dan pengelolaan akun terbatas hanya untuk `admin` dan `technician` (`HTTP 403` untuk akun `developer`).
- **3. Izin Fitur Per Akun dengan Slider ON/OFF (Khusus `developer`)**:
  - Menambahkan `users.feature_permissions`, `PUT /api/auth/users/:id/features`, penegakan middleware `requireFeature()`, dan UI **Atur Fitur** dengan saklar slider ON/OFF murni per akun serta tombol **Reset ke Bawaan Peran**.
- **4. Dual WhatsApp Gateway Bersaklar ON/OFF (Khusus `developer`)**:
  - Menambahkan `wa_config.gateways_json` (`gateway1`, `gateway2`) & `wa_config.gateway_mode` (`failover`/`primary_only`/`broadcast_both`) serta `POST /api/whatsapp/test-gateway` yang hanya bisa diakses `developer`, sementara `admin` tetap mengelola 4 slot penerima ON/OFF & ambang.
- **5. Hapus Massal Multi-Pilih & Konfirmasi Ketik `"delete"`**:
  - Konfirmasi Tier 3 pada `ConfirmDeleteModal.tsx` & `ConfirmationService` disederhanakan menjadi mengetik kata **`delete`**, disertai multi-pilih hapus massal pada **Produk**, **Kategori**, **Atribut**, **Storage Box**, dan **Item Fisik Ber-ID**.
- **6. Impor Excel (`.xlsx`/`.csv`) & Google Spreadsheet Publik (`/api/import/*`)**:
  - Menyediakan unduhan Template Excel resmi, pratinjau validasi, dan impor atomik Katalog + Box + Stok Awal (`ImportService`, `CatalogImportModal.tsx`).
- **7. Perubahan Istilah `"Suku Cadang"` → `"Data Barang"`** di seluruh antarmuka, laporan, dan ekspor.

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
*(Untuk catatan rilis menengah `v1.2.5`, lihat pula [`CHANGELOG.md`](../CHANGELOG.md) di root repositori.)*

---

## 🛡️ [v1.2.0-tahap1] - 2026-11-06 (FieldOps v2 Foundation: Sesi Server, Konfirmasi Bertingkat, ID Mutasi & Sampah 14 Hari)

### 🔑 Sesi Server-Authoritative & Rotasi Token (SECURITY_GUIDE.md Bagian 1)
- **Tabel `sesi` Server-Authoritative**: Token sesi disimpan dan divalidasi langsung di sisi server dengan cookie HttpOnly (`fieldops_access`, `fieldops_refresh`, `fieldops_device`).
- **Access Token 900 Detik & Rotasi Refresh Token**: Access token berumur pendek (15 menit) dengan refresh token yang dirotasi otomatis di setiap pemakaian (`POST /api/auth/refresh`).
- **Deteksi Anti-Replay & Token Copying**: Upaya pemakaian ulang refresh token lama yang sudah dirotasi akan otomatis mencabut seluruh sesi pengguna demi keamanan.
- **Device ID Hash & Kuota Sesi Tunggal**: Cookie `fieldops_device` terpisah untuk validasi perangkat dan penegakan batas 1 sesi aktif per akun (`MAX_SESI_PER_AKUN`), di mana login baru otomatis mencabut sesi lama.
- **Batas Kedaluwarsa Idle (30 Menit) & Mutlak (12 Jam)**: Sesi otomatis dinonaktifkan jika tidak ada aktivitas selama 30 menit atau melampaui batas 12 jam.

### 🛡️ Penegakan Konfirmasi Sensitif Bertingkat (Tingkat 0 s/d 3)
- **Konfirmasi Server-Enforced**: Menerapkan token konfirmasi sekali pakai (`token_konfirmasi`, TTL 120 detik) via endpoint `POST /api/auth/confirm-token`.
- **Tingkat 2**: Wajib mengetik kata `"approve"` (persetujuan request, mutasi massal).
- **Tingkat 3**: Wajib mengetik nama objek persis + kata sandi ulang jika login > 15 menit (hapus permanen, ubah role, koreksi ID, hapus produk/tipe/box).
- **Middleware `requireConfirmation`**: Endpoint aksi sensitif menolak permintaan tanpa token konfirmasi sah dari server.

### 📋 Log Transaksi & Mutasi Format `AKT-YYYYMMDD-NNNN`
- **Tabel `transaksi` & `transaksi_detail`**: Format ID Aktivitas unik `AKT-YYYYMMDD-NNNN` dengan nomor urut harian otomatis.
- **Prinsip Append-Only**: Log mutasi tidak dapat diubah atau dihapus lewat antarmuka aplikasi. Menyimpan `nama_snapshot` agar riwayat tetap valid walau master data berubah.

### 🗑️ Tempat Sampah Hapus Permanen (Retensi 14 Hari) & CLI Pemulihan
- **Tabel `sampah_hapus`**: Snapshot JSON objek asli beserta data turunannya disimpan selama 14 hari (`RETENSI_SAMPAH_HARI`) sebelum pemusnahan total.
- **Perintah CLI Terminal `npm run sampah`**:
  - `npm run sampah -- --list`: Menampilkan daftar entri di tempat sampah beserta sisa hari retensi.
  - `npm run sampah -- --pulihkan <id> --dry-run`: Uji coba pemulihan tanpa mengubah data.
  - `npm run sampah -- --pulihkan <id>`: Eksekusi pemulihan utuh dengan pemeriksaan konflik dan pencatatan audit log oleh pelaku `terminal`.
  - `npm run sampah -- --purge`: Pembersihan otomatis entri sampah yang melewati masa 14 hari.

### ⚙️ Konfigurasi Dinamis Bebas Hardcode (`pengaturan`)
- **Tabel `pengaturan` & `SettingService`**: Parameter sistem (`ACCESS_TOKEN_TTL_DETIK`, `IDLE_TIMEOUT_MENIT`, `ABSOLUTE_TIMEOUT_JAM`, `MAX_SESI_PER_AKUN`, `REAUTH_MENIT`, `RETENSI_SAMPAH_HARI`, `CONFIRMATION_TIERS`) dimuat secara dinamis dari database/environment.
- **Endpoint Manajemen Pengaturan**: `GET /api/auth/settings` dan `PUT /api/auth/settings/:key` untuk Developer & Admin.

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
