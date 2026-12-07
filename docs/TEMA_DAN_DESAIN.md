# Sistem Tema, Desain & Responsivitas - FieldOps IT (v1.4.1)

Dokumen ini memuat spesifikasi sistem desain, token warna CSS di `frontend/src/index.css`, tema gelap **Slate Charcoal**, aturan *Concentric Nested Rounded Corners*, validasi formulir global, tipografi, responsivitas layout 5 menu + mobile `Input` tengah, serta isolasi cetak A4 pada **FieldOps IT (`v1.4.1`)**.

---

## ✨ 0. Pembaruan Desain (Restyle: Kartu Bento, Pill, & Motion)

Bagian ini menggantikan butir lama yang bertentangan (mis. `.glass` sebagai *frosted glass*, logo `rounded-xl`, dan GSAP). Palet warna (slate/emerald/amber) dan tata letak halaman **tidak berubah**.

### A. Sistem Kartu, Bentuk, & Aturan *Nested Rounded Corners*
- **Kartu utama** memakai kelas `.glass` yang kini berupa **kartu putih solid** (`--color-surface-card`) bersudut **`--radius-card: 2rem` (`32px`)** dengan bayangan lembut `--shadow-card`; tanpa blur. Header hanya membulat di sudut bawah (`header.glass`).
- **Aturan *Concentric Nested Rounded Corners* (`r_inner = max(0px, r_outer - padding)`)**:
  - Token CSS di `index.css` menghitung sudut dalam otomatis melalui `--r-outer`, `--r-pad`, dan `--radius-inner: max(0px, calc(var(--r-outer, 2rem) - var(--r-pad, 1.25rem)))`.
  - Kelas `.glass` dan `.ui-concentric` otomatis menyelaraskan `--r-pad` mengikuti utilitas padding Tailwind (`p-2`, `p-2.5`, `p-3`, `p-3.5`, `p-4`, `p-5`, `p-6`, `sm:p-5`, `lg:p-6`, dll.).
  - **Tile & kerangka di dalam kartu**: `.ui-inset` (`--color-surface-inset`) dan `.ui-skeleton-nested` mewarisi `--radius-inner` dari kartu pembungkusnya. Area kosong pada bar progres memakai `.ui-stripe` (arsiran diagonal).
  - **Modal, Sheet & Dropdown (`rounded-3xl` / `32px`)**: seluruh cangkang modal, bottom sheet, dropdown utama, dropdown pencarian cepat, dan dropdown profil memakai `rounded-3xl` (`2rem`) dengan container/kartu dalam, sub-panel, kotak peringatan, dan skeleton yang diturunkan proporsional sesuai padding pembungkusnya (mis. `p-2` → `1.5rem`, `p-4` → `1rem`, `p-5` → `0.75rem`, `p-6` → `0.5rem`, sub-elemen lapis ke-2 → `0.25rem`).
- **Skala radius global** (`@theme` di `index.css`): `md 0.625rem`, `lg 0.875rem`, `xl 1.125rem`, `2xl 1.5rem`, `3xl 2rem`.
- **Pill**: tab navigasi, tombol aksi, badge status, kolom input/select satu baris, serta segmen filter memakai `rounded-full` (dengan `px-4` pada input/select). Textarea di dalam modal/form mengikuti sudut konsentris wadahnya (`rounded-[0.75rem]` / `rounded-[0.5rem]` / `rounded-[0.25rem]`).
- **Label di atas kolom pill** digeser `padding-left: 1rem` lewat aturan CSS `label:has(+ ... .rounded-full)` agar sejajar dengan teks di dalam kolom.
- **Checkbox & radio** memakai `accent-color` emerald.

### B. Komponen Bersama & Validasi Formulir
- `components/common/Button.tsx`: `Button` (varian `primary`, `emerald`, `emerald-soft`, `secondary`, `outline`, `ghost`, `link`, `danger`, `danger-soft`, `amber`, `amber-soft`, `info`, `info-soft`, `contrast`; ukuran `xs`–`lg`; `loading` + `leftIcon`/`rightIcon`/`fullWidth`; hover khusus perangkat mouse) dan `IconButton` (`aria-label` wajib, varian `ghost`/`secondary`/`outline`/`danger`/`danger-soft`/`emerald-soft`/`amber-soft`/`info-soft`).
- `components/common/CardKit.tsx`: `PageHeroCard` (hero banner terpadu 4 layar utama), `HeroTabsTrack` & `HeroTab`, `HeroSegmentedTrack` & `HeroSegmentedButton`, `BentoKpiTile` (kartu ringkasan bento konsentris), `CardHeader` (label kecil di atas judul), `IconCircle`, `StatusPill`, `SegmentBar` (bar bersegmen konsentris).
- `components/common/SlidingTabs.tsx` & `components/common/TabSlideView.tsx`: highlight tab bergeser (`pill` / `underline` spring `380/34`) dan animasi geser isi antar-tab.
- `components/common/CountUp.tsx`: angka berhitung (Motion).
- `components/common/Skeleton.tsx`: `Skeleton` (shimmer), `PageSkeleton` (kerangka halaman penuh konsentris), `AppShellSkeleton` (verifikasi sesi pasca-muat ulang), `ModalSkeleton`.
- `components/common/PageEnter.tsx`: fade + naik tipis saat halaman baru muncul.
- `components/MobileBottomNav.tsx`: bar navigasi bawah mobile *floating* dengan notch.
- `utils/formValidation.ts`: validasi formulir global tanpa tooltip native browser (`[data-field-valid="true"]` hijau zamrud, `[data-field-invalid="true"]` merah + animasi getar `ui-field-shake` 420 ms dan auto-focus ke kolom pertama yang bermasalah).
- `hooks/useStaggerIn.ts` dan `utils/pageTransition.ts`.

### C. Animasi (pustaka `motion`, tanpa GSAP)
- **Muncul bertahap**: kartu Home, ringkasan Catalog, Bag Check, Reports & Activity, dan 8 kartu modul `SettingsHub` (`animate` + `stagger` dari `motion`). Elemen ditandai atribut `data-anim-card`, `data-anim-item`, `data-anim-seg`; kelas `anim-busy` mematikan transisi CSS sementara animasi berjalan.
- **Angka KPI** berhitung naik dari nilai sebelumnya.
- **Transisi tema** dan **pindah halaman**: lingkaran melebar dari tombol yang diklik memakai *View Transitions API* (fallback langsung ganti bila tidak didukung).
- **Bar navigasi mobile**: satu spring (`useSpring`) menggerakkan lekukan bar dan lingkaran ikon aktif; nama menu hanya tampil pada tab aktif. Slot tengah adalah tombol aksi **Input & Scan**.
- **Skeleton shimmer** dan **layar pembuka pra-login berteks shimmer** (`sp-text-shimmer` **1,3 detik** pada judul & subjudul di `index.html`, dilewati otomatis via `data-skip-splash="1"` bila pengguna sudah punya petunjuk sesi agar reload pasca-login langsung menampilkan `AppShellSkeleton` / `PageSkeleton`) tetap CSS murni.
- **Kurangi gerakan**: seluruh animasi dan kilau teks dimatikan untuk pengguna dengan `prefers-reduced-motion: reduce`; hanya spinner kecil aksi proses yang tetap berputar.

### D. Daftar Komponen & Animasi
Daftar lengkap komponen UI dan animasinya (dibagi Desktop/Mobile dan per layar) ada di [`UI_ANIMASI.md`](./UI_ANIMASI.md).

### E. Penulisan UI
Lihat [`UX_WRITING.md`](./UX_WRITING.md) untuk nada suara, istilah baku, dan pola pesan. Pesan galat jaringan/status server terpusat di `src/services/httpClient.ts` dan `src/utils/errorUtils.ts`.

---

## 🎨 1. Palette Warna, *Slate Charcoal Dark Theme*, & Token Desain (`frontend/src/index.css`)

Aplikasi menggunakan **Tailwind CSS v4** (`@import "tailwindcss";` dengan `@custom-variant dark (&:where(.dark, .dark *));`) dan hierarki elevasi permukaan 5 lapis + bayangan bertingkat (`--shadow-layer-1` s/d `--shadow-layer-4`):

### A. Tema Terang (Light Mode)
- **Background Halaman**: `--color-bg-page: #f4f6f9` dan latar belakang tubuh `#e6ebf1` dengan gradasi radial halus.
- **Card / Surface**: `--color-surface-card: #ffffff` (`.glass` solid tanpa blur, bayangan `.ui-shadow-1`), area dalam `--color-surface-inset: #f6f8fb` (`.ui-inset`), hover `#f1f5f9`, active `#e2e8f0`.
- **Teks Utama & Sekunder (WCAG AA)**: `--color-text-main: #0f172a`, `--color-text-sub: #425064`, `--color-text-muted: #586577`.
- **Border**: `--color-border-subtle: #edf1f6`, `--color-border-default: #dde4ee`, `--color-border-strong: #c5d0de`.
- **Primary Brand & Aksen *Sage-Emerald***: `--color-brand-primary: #0f172a` & aksen utama **`--color-emerald-500: #4c9475`** / **`--color-emerald-600: #33795c`** (saturasi moderat agar nyaman di mata).

### B. Tema Gelap (*Slate Charcoal Layered Elevation* — Tanpa Hitam Pekat)
- **Hierarki Lapisan Permukaan (semakin tinggi = semakin terang)**:
  - **Layer 0 (Kanvas)**: `--color-bg-page: #181d26` (`--color-slate-950: #181d26`)
  - **Layer 1 (Navbar, Footer, Hero, Kartu Utama)**: `--color-surface-card: #212834` (`--color-slate-900: #212834`)
  - **Layer 1.5 (Inset / Tile dalam Kartu)**: `--color-surface-inset: #252e3c`
  - **Layer 2 (Kartu Interaktif, Track Aktif, Bottom Bar)**: `--color-surface-elevated: #28303f` (`--color-slate-800: #28303f`)
  - **Layer 3 (Dropdown & Quick Search)**: `--color-surface-dropdown: #2d3748` (`.ui-surface-dropdown`, `--shadow-layer-3`)
  - **Layer 4 (Modal & Bottom Sheet)**: `--color-surface-modal: #323d50` (`.ui-surface-modal`, `--shadow-layer-4`)
  - **Layer 4+ (Sub-panel Modal & Toast/Tooltip)**: `--color-surface-modal-elevated: #3a465c` (`.ui-surface-modal-sub`), `--color-surface-toast: #384459`
- **Teks Utama & Sekunder (WCAG AA >= 4.5:1 di semua layer)**: `--color-text-main: #e4e9f0`, `--color-text-sub: #c7d1de`, `--color-text-muted: #a7b4c6`. Aturan global melunakkan `.dark\:text-white` menjadi `#e6ebf2` dan mengangkat `.dark\:text-slate-500` ke `#a7b4c6`.
- **Border & Bayangan Bertingkat**: `--color-border-subtle: rgba(148, 163, 184, 0.14)`, `--color-border-default: rgba(148, 163, 184, 0.22)`, `--color-border-strong: rgba(148, 163, 184, 0.34)`, dipadukan bayangan `.ui-shadow-1..4` dengan *top rim highlight* (`inset 0 1px 0 0 rgba(226, 232, 240, 0.06..0.12)`).
- **Primary Brand & Aksen**: `--color-brand-primary: #4c9475`, `--color-accent-emerald: #83c1a4`.

### C. Token Status Semantik, Tombol, & Validasi Formulir
- **Success / Aman**: `--color-success-bg: #f1f7f4` / `--color-success-fg: #286049` / `--color-success-hover` / `--color-success-border` (terang) & `rgba(51, 121, 92, 0.26)` / `#93c3ab` (gelap).
- **Warning / Menipis**: `--color-warning-bg: #fffbeb` / `--color-warning-fg: #a14d08` / `--color-warning-hover` / `--color-warning-border` (terang) & `rgba(161, 98, 7, 0.24)` / `#ebd08b` (gelap).
- **Info**: `--color-info-bg: #ecfeff` / `--color-info-fg: #0e7490` / `--color-info-hover` / `--color-info-border` (terang) & `rgba(14, 116, 144, 0.24)` / `#67e8f9` (gelap).
- **Danger / Habis / Rusak**: `--color-danger-bg: #fef2f2` / `--color-danger-fg: #b91c1c` / `--color-danger-hover` / `--color-danger-border` (terang) & `rgba(159, 18, 57, 0.24)` / `#f3aeb7` (gelap).
- **Permukaan Tombol Bersama (`Button.tsx`)**: `--color-btn-secondary-bg/hover/fg`, `--color-btn-outline-bg/hover`, dan `--color-btn-ghost-hover` pada mode terang dan gelap tanpa border putih atau hex gelap hardcoded.
- **Validasi Input Global (`formValidation.ts`)**: Kontrol yang terisi valid ditandai `[data-field-valid="true"]` (ring emerald), sedangkan input invalid/kosong saat submit ditandai `[data-field-invalid="true"]` (ring rose) dan bergetar `420ms` (`[data-field-shake="true"]` / `@keyframes ui-field-shake`) tanpa pop-up tooltip bawaan browser.

### D. Tipografi
- **UI & Display**: `Inter`, `Plus Jakarta Sans`, `Outfit`, `system-ui, sans-serif`.
- **Metrik, Kode SKU/SN, & Timestamp WIB**: `Space Mono`, `JetBrains Mono`, `monospace` dengan `font-variant-numeric: tabular-nums`.

---

## 🚫 2. Disiplin Zero-Pill & Perbaikan Border Gelap

1. **Pembersihan Garis Pemisah Menu (Zero-Pill Border)**:
   - Dilarang menambahkan border putih mencolok pada elemen navigasi atau submenu di tema gelap; gunakan border halus `--color-border-subtle` / `--color-border-default` (`rgba(148, 163, 184, 0.14–0.22)`).
2. **Kontrol Profil & Kotak Logo Top Navigation**:
   - Avatar profil pengguna di header menggunakan `dark:bg-slate-800/80` dengan teks `dark:text-slate-200` (menghilangkan pill putih terang).
   - Kotak Logo kiri atas (`rounded-full` / konsentris, `bg-white` / `dark:bg-slate-100`) menjaga logo kubus tetap tajam di mode terang maupun gelap, dengan teks `"FieldOps IT"` responsif (`hidden sm:inline-block` pada layar sempit).
3. **Modal & Dialog In-App (Tanpa `alert`/`confirm`/`prompt` Native) & Animasi `motion`**:
   - Seluruh notifikasi aksi dan konfirmasi destruktif menggunakan `ToastContext` dan komponen modal in-app (`ConfirmDeleteModal.tsx`, `MobileInputScanSheet.tsx`, & modal koreksi roll kabel) agar kompatibel dengan runtime iframe dan tetap mengikuti tema aktif.
   - Transisi komponen dan drawer tetap menggunakan pustaka **`motion`** (`^12.23.24`) tanpa GSAP agar animasi konsisten di desktop maupun mobile.
4. **Header & Footer Bersih dari Penanda Database/Kantor (`v1.4.1`)**:
   - Header dan footer (desktop maupun mobile) bebas dari pill/badge status database (`MariaDB`) maupun label kantor (`Kantor Pusat ISP`/`Satu Kantor Tunggal`); seluruh detail database dipusatkan pada kartu **Settings → Database & Backup**.
5. **Kartu & Tab `Activity Logs` (`UserActivityLogsTab.tsx`)**:
   - Menyajikan log login/logout, keamanan sesi, dan manajemen akun langsung di dalam kartu **User Accounts** (`UserRoleSwitcher.tsx`) tanpa kartu bersarang berlebih (*single-elevation*), memakai timestamp WIB `tabular-nums`, lencana status semantik, skeleton loading, serta status kosong/galat yang jelas di mode terang maupun gelap.

---

## 📱 3. Responsivitas & Isolasi Cetak A4

- **Breakpoints, Global Search, & Navbar Mobile (`v1.4.1`)**:
  - `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
  - Desktop menampilkan **5 menu utama** (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` — 4 menu untuk Teknisi) plus **satu Search Bar Global** di header (menggantikan kotak pencarian lokal pada Catalog, tab Reports, dan tab Activity Logs).
  - Mobile (`< 768px`) memindahkan menu **`Settings`** ke **Dropdown Utama** di logo kiri atas header (sedangkan *User Profile Dropdown* di kanan atas difokuskan khusus untuk akun & sesi) dan menampilkan **bottom navigation bar 5 slot seimbang** dengan tombol cepat **`Input`** tepat di tengah (`Home` · `Catalog` · **`Input`** · `Bag Check` · `Reports`), dilengkapi pembungkus tabel `overflow-x-auto`.
- **Isolasi Cetak A4 (`@media print` & `.print-sheet`)**:
  - Aturan `@page { size: A4 portrait; margin: 0; }` otomatis memaksa warna cetak terang (putih/hitam) dan menyembunyikan navbar, footer, serta kontrol interaktif (`.no-print { display: none !important; }`).
  - Lembar cetak label QR Batch (`BatchLabelPrintModal.tsx`) menggunakan `.print-sheet` berdimensi presisi **`210mm × 296mm`** (`overflow: hidden`) dengan kartu label `190 × 89 mm` agar cetak 1–3 label selalu tepat dalam 1 halaman A4.
