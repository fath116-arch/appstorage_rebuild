# AGENTS.md - Panduan Rekayasa, Keamanan, & Desain AI Studio / Developer

Dokumen ini merupakan kontrak teknis mutlak bagi Agen AI (LLM) dan pengembang yang bekerja pada repositori **FieldOps IT**. Setiap perubahan kode, konfigurasi, maupun antarmuka wajib mematuhi seluruh invarian, standar rekayasa perangkat lunak, aturan keamanan berlapis, panduan UI/UX **v1.5.0**, serta protokol pelacakan perubahan di bawah ini.

> Berlaku untuk **v1.5.0+**. Baca Bagian 0 sebelum mengubah berkas apa pun.

---

## 📚 0. Peta Dokumen (Sumber Kebenaran)

Sebelum mengubah kode, baca dokumen otoritas yang relevan. Bila terdapat perbedaan antar dokumen, gunakan kolom **Otoritas untuk**.

| Dokumen | Otoritas untuk | Wajib dibaca bila mengubah |
|---|---|---|
| `README.md` | Ringkasan fitur, versi rilis aktif, tumpukan teknologi | Fitur baru, pembaruan versi |
| `docs/TEMA_DAN_DESAIN.md` | Token *Slate Charcoal*, sage-emerald, radius konsentris, `.glass`, cetak A4 | Tampilan, warna, bayangan, bentuk komponen |
| `docs/UI_ANIMASI.md` | Daftar komponen UI, *SlidingTabs*, & animasi per layar (Desktop/Mobile) | Komponen UI, animasi `motion`, tata letak per perangkat |
| `docs/UX_WRITING.md` | Nada suara, istilah baku, nama menu Inggris, pola pesan & validasi | Teks antarmuka, label, toast, pesan galat/kosong |
| `docs/DATA.md` | Skema MariaDB `01`–`19` (Produk-Only), isolasi demo, mutasi stok, UTC↔WIB | Skema, migrasi, logika stok/kabel |
| `docs/DEPLOY.md` | Deployment Docker/Native & referensi endpoint API kanonik | Endpoint API baru, environment server |
| `docs/PERAN_DAN_AKSES.md` | Matriks RBAC 3 peran, 19 `FeatureKey`, sesi cookie, Tier konfirmasi | Autentikasi, otorisasi, izin fitur |
| `docs/INTEGRASI_TIKET.md` | Kontrak API Key eksternal, idempotensi tiket, & rute kabel tiket | Webhook `/api/tickets/*` & `/api/integrasi/ticket/*` |
| `docs/SKRIP_CLI.md` | Utilitas CLI setup, pemulihan sampah, backup, & mode demo | Skrip NPM & utilitas CLI |
| `CHANGELOG.md` & `docs/CHANGELOG.md` | Riwayat rilis tersinkron | Setiap perubahan fitur/perbaikan |

---

## 🛑 1. Invarian Mutlak (Dilarang Dilanggar)

1. **Kriptografi Kata Sandi**:
   - Seluruh hashing kata sandi wajib memakai **PBKDF2** minimal **100.000 iterasi SHA-256** dan **16-byte random salt** (`backend/src/services/authService.ts` & `frontend/src/utils/security.ts`).
   - Dilarang menurunkan jumlah iterasi, memakai MD5/SHA-1, atau menyimpan kata sandi sebagai *plain text*.

2. **Pencegahan Formula Injection Ekspor (CWE-1236)**:
   - Setiap nilai string yang diekspor ke CSV, Excel (`.xlsx`), atau PDF wajib melewati `sanitizeFormulaInput()` (`frontend/src/utils/security.ts` & `backend/src/utils/security.ts`).
   - Karakter pemicu formula di awal string (`=`, `+`, `-`, `@`, `\t`, `\r`) wajib diprefiks tanda petik tunggal (`'`).

3. **Disiplin Tema *Slate Charcoal*, Token Semantik, & *Zero-Pill Border***:
   - Seluruh warna bersumber dari satu sumber kebenaran di `frontend/src/theme/palette.ts` (di-inject ke CSS variables & dipetakan lewat `@theme inline` di `frontend/src/index.css`) dan wajib mematuhi `docs/TEMA_DAN_DESAIN.md`.
   - **Aturan Warna**:
     - Warna **hanya** boleh didefinisikan atau diubah di `frontend/src/theme/palette.ts`.
     - Dilarang menulis warna literal (`#hex`, `rgb()`, `hsl()`, `oklch()`) di komponen, keluarga Tailwind di luar palet (`blue`, `teal`, `cyan`, `indigo`, `sky`, `purple`, `red`), nilai arbitrer `[var(--color-*)]`, `text-accent-strong` untuk teks, maupun pasangan `bg-fg` / `text-card`.
     - Kelas ramp (mis. `bg-slate-900`) hanya diperbolehkan untuk titik indikator, bar data, blok kontras gelap, dan lembar cetak (rujuk **Daftar Pengecualian Sah** di `docs/TEMA_DAN_DESAIN.md`).
     - Prop warna pada komponen bersama wajib memakai nama semantik (`accent`, `success`, `warning`, `danger`, `info`, `neutral`, `inverse`).
   - **Token Semantik Wajib**: komponen wajib memakai token semantik (`bg-page`, `bg-card`, `bg-inset`, `bg-elevated`, `bg-control`, `bg-track`, `bg-inverse`, `border-line`, `text-fg`, `text-fg-sub`, `text-fg-muted`, `text-fg-label`, `text-accent-text`, `text-inflow`, `text-outflow`, `bg-cta`, `bg-accent-soft`, `success-*`, `warning-*`, `danger-*`, `info-*`, dsb.). `npm run lint:colors` dijalankan ketat di seluruh `frontend/src` dengan kedua allowlist (`scripts/lint-colors.allowlist.json` dan `scripts/lint-colors-arbitrary.allowlist.json`) kosong.
   - **Zero-Pill Border**: dilarang menambahkan border atau pill putih mencolok pada elemen navigasi, item menu, dan avatar profil di tema gelap; gunakan token halus `border-line` / `border-line-subtle`. Aturan ini **tidak** melarang bentuk kapsul (`rounded-full`) pada tab, tombol aksi, badge status, dan kolom input satu baris.
   - Mode gelap menggunakan hierarki **Slate Charcoal** tanpa hitam pekat, teks kontras WCAG AA (`>= 4.5:1`), dan aksen utama *sage-emerald* (dibatasi pada aksi utama, state aktif/terpilih, dan status sukses sesuai rasio 60-30-10). Status semantik: Aman = `success-*`, Menipis = `warning-*`, Habis/Rusak = `danger-*`, Info = `info-*`.

4. **Isolasi Rahasia & *Zero Account Leakage***:
   - Dilarang melakukan *hardcode* API Key, Token WhatsApp Gateway (Fonnte), kredensial MariaDB, atau secret key pada `frontend/*` maupun `backend/*`.
   - Seluruh kredensial privat dimuat hanya di backend melalui `process.env` (dideklarasikan kosong di `.env.example`, dilarang memakai prefiks `VITE_`).
   - Cadangan JSON (`backend/src/services/backupService.ts`) wajib 100% bebas dari tabel akun, hash, atau salt kata sandi (*Zero Account Leakage*).

5. **Transaksi Mutasi Atomik**:
   - Seluruh pencatatan mutasi stok (`stock.ts`, `stockService.ts`, `cableStockService.ts`, `importService.ts`) wajib dieksekusi atomik di dalam satu transaksi database (`runTransaction` / `executeTransaction` pada `backend/src/db/database.ts`) untuk menjamin konsistensi sisa stok dan ledger.

6. **Model Data Kanonik Produk-Only**:
   - Hierarki inventori adalah **`jenis` → `produk` → `item` / `stok_jumlah`**. Lapisan `Tipe Varian` (`tipe`, `tipe_nilai`) dan fitur `Request` telah dihapus permanen sejak v1.4.0 (`19_v140_remove_tipe_variant.sql`). Dilarang memunculkannya kembali di skema, API, maupun teks UI.
   - `mode_stok` (`per_id` | `jumlah` | `roll_meter`), aturan ID (`prefix_id`, `pola_id`, `id_dikunci`), dan ambang WA (`wa_thresholds`) menempel langsung pada **`produk_id`**.
   - Aritmetika kabel `roll_meter` wajib memakai **integer sentimeter** (`toCm` / `fromCm` di `cableStockService.ts`) untuk mencegah *floating-point drift*.

7. **Zona Waktu (UTC ↔ WIB)**:
   - Backend mengunci `process.env.TZ = 'UTC'` dan menyimpan waktu dalam UTC (`toMysqlUtcSeconds` / `toMysqlUtcDatetime`). Tampilan UI, ID harian `AKT-YYYYMMDD-NNNN`, dan laporan mingguan (Senin 00:00 – Minggu 23:59:59 WIB) wajib dikonversi ke `Asia/Jakarta` via `timezone.ts`.

8. **Animasi `motion`, Tanpa GSAP**:
   - Seluruh animasi terprogram wajib memakai pustaka **`motion`**. GSAP dilarang.

---

## 🛠️ 2. Standar Rekayasa Program (*Software Engineering*)

### A. Arsitektur & Struktur Modul
- **Frontend**: React 19 SPA berbasis Vite (`frontend/src/App.tsx`), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript.
- **Backend API**: Express 5 + MariaDB 11 (`backend/src/server.ts`, `backend/src/routes/`, `backend/src/services/`).
- **State Management**: `InventoryContext` (state katalog, stok, mutasi, checklist, *global search*, auto-refresh senyap 5 menit), `AuthContext` (sesi server-authoritative), `ThemeContext` (Terang / Gelap / Sistem), dan `ToastContext`.
- **Komponen Bersama**: Gunakan ulang komponen di `frontend/src/components/common/` (`CardKit`, `SlidingTabs`, `TabSlideView`, `CountUp`, `Skeleton`, `PageEnter`, `ConfirmDeleteModal`) sebelum membuat komponen baru.

### B. Aturan Ketat Kualitas Kode
1. **Disiplin TypeScript (*Zero-Any*)**:
   - **Dilarang keras** menulis tipe `any` (`: any`, `as any`, `<any>`) pada kode baru maupun blok kode yang dimodifikasi. Gunakan `unknown` dengan *type guard*, antarmuka/tipe eksplisit, dan tipe `Record<string, unknown>`.
   - Setiap fungsi service publik, utilitas, dan handler API wajib memiliki tipe parameter dan tipe kembalian yang jelas (termasuk `catch (err: unknown)` dengan ekstraksi pesan lewat `errorUtils.ts`).
2. **Paritas Penyimpanan Ganda (MariaDB SQL ↔ Memori Lokal)**:
   - Setiap penambahan/perubahan query SQL, kolom tabel, atau kontrak service wajib mempertahankan paritas pada `backend/src/db/memoryHandlers/` (`authMemory.ts`, `catalogMemory.ts`, `stockMemory.ts`, `legacyMemory.ts`) dan `memoryStore.ts` agar pengujian otomatis tetap berjalan deterministik.
   - Jangan pernah mengubah file migrasi SQL lama yang sudah rilis; buat file migrasi baru bernomor urut (`20_...`) yang idempoten.
3. **Konkurensi & Integritas Operasional**:
   - Operasi sensitif pada roll kabel dan stok ber-ID wajib menjaga penguncian transaksi/urutan FIFO (`TERBUKA` terkecil terlebih dahulu lalu `UTUH` terlama) tanpa mengubah log asli secara destruktif (*append-only ledger*, koreksi lewat `correction_of_id`, pembatalan lewat `tx_status = 'DIBATALKAN'`).
   - Pertahankan isolasi data demo (`is_demo = 1`) melalui `demoModeSqlPredicate` dan `DemoDataService`.
4. **Kebersihan React, Hooks, & Performa**:
   - Hindari *infinite re-render*: jangan memperbarui state langsung di badan komponen, dan hindari menaruh array, objek, atau fungsi non-stabil di dependency array `useEffect` (gunakan nilai primitif atau `useCallback`/`useMemo`).
   - Pisahkan modal berukuran besar dengan `React.lazy` + `ModalSkeleton`.
   - Pesan galat jaringan/server frontend terpusat di `frontend/src/services/httpClient.ts` dan `frontend/src/utils/errorUtils.ts`; pesan galat backend di `backend/src/utils/errorUtils.ts`. Dilarang memakai `window.alert`, `window.confirm`, atau `window.prompt`.

---

## 🔒 3. Standar Keamanan Ketat (*Defense-in-Depth*)

1. **Otentikasi Server-Authoritative, RBAC, & Konfirmasi Bertingkat**:
   - Sesi login disimpan di tabel `sesi` (`SessionService`) via cookie `HttpOnly` + `SameSite=Lax` (`Secure` di produksi) dengan rotasi *refresh token* anti-replay dan pengikat perangkat (`device_id_hash`). Jangan pernah menyimpan token sesi atau mempercayai peran dari `localStorage` atau body request klien.
   - Setiap endpoint terproteksi wajib memasang middleware dari `backend/src/middleware/authMiddleware.ts`: `requireAuth`, serta `requireRole(...)` dan/atau `requireFeature(...)` sesuai `backend/src/utils/permissions.ts` (`developer`, `admin`, `technician`).
   - Aksi berisiko tinggi wajib memverifikasi token sekali pakai via `requireConfirmation(...)` (`ConfirmationService` Tier 2 `approve` / Tier 3 `"delete"` + re-autentikasi 15 menit).

2. **Anti-SQL Injection & Validasi Input Ketat**:
   - **100% Parameterized Queries**: seluruh perintah SQL wajib memakai placeholder `?` (`executeQuery` / `tx.execute`). Dilarang keras menggabungkan input pengguna ke string SQL melalui konkatenasi atau *template literal*.
   - Validasi seluruh `req.params`, `req.query`, dan `req.body` di batas router/service (tipe data, panjang string, enum valid, ID bilangan bulat positif, serta batas paginasi `limit` dan `offset`).

3. **Anti-XSS & Pelolosan Konten**:
   - Gunakan *text binding* bawaan React (`{value}`). **Dilarang** memakai `innerHTML`, `outerHTML`, `document.write`, atau `dangerouslySetInnerHTML` untuk konten dinamis atau input pengguna.
   - Setiap pembuatan markup HTML cetak, laporan, atau berkas unduhan wajib menyaring seluruh nilai string lewat `escapeHtml()` (`frontend/src/utils/security.ts`).
   - Validasi URL dinamis pada tautan atau *redirect* untuk memblokir skema berbahaya (`javascript:`, `data:`, `vbscript:`).

4. **Anti-SSRF (*Server-Side Request Forgery*) pada Fetch Eksternal**:
   - Setiap layanan backend yang mengambil atau mengirim permintaan ke URL eksternal (mis. impor Google Spreadsheet pada `importService.ts`, gateway WhatsApp, pengujian Cloudflare Tunnel) wajib mem-parse URL memakai `new URL(rawUrl)`, membatasi skema hanya `https:` (atau `http:` bila konfigurasi lokal eksplisit), memvalidasi *allowlist* domain bila relevan, serta **menolak alamat loopback, privat, dan metadata lokal** (`localhost`, `127.0.0.0/8`, `::1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`).

5. **Rate Limiting & Keamanan API Key / Berkas**:
   - Endpoint autentikasi (`/login`, `/reset-password`), konfirmasi sensitif, dan integrasi webhook tiket wajib dilindungi `createRateLimiter` (`backend/src/middleware/rateLimitMiddleware.ts`) atau *sliding-window rate limiter* per API Key dengan header standar (`X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`, `HTTP 429`).
   - API Key eksternal (`api_keys`) hanya disimpan sebagai hash SHA-256 dan diverifikasi menggunakan perbandingan konstan `crypto.timingSafeEqual`.
   - Operasi baca/tulis berkas di server (mis. `backups/`, pembersihan, unduhan) wajib menormalisasi path dengan `path.resolve` dan memverifikasi batas direktori (`resolvedPath.startsWith(baseDir + path.sep)` — *path confinement*) untuk mencegah *Path Traversal*.

6. **Header Keamanan & CORS**:
   - Pertahankan header keamanan pada `backend/src/server.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`) dan dilarang mengaktifkan CORS wildcard (`Access-Control-Allow-Origin: *`) pada endpoint berautentikasi cookie.

---

## 🎨 4. Aturan UI/UX, Validasi Formulir, & Animasi (`v1.5.0`)

Detail spesifikasi berada pada `docs/TEMA_DAN_DESAIN.md`, `docs/UI_ANIMASI.md`, dan `docs/UX_WRITING.md`. Ringkasan wajib yang harus dijaga:

### A. Tata Letak, Bentuk, & Tema *Slate Charcoal*
- **Kartu & Elevasi**: Kartu utama memakai `.glass` solid (menggunakan `--color-surface-card` / `bg-card` tanpa blur di atas `--color-bg-page` / `bg-page`) dengan `--radius-card: 2rem` dan bayangan bertingkat `.ui-shadow-1..4`.
- **Sudut Konsentris (*Concentric Nested Corners*)**: Terapkan rumus `r_inner = max(0px, r_outer - padding)` melalui `.ui-concentric`, `.ui-inset`, `.ui-skeleton-nested`, dan `--radius-inner`; jangan mengarang nilai radius manual. Modal, bottom sheet, dan dropdown memakai `rounded-3xl` (`2rem`).
- **Bentuk Kontrol**: Tab, tombol aksi, badge status, dan input/select satu baris memakai `rounded-full` (`px-4`, label di atas kolom pill sejajar otomatis via `label:has(+ ... .rounded-full)`). Textarea mengikuti sudut konsentris wadahnya.
- **Navigasi 5 Menu & Mobile**: Desktop menampilkan 5 menu utama (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` — 4 untuk Teknisi) plus satu *Global Search Bar* header; Mobile (`< 768px`) memindahkan `Settings` ke dropdown logo dan menampilkan `MobileBottomNav` 5 slot (`Home` · `Catalog` · **`Input`** tengah · `Bag Check` · `Reports`) + `MobileInputScanSheet`.
- **Validasi Formulir Global (`formValidation.ts`)**: Pertahankan kompatibilitas dengan `installGlobalFormValidation` di `frontend/src/utils/formValidation.ts` — tooltip native browser diblokir; kolom valid ditandai `[data-field-valid="true"]` (ring emerald), sedangkan kolom invalid/kosong ditandai `[data-field-invalid="true"]` (ring rose) + getaran `ui-field-shake` (`420 ms`) dan fokus otomatis ke kolom pertama yang bermasalah.
- **Isolasi Layar Pembuka (`1,3s`)**: `#app-splash` (`sp-text-shimmer` **1,3 detik** di `index.html`) hanya tampil pada pemuatan pra-login. Reload pasca-login dilewati otomatis via `data-skip-splash="1"` sehingga langsung menampilkan `AppShellSkeleton` / `PageSkeleton`.
- **Cetak A4**: Gunakan `.print-sheet` (`210mm × 296mm`), kartu label `190 × 89 mm`, dan kelas `.no-print` pada kontrol non-cetak.

### B. Konvensi Bahasa & *UX Writing* (`docs/UX_WRITING.md`)
- **Nama Menu & Sub-Tab**: Bahasa Inggris ringkas (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`, `Cards` / `Dense Table` / `Compact List`, `System Check`, `Database & Backup`, `User Accounts`, `Activity Logs`, dsb.). Dilarang memakai istilah `Dashboard` atau `Tipe Varian`.
- **Konten & Interaksi**: Bahasa Indonesia baku yang sopan dan ringkas, menyapa dengan **"Anda"**, kalimat aktif, tanpa tanda seru berlebihan.
- **Istilah Baku**: `Produk` (bukan Varian/Tipe), `Storage Box`, `Barang Masuk` / `Barang Keluar`, `Nomor seri (SN)`, `Kata sandi`, `Tautan`, `Cadangan`, `Keranjang Keluar`.
- **Tombol & Pesan**: Tombol CTA diawali kata kerja + hasil (*"Simpan Barang Masuk"*); hindari `"OK"`, `"Submit"`, `"Ya"`. Pesan galat = *apa yang terjadi + langkah berikutnya*; *empty state* = *apa ini + mengapa kosong + cara memulai*.

### C. Aturan Animasi (`motion`)
1. Gunakan **`motion`** (`animate`, `stagger`, `motion.div`, `useSpring`) — **dilarang GSAP**.
2. Hormati `prefers-reduced-motion` (`useReducedMotion()` / `matchMedia`); hanya spinner kecil `animate-spin` yang tetap berputar.
3. Gunakan `SlidingTabsTrack`/`SlidingTab` (`HeroTabsTrack`/`HeroSegmentedTrack`) dan `TabSlideView` untuk perpindahan tab dengan highlight meluncur serta geser konten terarah.
4. Tandai elemen stagger dengan `data-anim-card`, `data-anim-item`, `data-anim-seg` (total sebaran `useStaggerIn` maksimal `0,5 detik`); angka KPI wajib memakai `<CountUp />`; animasi bawaan Recharts dimatikan.
5. Gunakan `Skeleton` (`PageSkeleton`, `AppShellSkeleton`, `ModalSkeleton`) untuk status loading; **jangan** meninggalkan `transform` pada elemen induk modal `position: fixed`.
6. Perpindahan halaman dan ganti tema memakai *View Transitions API* dengan fallback langsung ganti; setiap komponen baru wajib dicatat perbedaan **Desktop (`>= 768px`)** vs **Mobile (`< 768px`)** di `docs/UI_ANIMASI.md`.

---

## 🔍 5. Prosedur Verifikasi & *CI Gate* Sebelum Commit / Push

Sebelum menyatakan tugas selesai, jalankan gerbang verifikasi berikut secara berurutan dan pastikan seluruhnya lulus:

1. **Kompilasi & Build Produksi**:
   ```bash
   npm run build
   ```
   Wajib lulus tanpa galat Vite, CSS, maupun TypeScript; build memverifikasi `frontend/dist` tanpa `PalettePreview` (`verify:dist` otomatis).
2. **Pemeriksaan Tipe & Warna (Linting)**:
   ```bash
   npm run lint
   ```
   Menjalankan `tsc --noEmit` dan `lint:colors` (wajib lulus tanpa error di `frontend/` maupun `backend/`).
3. **Pemeriksaan Kontras Token Warna**:
   ```bash
   npm run check:contrast
   ```
   Wajib bila menyentuh token warna; ambang teks normal **4,5:1** (`3,0–4,49:1` ditandai *hanya teks besar*).
4. **Pemeriksaan Keamanan Dependensi**:
   ```bash
   npm audit
   ```
   Jalankan bila lockfile tersedia atau ada perubahan dependensi.
5. **Uji Regresi Backend Otomatis (Wajib bila mengubah API, service, skema DB, keamanan, atau logika bisnis)**:
   Jalankan test suite relevan di `backend/src/tests/*.test.ts` (seperti `systemSetup.test.ts`, `canonicalSystem.test.ts`, `demoModeAndScripts.test.ts`, `v1310CableRollMeter.test.ts`, `v128Updates.test.ts`, `v1211TicketEnhancements.test.ts`, serta `npm run test:backup` bila menyentuh backup/restore).
6. **Cek Manual Perubahan UI** *(bila menyentuh tampilan)*:
   Periksa `/dev/palette` (terang dan gelap berdampingan), tema Terang dan tema Gelap *Slate Charcoal*, tata letak Mobile (`< 768px`) vs Desktop (`>= 1280px`), validasi formulir, dan perilaku `prefers-reduced-motion: reduce`.

Bila salah satu pemeriksaan tidak dapat dijalankan (mis. tanpa akses jaringan atau tanpa instance MariaDB), nyatakan eksplisit pada bagian verifikasi dan asumsi — **dilarang** mengklaim lulus tanpa menjalankannya.

---

## 📝 6. Pelacakan Perubahan Agen AI (Ringkas & Wajib)

### A. Aturan Kerja
1. **Satu tugas, satu cakupan.** Jangan mencampur refaktor tak terkait dengan perbaikan/fitur yang diminta.
2. **Baca sebelum mengubah.** Periksa kode sumber dan dokumen otoritas terkait sebelum mengedit; jangan berasumsi nama simbol atau kolom DB.
3. **Commit terstruktur.** Gunakan format konvensional: `tipe(cakupan): ringkasan` (`feat`, `fix`, `refactor`, `style`, `docs`, `chore`, `perf`, `test`).
4. **Jaga integritas pekerjaan.** Jangan me-reset perubahan yang belum di-commit atau melonggarkan Invarian Bagian 1–3; hentikan dan minta keputusan pemilik proyek bila ada konflik.
5. **Wajib sinkronkan dokumentasi.** Setiap kali ada perubahan atau perbaikan pada aplikasi, wajib ikut memperbarui seluruh dokumentasi yang terkait sesuai tabel **Bagian 6B** dalam tugas yang sama (jangan dinyatakan selesai sebelum kode dan dokumentasi selaras).

### B. Dokumen yang Wajib Disinkronkan

| Bila Anda mengubah... | Perbarui... |
|---|---|
| Fitur, perbaikan, atau perubahan keamanan | `CHANGELOG.md` dan `docs/CHANGELOG.md` (entri teratas, tanggal WIB, semver) |
| Komponen UI, animasi, tata letak perangkat | `docs/UI_ANIMASI.md` |
| Token warna, radius konsentris, tema, cetak A4 | `docs/TEMA_DAN_DESAIN.md` |
| Teks antarmuka, nama menu, pola validasi | `docs/UX_WRITING.md` |
| Skema MariaDB | `docs/DATA.md` dan file migrasi baru di `backend/src/db/migrations/` |
| Endpoint API (`backend/src/routes/`) | `docs/DEPLOY.md` (dan `docs/INTEGRASI_TIKET.md` bila terkait tiket) |
| Peran, sesi, RBAC, atau `FeatureKey` | `docs/PERAN_DAN_AKSES.md` |
| Skrip NPM atau CLI | `docs/SKRIP_CLI.md` |
| Rilis versi baru | `README.md`, `docs/STATUS.md`, `docs/PROGRESS.md`, file `package.json`, `version.ts`, `/api/health`, & `backupService.ts` |

### C. Format Ringkas Catatan Perubahan Agen
Setiap penyelesaian tugas wajib ditutup dengan ringkasan padat (untuk PR atau log tugas):

```md
### Catatan Perubahan Agen
- **Tugas**: (ringkasan satu kalimat)
- **File diubah**: (daftar path)
- **Dokumen diperbarui**: (daftar, atau "tidak ada" + alasan)
- **Migrasi/skema**: (nama migrasi, atau "tidak ada")
- **Verifikasi**: build [lolos/gagal], lint [lolos/gagal], contrast [lolos/dilewati], audit [lolos/dilewati], backend tests [jumlah lolos/tidak terkait], cek UI [dilakukan/tidak terkait]
- **Risiko & cara batal**: (asumsi/risiko tersisa + langkah revert)
- **Saran pesan commit**: (format `tipe(cakupan): ringkasan`)
```

