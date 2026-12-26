# CHANGELOG.md - Riwayat Versi & Perubahan FieldOps IT

![Version](https://img.shields.io/badge/version-v1.5.0-emerald.svg)

Semua perubahan penting dan riwayat rilis proyek **FieldOps IT** dicatat secara kronologis dalam file ini.

## 📲 [Belum Dirilis] — Penerjemah Format Nomor WA Per Gateway, Audit Lengkap Log OTP, & Polling Status - 2026-12-26
### Ditambah
- **Penerjemah Format Nomor Tujuan Per Gateway (`08` / `62` / `+62`)** (`phoneUtils.ts`, `fonnte.ts`, `whatsappAlertService.ts`, `WaConfigTab.tsx`):
  - Gateway 1 (Utama) dan Gateway 2 (Cadangan) masing-masing memiliki pilihan **Format Nomor Tujuan** terpisah (`08xxxxxxxx`, `62xxxxxxxx`, `+62xxxxxxxx`; default `08`) yang berlaku untuk seluruh pesan WA keluar sambil menjaga ID grup/JID (`@g.us`, `@s.whatsapp.net`, `@newsletter`, `@lid`) tetap utuh.
- **Polling Status OTP Netral (`GET /api/auth/reset-password/status/:trackingId`) & Banner Info Biru (`LoginScreen.tsx`)**:
  - `POST /api/auth/reset-password/request` mengembalikan `trackingId` berumur singkat (5 menit); klien memantau status tiap 3 detik (~66 detik) dari banner **info biru** ke **hijau** (terkirim) atau **merah** (gagal + reset cooldown) dengan tetap menjaga anti-enumerasi.

### Diperbaiki
- **Delivery Logs WA Alerts & Audit Semua Percobaan OTP**:
  - `WhatsappAlertService.getLogs()` menggabungkan log DB dan `localLogs` (deduplikasi per `id`, memprioritaskan status akhir) dan menulis peringatan bila tulis DB gagal.
  - `PasswordResetService.requestOtp()` mencatat seluruh percobaan OTP ke `wa_delivery_logs`, termasuk alasan penahanan (`DITAHAN: ...`).

## 📲 [Belum Dirilis] — Antrean Simulasi Ketikan WhatsApp 60–84 KPM, Perbaikan OTP Gagal, & Webhook Kustom - 2026-12-26
### Ditambah
- **Antrean Pengiriman Latar Belakang & Simulasi Ketikan Manusia (60–84 KPM)** (`backend/src/integrations/whatsapp/typingQueue.ts`):
  - Seluruh pesan WhatsApp keluar (OTP, notifikasi perubahan sandi, pengajuan pembelian, alert stok konsolidasi, dan alert kabel) kini diantrekan berurutan (FIFO) di latar belakang dengan kecepatan ketik acak **60–84 KPM** dan jeda antar pesan 2–4 detik.
  - **Fonnte** memakai parameter native `typing: true` + `duration`; **Wablas** dan **Webhook kustom** menerapkan jeda antrean backend sekaligus metadata JSON `typing`, `typingDurationSeconds`, dan `typingWpm`.
- **Dukungan Webhook Kustom Lengkap (`fonnte.ts`, `WaConfigTab.tsx`)**:
  - Pilihan format header autentikasi (`Bearer`, `Token`, header kustom / `X-API-Key`, `Tanpa Auth`), panduan payload JSON keluar, dan validasi URL tujuan (menolak alamat loopback, privat, dan metadata lokal).

### Diperbaiki
- **Penanganan Gagal Kirim OTP & Sukses Palsu Gateway**:
  - Respons HTTP 200 dengan `status: false` (Fonnte/Wablas) atau `status/success/ok: false` (Webhook) kini dikenali akurat sebagai `FAILED`.
  - `POST /api/auth/reset-password/request` memeriksa kesiapan & kesehatan gateway sebelum memeriksa username (`503` gangguan netral bila belum siap/bermasalah, anti-enumerasi); `LoginScreen.tsx` menampilkan banner error tanpa memulai cooldown 60 detik.
  - Seluruh log OTP, notifikasi keamanan, dan uji koneksi tercatat di `wa_delivery_logs` (`DIANTREKAN` → `BERHASIL`/`GAGAL`/`SIMULASI`) dengan respons teknis gateway dan kode OTP disamarkan (`******`).
  - `sendTestMessage` dan `sendTestGateway` mengembalikan status sebenarnya dan `WhatsAppConfigModal.tsx` menyegarkan log baik saat sukses maupun gagal.

## 🔐 [Belum Dirilis] — Lupa Kata Sandi OTP WhatsApp, Ikon Mata Sandi, & Perbaikan Login Iframe/Safari - 2026-12-26
### Ditambah
- **Reset Kata Sandi Berbasis OTP WhatsApp 6 Digit (`25_password_reset_otp.sql`, `PasswordResetService`)**:
  - Form **Lupa Kata Sandi** satu halaman di `LoginScreen.tsx` kini menggunakan **Username**, **Kode Verifikasi WhatsApp (6 Digit)** dengan tombol **Kirim Kode** (hitung mundur 60 detik), **Kata Sandi Baru**, dan **Konfirmasi Kata Sandi Baru**.
  - Menambahkan `POST /api/auth/reset-password/request` dan memperbarui `POST /api/auth/reset-password` dengan hash `PBKDF2 100.000 iterasi SHA-256 + 16-byte random salt` dan verifikasi waktu konstan (`timingSafeEqual`).
  - Batas per akun dihitung langsung di database (MariaDB, PostgreSQL, & memori lokal): berlaku **5 menit**, sekali pakai, kode baru membatalkan kode lama, maks **5 salah percobaan** langsung hangus, jeda kirim ulang **60 detik**, batas **3 kode / 1 jam**, **7 kode / 24 jam**, dan **3 perubahan kata sandi / 24 jam**.
  - Respons permintaan maupun kegagalan verifikasi diseragamkan (**anti-enumerasi**), termasuk saat akun tidak terdaftar, belum punya nomor WA, terkena batas kuota, atau gateway WA gangguan.
  - Pengiriman OTP & notifikasi keamanan perubahan sandi selalu memakai **Gateway WA 1 (Utama)** dengan **failover otomatis ke Gateway WA 2 (Cadangan)** ke nomor yang tersimpan di akun.
- **Kewajiban Nomor WhatsApp Akun Baru & Ubah Nomor WA Akun Lama**:
  - `CreateUserTab.tsx` dan `POST /api/auth/users` kini mewajibkan **Nomor WhatsApp** valid/ternormalisasi (`62...`, via `phoneUtils.ts`).
  - Menambahkan `PATCH /api/auth/users/:id/phone` (izin `users_manage`, Admin tidak bisa mengubah akun Developer), aksi log `ubah_nomor_wa`, tampilan nomor WA / *"Belum ada no. WA"*, dan dialog **Ubah Nomor WhatsApp** di `UserManagementTab.tsx`.
- **Komponen Bersama `PasswordInput` (Ikon Mata Seragam)**:
  - `PasswordInput` di `common/FormControls.tsx` diterapkan pada seluruh 8 input kata sandi / token rahasia di aplikasi (`LoginScreen`, `CreateUserTab`, `ConfirmDeleteModal`, `UserRoleSwitcher`, `CatalogV2Manager`, `WaConfigTab`, `SystemCheckPanel`).

### Diperbaiki
- **Login Preview Iframe & Tab Langsung Safari macOS**:
  - Deteksi iframe otomatis di `httpClient.ts` (`X-FieldOps-Embed: 1`) dan `backend/src/routes/auth.ts`: `HttpOnly; Secure; SameSite=None; Partitioned` untuk iframe HTTPS dan `HttpOnly; Secure; SameSite=Lax` untuk tab langsung (Safari macOS), serta pembersihan kedua varian cookie saat logout.
  - Reset kata sandi mandiri kini mencabut seluruh sesi aktif (`sesi` dan `sessions`), mencatat di Activity Log, dan mengirim notifikasi keamanan WA ke pemilik akun.
- **Penyederhanaan Mode SN (`24_v151_simplify_sn_modes.sql`), Integrasi Tiket Auto Generate SN, & Konkurensi `id_aktivitas` PostgreSQL**:
  - Mode stok disederhanakan menjadi `Scan SN` (`scan_sn`) dan `Auto Generate SN` (`otomatis`, `roll_meter` tetap utuh).
  - Integrasi tiket (`GET /api/tickets/stock`, `POST /api/tickets/consume`, `POST /api/tickets/refund`) menampilkan produk `Auto Generate SN` dengan `tracking: 'quantity'` agar bisa langsung dipilih & dipotong tanpa `SKU_NOT_FOUND`.
  - Perbaikan `duplicate key` pada `transaksi_id_aktivitas_key` di PostgreSQL (`activityLogService.ts`) via `pg_advisory_xact_lock`, query koneksi transaksi aktif, dan loop retry `SAVEPOINT`.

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
