# PELACAK PROGRES FIELDOPS IT (PROGRESS.MD)
**Aplikasi**: FieldOps IT Inventory  
**Database**: PostgreSQL 16 Alpine *(default Docker)* / MariaDB 11.4 LTS *(profil opsional)* (UTC)  
**Status Versi**: v1.5.0 Selesai & Terverifikasi  
**Format Status**: `belum` | `dikerjakan` | `selesai` | `terverifikasi`

---

## 📊 Matriks Progres Fondasi & Modul Inti (v1.0.0 – v1.5.0)

> *Catatan Arsitektur*: Sejak **`v1.4.0`**, lapisan **Tipe Varian (`tipe` / `tipe_nilai`)** serta tabel historis `request` telah **dihapus permanen** melalui `19_v140_remove_tipe_variant.sql`. Sistem kini berjalan di atas **Model Kanonik Produk-Only (`jenis → produk → item / stok_jumlah`)** dengan `CatalogService`, `StockService`, `CableStockService`, `BagService`, `DemoDataService`, & `ActivityLogService`.

| ID Fitur | Nama Fitur & Modul | Status | Modul / Lokasi Aktual | Dites? | Catatan / Aturan Khusus |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`[F-01]`** | Pemisahan Struktur `frontend/` & `backend/` | **terverifikasi** | Root / Docker Compose | **Ya** | Decoupled structure, build Vite & Express 5 terpadu; mempertahankan `motion` tanpa GSAP |
| **`[F-02]`** | Database MariaDB & Migrasi Skema (`01` s/d `19`) | **terverifikasi** | `backend/src/db/migrations/` | **Ya** | Termasuk `19_v140_remove_tipe_variant.sql` & startup DB bersih (`is_demo = 0`) |
| **`[F-03]`** | Autentikasi Server-Authoritative & Sesi Cookie | **terverifikasi** | `backend/src/routes/auth.ts`, `authService.ts`, `sessionService.ts` | **Ya** | Cookie HttpOnly (30 hari), PBKDF2 100k, rotasi refresh anti-replay, rate limit |
| **`[F-04]`** | Skrip Setup Master Admin Pertama | **terverifikasi** | `backend/src/scripts/setupAdmin.ts` | **Ya** | CLI interaktif `npm run setup:admin` (tanpa seed akun di repo; akun dev lokal di `.local/dev-users.json`) |
| **`[F-05]`** | Ledger Aktivitas Append-Only & Audit Koreksi | **terverifikasi** | `backend/src/routes/activities.ts`, `activityLogService.ts` | **Ya** | ID harian `AKT-YYYYMMDD-NNNN`, normalisasi satuan Roll vs Meter kabel, koreksi `correction_of_id` |
| **`[F-06]`** | Katalog Produk-Only, Dropdown 3 Kondisi, & Layar 3-Tab | **terverifikasi** | `CatalogV2Manager.tsx`, `ProductStockDetailScreen.tsx`, `catalogService.ts` | **Ya** | Klik produk → 3 kartu (*Total*, *Baru/Normal*, *Rusak*) → layar penuh 3 tab (`/api/stock/products/:id/items`) |
| **`[F-07]`** | Manajemen Box, Stok Atomik, & Roll Kabel | **terverifikasi** | `backend/src/routes/box.ts`, `stock.ts`, `stockService.ts`, `cableStockService.ts` | **Ya** | Masuk dalam `Roll`, Keluar `Roll Utuh` (`/out-rolls`) vs `Meter FIFO` (`/out`), koreksi multi-roll |
| **`[F-08]`** | Integrasi Tiket Eksternal Dual Route (`/api/tickets/*` & `/api/integrasi/ticket/*`) | **terverifikasi** | `ticketIntegration.ts`, `cableTicketIntegration.ts` | **Ya** | Resolusi SKU `prefix_id` / `PROD-<id>` / `produk.nama`, idempotensi `ticketId`, & refund ke roll asal |
| **`[F-09]`** | Konsolidasi WhatsApp Alert (Fonnte, Dual Gateway, & 4 Slot ON/OFF) | **terverifikasi** | `backend/src/routes/whatsapp.ts`, `whatsappAlertService.ts` | **Ya** | Ambang level Produk (`produk > global`), kabel dinilai **Roll aktif** + sub-info Total Meter |
| **`[F-10]`** | Menu Terpadu `Laporan & Aktifitas` + Sanitasi Ekspor Data | **terverifikasi** | `ReportsAndActivityView.tsx`, `routes/reports.ts`, `multiFormatExporter.ts` | **Ya** | 2 tab (*Laporan* dengan `totalInMeters`/`totalOutMeters` terpisah & *Log Aktifitas*), CWE-1236 |
| **`[F-11]`** | Tab Navbar `Checklist Tas` & Multi-Tas Lapangan | **terverifikasi** | `ChecklistView.tsx`, `backend/src/routes/checklist.ts`, `bagService.ts` | **Ya** | Paket tas kerja (`BAG_TEMPLATE`) & cek isi tas berbasis `produk_id` tanpa potong stok |
| **`[F-12]`** | Cetak Laporan A4 Dinamis, Label QR Batch, & Mobile `Input` | **terverifikasi** | `PrintReportModal.tsx`, `BatchLabelPrintModal.tsx`, `MobileInputScanSheet.tsx` | **Ya** | Kop/Pengesahan dinamis, label `190 × 89 mm`, tombol tengah `Input` mobile, & Global Search Header |
| **`[F-13]`** | Backup & Restore Bebas Kredensial Akun | **terverifikasi** | `backend/src/services/backupService.ts` | **Ya** | Teruji via `npm run test:backup` (Zero Account Leakage) |
| **`[F-14]`** | Docker Compose & Panduan `DEPLOY.md` | **terverifikasi** | `docker-compose.yml`, `docs/DEPLOY.md` | **Ya** | Dual-profile: PostgreSQL 16 Alpine (default) / MariaDB 11.4 (opsional) + Backend + Cloudflare Tunnel HTTPS + panduan native |

---

## 🚀 Road Map v1.2.0 (FieldOps Inventory v2)

| Tahap | Deskripsi Cakupan Modul | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Tahap 0** | Prasyarat, Perbaikan Hash & Pemetaan Data | **terverifikasi** | Node.js Auth Suite | Pemetaan Jenis/Produk/Tipe/Item disetujui |
| **Tahap 1** | Fondasi Keamanan, Sesi Server, Konfirmasi & Sampah 14H | **terverifikasi** | `tahap1Foundation.test.ts` (19/19 Lulus) | Tabel `sesi`, `pengaturan`, `transaksi` (`AKT-`), `sampah_hapus`, CLI `npm run sampah` |
| **Tahap 2** | CRUD Jenis, Atribut, Produk, dan Tipe | **terverifikasi** | `tahap2Catalog.test.ts` (13/13 Lulus) | Pembentukan nama tipe otomatis (`masuk_nama = 1`), aturan ID (`scan_sn`, `otomatis`, `manual`, `tanpa_id`), penguncian `id_dikunci` |
| **Tahap 3** | Box, Item Fisik Ber-ID, Stok Jumlah & Input Kamera | **terverifikasi** | `tahap3Stock.test.ts` (17/17 Lulus) | Box campuran, kamera barcode/QR, input massal N unit 1 ID aktivitas, relokasi antar box |
| **Audit Keamanan** | Audit Perbandingan Kode vs Kebijakan Keamanan | **terverifikasi** | Matriks Audit di `STATUS.md` | 100% Sesuai; sesi server, konfirmasi bertingkat, & sampah 14H disetujui |
| **Tahap 4** | Antarmuka Katalog Toko Online & Filter Atribut | **terverifikasi** | `tahap4CatalogView.test.ts` (14/14 Lulus) | Kartu produk modern, sebaran box, riwayat log, modal Rincian ID Fisik, filter dinamis |
| **Tahap 5** | Barang Keluar & Arsip Terintegrasi Restore | **terverifikasi** | `tahap5ArchiveRestore.test.ts` (15/15 Lulus) | Soft delete barang keluar single & bulk (Tier 2 `approve`), restore ke box pilihan |
| **Tahap 6** | Alur Request Teknisi & Persetujuan Cepat | **terverifikasi** | `tahap6Requests.test.ts` (17/17 Lulus) | Permohonan, persetujuan atomik, reservasi stok, serah terima, & pengembalian alat |
| **Tahap 7** | Label Batch & Cetak A4 Presisi (`cetak_label.html`) | **terverifikasi** | `tahap7Labels.test.ts` (8/8 Lulus) | Layout A4 `190×89mm`, titik potong celah `195×94mm`, SVG QR tajam, opsi slot |
| **Tahap 8** | Notifikasi Fonnte, Audit Keamanan & Dokumentasi | **terverifikasi** | `tahap8Notifications.test.ts` (5/5 Lulus) | WhatsApp alert asinkron saat request dibuat, desain WCAG AA, dokumentasi v1.2.0 |

## 🚀 Road Map v1.2.5 (Perbaikan dan Fitur Baru FieldOps IT)

| Paket | Deskripsi Paket Kerja | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Paket 1** | Hak Akses RBAC (Setting API, Katalog, WA Alert) | **terverifikasi** | `v125Paket1AccessControl.test.ts` (23/23 Lulus) | `permissions.ts` terpusat; 4 peran kanonis; isolasi endpoint admin/developer |
| **Paket 2** | Perbaikan Bug Transaksi & Ekspor Excel | **terverifikasi** | `v125Paket2StockAndExport.test.ts` (19/19 Lulus) | Ekspor `.xlsx` ExcelJS biner asli terbebas CWE-1236 Formula Injection |
| **Paket 3** | Konsolidasi Menu Tools Navbar | **terverifikasi** | `v125Paket3Tools.test.ts` (24/24 Lulus) | Dropdown **Tools** & quick access Cetak Label Batch A4 sesuai role |
| **Paket 4** | Katalog, Tipe Stok, Kategori Barang, & Kondisi Item | **terverifikasi** | `v125Paket4Catalog.test.ts` (13/13 Lulus) | Storage Box campuran, satuan stok dinamis, `Alat` vs `Barang Habis Pakai`, & kondisi item |
| **Paket 5** | Input Stok via Kamera & Template Cetak Laporan A4 | **terverifikasi** | `v125Paket5CameraPrint.test.ts` (15/15 Lulus) | Scanner kamera terintegrasi & kop surat laporan cetak A4 |
| **Paket 6** | WA Alert Otomatis (Fonnte) & Ambang Berjenjang 15m | **terverifikasi** | `v125Paket6WaAlert.test.ts` (13/13 Lulus) | Ambang tipe > produk > global, watchlist, & cooldown 15 menit |
| **Paket 7** | Branding Logo Baru & Kotak Logo Top Navigation | **terverifikasi** | `v125Paket7Branding.test.ts` (6/6 Lulus) | Kotak logo terpadu, favicon, PWA icons, & responsif mobile |

---

## 🚀 Road Map v1.2.6 (Unifikasi Tunggal, Request & Multi-Tas, Kontrol Katalog & UTC/WIB)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Unifikasi Data** | Penghapusan jalur legacy v1 (`items`/`transactions`) ke 1 model kanonik | **terverifikasi** | `canonicalSystem.test.ts` (19/19 Lulus) | Seluruh menu memakai Katalog + Ledger tunggal & `refreshData()` otomatis |
| **Input `SCAN_SN` & Output Cart** | Ekstraksi token regex ketat & Keranjang Keluar multi-item | **terverifikasi** | `scanSnExtraction.test.ts` (6/6 Lulus), `tahap3Stock.test.ts` (17/17 Lulus) | Uji Regex, `/api/sn-patterns`, debounce search 300ms, guard `Rusak`/`dipesan` |
| **Akuntabilitas & Koreksi** | Pemisahan `actor_id` vs `recorded_by_id`, `occurred_at`, & koreksi append-only | **terverifikasi** | `canonicalSystem.test.ts` | Alasan `on_behalf` wajib, validasi backdate 7H (`warehouse_admin`), `POST /api/activities/:id/correct` |
| **Kontrol Katalog & Box Content** | Ubah & Hapus Terproteksi Kategori/Atribut/Produk/Box + fix `BoxContentModal` | **terverifikasi** | `catalogDeleteEditAndReturnRequest.test.ts` (25/25 Lulus) | Tolak hapus jika ada stok/varian/produk aktif/request terbuka; konfirmasi Tier 3; fix Hooks modal box |
| **Siklus Request `Kembalikan`** | Pengajuan pengembalian dari barang dibawa + 3 kondisi + verifikasi gudang | **terverifikasi** | `catalogDeleteEditAndReturnRequest.test.ts` (25/25 Lulus) | Pemetaan **Belum Terpakai**→`Baru`, **Normal**→`Baik`, **Rusak**→`Rusak` + cegah duplikasi |
| **Multi-Tas & Paket Tas Request** | Beberapa Tas Kerja Kantor (`BAG_TEMPLATE`) & request 1-klik paket tas | **terverifikasi** | `bagAndCompleteRequest.test.ts` (20/20 Lulus) | `BagService`, `/api/checklists/bags`, & `POST /api/requests/bag` dengan validasi stok live |
| **Status `Selesai` Pelanggan** | Penyelesaian transaksi `Barang Habis Pakai` dengan data pelanggan | **terverifikasi** | `bagAndCompleteRequest.test.ts` (20/20 Lulus) | `POST /api/requests/:id/complete` untuk teknisi pemilik & gudang; `Alat` tetap wajib kembali |
| **Zona Waktu UTC ↔ WIB** | Penyimpanan UTC, tampilan WIB, Laporan Mingguan & ExcelJS WIB | **terverifikasi** | `canonicalSystem.test.ts`, `v125Paket3Tools.test.ts` (24/24 Lulus) | Senin 00:00 – Minggu 23:59:59 WIB, `debug-clock`, CWE-1236 `sanitizeFormulaInput()` |

## 🚀 Road Map v1.2.7 (Pembelian Barang, WA 4 Slot ON/OFF, Auto-Refresh 5m, Pengesahan Dinamis, & MariaDB Strict Auth)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Request Pembelian Barang (`beli`)** | Opsi `Ajukan Pembelian` (katalog / ketik barang baru), harga opsional, & WA selektif | **terverifikasi** | `purchaseWa4ReportConfig.test.ts` (20/20 Lulus) | Tanpa potong stok fisik saat disetujui; hanya `beli` yang memicu notif WA |
| **4 Slot Penerima WA + ON/OFF** | Batas 4 slot (`Slot 1..4`) dengan saklar ON/OFF individual per nomor | **terverifikasi** | `purchaseWa4ReportConfig.test.ts`, `v125Paket6WaAlert.test.ts` | Hanya slot `enabled = true` yang dikirimi pesan; tanpa fallback `.env` bila semua OFF |
| **Auto-Refresh Senyap 5 Menit** | Sinkronisasi latar belakang otomatis tiap `300.000 ms` tanpa spinner/toast error | **terverifikasi** | `npm run lint` & `npm run build` | Terintegrasi `visibilitychange` pada `InventoryContext.tsx` |
| **Lembar Pengesahan Dinamis** | Kop Surat & 3 penandatangan fleksibel (`REPORT_APPROVAL_CONFIG`) untuk production | **terverifikasi** | `purchaseWa4ReportConfig.test.ts` | `GET/PUT /api/reports/approval-config`, profil login (`useCurrentUser`), cetak identik |
| **MariaDB Strict Auth & `setup:test-login`** | Format `TIMESTAMP` UTC SQL, sanitasi IP proxy, & diagnostik login 6 tahap | **terverifikasi** | `authLoginMariaDbCompat.test.ts` (22/22 Lulus), `systemSetup.test.ts` (45/45 Lulus) | Kompatibel HTTP/HTTPS cookie, `setup:admin`, & probe tulis/cleanup `sessions`/`sesi` |

## 🚀 Road Map v1.2.8 (Login-Only, Peleburan Admin, Izin Fitur Slider, Dual WA Gateway, Hapus Massal + "delete", Impor Excel/Sheet, & "Data Barang")

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Login-Only & Tutup Registrasi Publik** | Hapus form daftar dari `LoginScreen.tsx`, kunci `POST /api/auth/register` (`403`) | **terverifikasi** | `v128Updates.test.ts` | Akun dibuat hanya via panel web (`admin`/`developer`) atau CLI `setup:admin` |
| **Peleburan Role `admin` & Batas Akun** | Gabung `admin` + `warehouse_admin` → `admin`; batasi `admin` kelola hanya `admin`/`technician` | **terverifikasi** | `v128Updates.test.ts`, `v125Paket1AccessControl.test.ts` | Migrasi `14`, normalisasi alias legacy otomatis, & isolasi akun `developer` |
| **Izin Fitur Per Akun (Slider ON/OFF)** | Panel **Atur Fitur** khusus `developer` + `PUT /api/auth/users/:id/features` + `requireFeature()` | **terverifikasi** | `v128Updates.test.ts` | `FEATURE_CATALOG` bersaklar slider murni ON/OFF (`19` fitur aktif sejak v1.3.5) + **Reset ke Bawaan Peran** |
| **Dual WA Gateway (Khusus `developer`)** | 2 Gateway (`gateway1`/`gateway2`) bersaklar ON/OFF + `gatewayMode` + `POST /api/whatsapp/test-gateway` | **terverifikasi** | `v128Updates.test.ts`, `v125Paket6WaAlert.test.ts` | `admin` tetap mengelola 4 slot penerima ON/OFF & ambang tanpa akses gateway |
| **Hapus Massal Multi-Pilih + Ketik `"delete"`** | Multi-pilih & hapus massal Produk, Kategori, Atribut, Box, & Item Fisik; ketik `"delete"` | **terverifikasi** | `v128Updates.test.ts`, `catalogDeleteEditAndReturnRequest.test.ts` | Proteksi atomik stok/request terbuka di semua endpoint `/bulk` & `ConfirmDeleteModal` |
| **Impor Excel & Google Spreadsheet Publik** | Template `.xlsx`, pratinjau file/link Google Sheet, & impor atomik Katalog + Box + Stok Awal | **terverifikasi** | `v128Updates.test.ts` | `ImportService`, `/api/import/{template,preview,commit}`, & `CatalogImportModal` |
| **Istilah `"Suku Cadang"` → `"Data Barang"`** | Pembaruan label antarmuka, kolom ExcelJS, Dashboard, Tiket, & dokumen cetak | **terverifikasi** | `npm run lint` & `npm run build` | Konsisten di seluruh komponen frontend & layanan backend |

## 🚀 Road Map v1.2.8.5 (Anti-Cache & Silent Production Auto-Update, Pemisahan Log User, & Start Production Cross-Platform)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Build Metadata & Workbox PWA** | `__APP_BUILD_ID__`, plugin `fieldops-build-meta` (`build-meta.json`), Workbox `skipWaiting`/`clientsClaim` | **terverifikasi** | `userLogsAndCache.test.ts` (24/24 Lulus) | `navigateFallbackDenylist` `/api/` & `/build-meta.json`; fix `devOptions.enabled: true` |
| **Header Anti-Cache & `/api/health`** | Non-cache `no-store` pada HTML, SW, manifest, & `build-meta.json`; `buildId` di `/api/health` | **terverifikasi** | `userLogsAndCache.test.ts` | Aset `/assets/*` tetap ter-cache immutable 1 tahun tanpa menahan versi HTML baru |
| **Auto-Updater Senyap Aman** | Cek `buildId` & SW saat buka halaman, `visibilitychange`, `focus`, & 5m; reload saat aman | **terverifikasi** | `userLogsAndCache.test.ts` | Tunda reload bila ada modal/dialog/input aktif + penjaga loop 30 detik `sessionStorage` |
| **Pemisahan Log User dari Riwayat Barang** | Eksklusi `USER_ACTIVITY_ACTIONS` dari `GET /api/activities` & laporan mingguan | **terverifikasi** | `userLogsAndCache.test.ts`, `authMemory.ts` | *Riwayat Barang Masuk & Keluar* murni mutasi barang; paritas SQL & `authMemory` |
| **Audit Siklus Akun & Tab `Log Aktivitas User`** | Audit penuh akun (`routes/auth.ts`), `GET /api/auth/user-logs`, & `UserActivityLogsTab.tsx` | **terverifikasi** | `userLogsAndCache.test.ts`, `v128Updates.test.ts` (41/41) | Di dalam kartu Kelola User (Admin & Developer `users_manage`); fix `feature_permissions` |
| **Start Production `cross-env`** | Perbarui `"start"` di `package.json` dengan `cross-env NODE_ENV=production` | **terverifikasi** | `npm run lint` & `npm run build` | Kompatibel Windows PowerShell/CMD & Linux/Docker |

## 🚀 Road Map v1.2.9 (Hapus Stok Non-SN Langsung, Rename Tipe, Impor Multi-Tipe, Pindah Barang/Kategori/Tipe, 4-Kartu Pengaturan, & Hapus Kategori)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Hapus Stok Non-SN (`stok_jumlah`)** | `DELETE /api/stock/quantity` & `/quantity/bulk` tanpa kuras transaksi keluar | **terverifikasi** | `v129CatalogAndStock.test.ts` (17/17) | Proteksi `reserved_qty`, konfirmasi Tier 3 `"delete"`, & Kotak Sampah 14H (`stockMemory.ts` fix) |
| **Penamaan & Rename Varian Tipe** | Input `nama_tipe` manual tanpa atribut + rename di `PUT /api/catalog/types/:id/id-rule` & hapus tipe | **terverifikasi** | `v129CatalogAndStock.test.ts`, `tahap2Catalog.test.ts` | Kompatibel mundur atribut lama; wajib token `change_id_rule` bila `id_dikunci = 1` |
| **Impor Multi-Tipe & `Pola_ID`** | Template `.xlsx` multi-baris per produk dengan `Pola_ID` & `Daftar_Serial_Number` tiap tipe | **terverifikasi** | `v129CatalogAndStock.test.ts`, `v128Updates.test.ts` | Satu produk bisa langsung dibuat dengan banyak varian tipe dan aturan ID berbeda |
| **Pindah Storage, Kategori, & Tipe** | `POST /api/catalog/products/move`, `/types/:id/move`, & `POST /api/stock/move` | **terverifikasi** | `v129CatalogAndStock.test.ts` | Pindah unit `per_id`/`jumlah` antar Box & Tipe kompatibel, produk antar kategori, tipe antar produk |
| **4-Kartu Pengaturan & Hapus Kategori** | Ganti *Atur Atribut* dengan 4 kartu tab + keanggotaan kategori manual & hapus kategori Move/Cascade | **terverifikasi** | `v129CatalogAndStock.test.ts` | `DELETE /api/catalog/jenis/:id` mode `move_products` vs `cascade` (tolak jika ada stok aktif) |

## 🚀 Road Map v1.2.10 – v1.3.1.0 (Display Batch Katalog, Tiket Idempoten Dual Route, & Kabel Roll-Meter)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Mode Data Display & Batch Katalog (`v1.2.10`)** | Pengalih **Kartu / Tabel Padat / Daftar Ringkas** + paginasi `10/25/50/100` | **terverifikasi** | `v1210TicketAndCatalog.test.ts` (30/30) | Tersimpan di `localStorage` pada seluruh 4 tab Katalog |
| **Integrasi Tiket Idempoten & Multi-Token (`v1.3.0.1–0.2`)** | `ticket_consumptions`, aturan SN wajib, `GET /stock?search=modem/zte`, & refund | **terverifikasi** | `v1211TicketEnhancements.test.ts` (22/22) | Kontrak `{ ok, duplicate, code, retryable }`, SHA-256 + `timingSafeEqual`, rate limit 429 |
| **Stok Kabel Roll & Meter (`v1.3.1.0`)** | `mode_stok = 'roll_meter'`, status `UTUH`/`TERBUKA`/`HABIS`, potong FIFO, & defisit | **terverifikasi** | `v1310CableRollMeter.test.ts` | Integer-cm presisi, `withTipeLock`, koreksi **1 / 2+ roll simultan**, & alert WA detail roll |
| **Integrasi Kabel Tiket Dual Route (`v1.3.1.0`)** | `/api/tickets/*` + `/api/integrasi/ticket/{jenis-kabel,pemakaian-kabel}` | **terverifikasi** | `v1310CableRollMeter.test.ts` | Idempoten, upsert otomatis bila meter berubah, & `DELETE` kembalikan ke roll asal |

## 🚀 Road Map v1.3.5 (Penyederhanaan Alur Gudang, Gabung Laporan & Aktifitas, Input Mobile Tengah, & Global Search)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Hapus Migrasi Kabel & Request (`v1.3.5`)** | Menghapus `CableLegacyMigrationModal`, `/api/catalog/cable/migrate`, & seluruh `/api/requests/*` | **terverifikasi** | `npm run lint` & `npm run build` | Mempercepat alur kerja gudang langsung ke mutasi & checklist tas |
| **Bersihkan Badge DB/Kantor Header & Footer (`v1.3.5`)** | Menghapus badge `MariaDB` / `Kantor Pusat ISP` / `Satu Kantor Tunggal` dari header & footer | **terverifikasi** | `npm run lint` & `npm run build` | Informasi koneksi DB terpusat di **Setting → Database MariaDB & Backup** |
| **Checklist Tas Sebagai Menu Navbar (`v1.3.5`)** | Mengonversi `ChecklistView` ke tab utama `Checklist Tas` khusus cek isi tas & `BAG_TEMPLATE` | **terverifikasi** | `npm run lint` & `npm run build` | Pengecekan keberangkatan/kepulangan tanpa memotong atau mereservasi stok gudang |
| **Global Search Header Tunggal (`v1.3.5`)** | 1 Search Bar di header menggantikan search lokal Katalog, Laporan, & Log Aktifitas | **terverifikasi** | `npm run lint` & `npm run build` | Filter langsung tab aktif + dropdown hasil cepat lintas menu |
| **`Laporan & Aktifitas` (2 Tab) + `Input` Mobile Tengah (`v1.3.5`)** | Gabung `Laporan` & `Masuk/Keluar` + pindah `Setting` mobile ke dropdown + `MobileInputScanSheet` | **terverifikasi** | `npm run lint` & `npm run build` | 5 menu desktop (4 Teknisi); tombol `Input` tengah mobile + retensi `motion` tanpa GSAP |
| **Isolasi `DEMO_MODE` & CLI `demo:seed` / `demo:clean` (`v1.3.5`)** | Kolom `is_demo` di 14 tabel (`18_v1315_demo_mode_isolation.sql`), `DemoDataService`, & toggle Setting 01 | **terverifikasi** | `demoModeAndScripts.test.ts` (**48/48**), `v1310CableRollMeter.test.ts` (**31/31**) | Sembunyikan/pulihkan data demo tanpa hapus data asli; guard produksi `--allow-production` |

## 🚀 Road Map v1.4.0 (Produk-Only, Dropdown 3 Kartu Kondisi & Layar Stok 3-Tab, Roll vs Meter Konsisten, & DB Bersih)

| Paket / Modul | Deskripsi Cakupan | Status | Pengujian Otomatis | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Hapus Total Tabel `Tipe Varian` (`19_v140`)** | Drop `tipe`, `tipe_nilai`, & `request`; pindahkan aturan ID, `mode_stok`, & FK ke `produk_id` | **terverifikasi** | Seluruh **29/29** test suite `backend/src/tests/*.ts` | Termasuk `v1310CableRollMeter.test.ts` (31/31) & `demoModeAndScripts.test.ts` |
| **Dropdown 3 Kartu & Layar Stok 3-Tab** | Klik produk → 3 kartu (*Total*, *Baru/Normal* = Baru+Baik, *Rusak*) → layar penuh `ProductStockDetailScreen.tsx` | **terverifikasi** | `npm run lint` & `npm run build` | Mengaktifkan tab otomatis sesuai kartu yang diklik via `/api/stock/products/:id/items` |
| **Kabel Roll vs Meter Konsisten** | Katalog & WA pakai Roll aktif (`UTUH+TERBUKA`); Masuk = Roll; Keluar = Roll Utuh vs Meter FIFO | **terverifikasi** | `v1310CableRollMeter.test.ts` (**31/31**) | Normalisasi tampilan Riwayat/Dashboard/Laporan tanpa memutasi log asli DB |
| **Startup DB Bersih & Demo Mode** | Init DB hanya `pengaturan`, `wa_config`, & 4 akun; contoh data di `DemoDataService` (`is_demo=1`) | **terverifikasi** | `demoModeAndScripts.test.ts` (**48/48**) | Produksi awal bebas data contoh; `npm run demo:seed` / `demo:clean` |

## 🚀 Road Map v1.4.1 (Slate Charcoal Dark Theme, Sliding Tabs, Sudut Konsentris, Navigasi Home, & Validasi Formulir)

| Paket / Commit | Deskripsi Cakupan | Status | Modul / Referensi | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **`867f63c` — Restyle UI & Navigasi Mobile** | Hero terpadu, menu Inggris (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), & bar bawah mobile | **terverifikasi** | `Navbar.tsx`, `MobileBottomNav.tsx`, `CardKit.tsx` | Tab `Home` ikon rumah + slot tengah mobile **Input & Scan** (`MobileInputScanSheet`) |
| **`7d1ee38` — Sudut Konsentris & Isolasi Splash** | Token `--r-outer`/`--r-pad`/`--radius-inner`, `.ui-concentric`, & `#app-splash` `1,3 detik` pra-login saja | **terverifikasi** | `index.css`, `index.html`, `main.tsx`, `Skeleton.tsx` | `data-skip-splash="1"` saat sudah ada sesi sehingga reload tampil `AppShellSkeleton`/`PageSkeleton` |
| **`c681ded` — `SlidingTabs` & Geser Antar-Tab** | Highlight tab spring (`pill` / `underline`) & transisi geser `TabSlideView` | **terverifikasi** | `SlidingTabs.tsx`, `TabSlideView.tsx` | Aktif di Catalog, Reports & Activity, Bag Check, & Ticket Integration Hub |
| **`fafcf05` — Overhaul Tema Gelap *Slate Charcoal*** | Permukaan `#181d26` (Layer 0) – `#3a465c` (Layer 4+), aksen `#4c9475`, bayangan `.ui-shadow-1..4`, & WCAG AA | **terverifikasi** | `frontend/src/index.css` | Tanpa hitam pekat; melunakkan `.dark\:text-white` & mengangkat kontras `.dark\:text-slate-500` |
| **`a49dc66` — UI `SettingsHub` & Validasi Formulir** | Stagger reveal 8 kartu `SettingsHub` (`useStaggerIn`) & validasi formulir global anti-tooltip | **terverifikasi** | `SettingsHub.tsx`, `formValidation.ts`, `index.css` | Sorot hijau/merah + getaran `ui-field-shake` (420 ms) + auto-focus field invalid |
| **Sinkronisasi Versi & Dokumentasi `1.4.1`** | Kenaikan versi root, frontend, backend, `/api/health`, `BackupService`, & seluruh dokumen `docs/` | **terverifikasi** | `version.ts`, `server.ts`, `backupService.ts`, `docs/*.md` | Selaras 100% antara kode aktual, API health, metadata backup, dan panduan |

## 🚀 Road Map v1.5.0 (Sistem Warna OKLCH 60-30-10, Komponen Bersama, Penguatan Sesi, & Pemeriksa Otomatis)

| Paket / Fase | Deskripsi Cakupan | Status | Modul / Referensi | Catatan Kunci |
| :--- | :--- | :--- | :--- | :--- |
| **Komponen UI Bersama (Tahap 1–8B)** | `Button`/`IconButton`, `FormControls`, `Modal`, `StatusPill`/`Spinner`, `Card`/`CardInset`, `Table`/`Pagination`, `Tabs`/`Segmented`, `Checkbox`/`Radio`/`Switch`, & `FormField` | **terverifikasi** | `frontend/src/components/common/` | Prop warna semantik penuh; isolasi cetak A4 & target sentuh mobile ≥ 44 px |
| **Navigasi, Filter, & Mode Demo** | Expanding/Push Sidebar, Mode Demo eksklusif Developer (`20_v142`), `Period Report`, paginasi laporan, & tema 2 mode | **terverifikasi** | `AppSidebar.tsx`, `DashboardPeriodFilter.tsx`, `WeeklyReport.tsx` | Paritas PostgreSQL & API integrasi tiket (`21_v142`) |
| **Penguatan Sesi (`22_v142`)** | Access token 15 menit, idle 6 jam, absolut 12 jam, kuota 2 perangkat, & panel **Active Sessions** | **terverifikasi** | `SessionService`, `ActiveSessionsPanel.tsx`, `httpClient.ts` | Hash SHA-256 penuh, `timingSafeEqual`, rotasi refresh *single-flight* |
| **Sistem Warna OKLCH (`palette.ts`)** | Migrasi seluruh komponen, role `inverse`/`control`/`track`/`text-inflow`/`text-outflow`, `lint:colors`, `check:contrast`, & `/dev/palette` dev-only | **terverifikasi** | `palette.ts`, `lint-colors.mjs`, `check-contrast.ts`, `verify-dist.mjs` | Kedua allowlist kosong (`[]`); 0 teks wajib gagal WCAG 4,5:1 |
| **Sinkronisasi Versi & Build `1.5.0`** | Versi `1.5.0` (root/frontend/backend, `version.ts`, `/api/health`, `BackupService`, docs), konsolidasi `CHANGELOG`, & `verify:dist` otomatis | **terverifikasi** | `package.json`, `scripts/verify-dist.mjs`, `AGENTS.md`, `docs/*.md` | `build:frontend` memaksa `cross-env NODE_ENV=production` |

---

## 📈 Log Perubahan Status Terkini
- **Tahap 0 s/d Tahap 8 (v1.2.0)**: Fondasi keamanan server-authoritative (`sesi`, `pengaturan`, `token_konfirmasi`, `sampah_hapus`), Katalog bertingkat, Box & stok fisik, antarmuka katalog modern, arsip & restore, siklus request awal, cetak label QR A4 presisi, dan notifikasi Fonnte tuntas & terverifikasi.
- **v1.2.5 (Paket 1 s/d 7 & Solid Refactor)**: Penegakan RBAC terpusat, perbaikan ekspor ExcelJS bebas CWE-1236, konsolidasi menu Tools, kategori `Alat` vs `Barang Habis Pakai` & kondisi item, scanner kamera, template cetak A4, WA Alert berjenjang 15 menit, dan branding logo baru.
- **v1.2.6 – v1.3.1.0**: Unifikasi model kanonik, WA 4 slot ON/OFF, auto-refresh 5m, lembar pengesahan dinamis, MariaDB strict auth, login-only, peleburan role `admin`, izin fitur slider, dual WA gateway, hapus massal `"delete"`, impor Excel/Google Sheet, silent production auto-update, pemisahan log user, mode display katalog, integrasi tiket idempoten, & sistem kabel `roll_meter`.
- **v1.3.5 (Penyederhanaan Alur, Gabung `Laporan & Aktifitas`, Global Search Header, `Checklist Tas`, & Mobile `Input` Tengah)**: Menghapus fitur & endpoint `Request` (`/api/requests/*`) dan `Migrasi Kabel Lama` (`/api/catalog/cable/migrate`), mengonversi `Checklist Tas` ke menu navbar mandiri tanpa potong stok, menggabungkan `Laporan` & `Masuk/Keluar`, dan menambah isolasi `DEMO_MODE`.
- **v1.4.0 (Produk-Only, Dropdown 3 Kartu & Layar Stok 3-Tab, Konsistensi Kabel Roll vs Meter, & Startup DB Bersih)**: Menghapus permanen tabel `tipe`/`tipe_nilai`/`request` (`19_v140_remove_tipe_variant.sql`) dan file sisa `v1.3.5`, menghadirkan dropdown 3 kartu kondisi (*Total*, *Baru/Normal*, *Rusak*) yang membuka layar penuh stok 3-tab (`ProductStockDetailScreen.tsx`), menyeragamkan pembacaan Roll vs Meter kabel pada Katalog/Masuk/Keluar/Riwayat/WA/Laporan, serta membersihkan inisialisasi awal DB (`is_demo = 0` hanya konfigurasi & 4 akun, contoh data dipindah ke `DemoDataService`). Verifikasi: **29/29 test suite PASS**, `npm run lint` & `npm run build` lulus 100%.
- **v1.4.1 (*Slate Charcoal Dark Theme*, `SlidingTabs`, Sudut Konsentris, Navigasi `Home`, Peningkatan `SettingsHub`, & Validasi Formulir Global)**: Menerapkan 5 commit pasca-v1.4.0 (`867f63c`, `7d1ee38`, `c681ded`, `fafcf05`, `a49dc66`) — sistem warna gelap Slate Charcoal bertingkat (`#181d26`–`#3a465c`), sudut konsentris bersarang + isolasi splash pra-login 1,3 detik, highlight tab & geser isi antar-tab dengan `motion`, navigasi `Home` & sub-tab berbahasa Inggris, stagger `SettingsHub`, validasi input global tanpa tooltip browser (`formValidation.ts`), serta menaikkan versi aplikasi, `/api/health`, backup JSON, dan seluruh dokumentasi ke **`1.4.1`**.
- **v1.5.0 (Sistem Warna OKLCH 60-30-10, Komponen Bersama, Penguatan Sesi, & Build Produksi Terjaga)**: Mengonsolidasikan seluruh tahapan pasca-`v1.4.1` (2026-12-06 s/d 2026-12-21), memigrasikan seluruh komponen ke token semantik dari `frontend/src/theme/palette.ts`, menghapus keluarga warna di luar palet & nilai arbitrer `[var(--color-*)]`, menambahkan `lint:colors`, `check:contrast` (248 pasangan WCAG 2.1), `/dev/palette` dev-only, `verify:dist` otomatis pada `npm run build` dengan `cross-env NODE_ENV=production`, serta menaikkan versi aplikasi, `/api/health`, backup JSON, `CHANGELOG.md`, `AGENTS.md`, dan dokumentasi ke **`1.5.0`**.
