# Sistem Tema, Desain & Responsivitas - FieldOps IT (v1.3.5)

Dokumen ini memuat spesifikasi sistem desain, token warna CSS di `frontend/src/index.css`, disiplin *Dark Mode & Zero-Pill*, tipografi, responsivitas layout 5 menu + mobile `Input` tengah, serta isolasi cetak A4 pada **FieldOps IT (`v1.3.5`)**.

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

### B. Komponen Bersama
- `components/common/CardKit.tsx`: `PageHeroCard` (hero banner terpadu 4 layar utama), `HeroSegmentedTrack` & `HeroSegmentedButton`, `BentoKpiTile` (kartu ringkasan bento konsentris), `CardHeader` (label kecil di atas judul), `IconCircle`, `StatusPill`, `SegmentBar` (bar bersegmen konsentris).
- `components/common/CountUp.tsx`: angka berhitung (Motion).
- `components/common/Skeleton.tsx`: `Skeleton` (shimmer), `PageSkeleton` (kerangka halaman penuh konsentris), `AppShellSkeleton` (verifikasi sesi pasca-muat ulang), `ModalSkeleton`.
- `components/common/PageEnter.tsx`: fade + naik tipis saat halaman baru muncul.
- `components/MobileBottomNav.tsx`: bar navigasi bawah mobile *floating* dengan notch.
- `hooks/useStaggerIn.ts` dan `utils/pageTransition.ts`.

### C. Animasi (pustaka `motion`, tanpa GSAP)
- **Muncul bertahap**: kartu Dashboard, ringkasan Katalog, Checklist Tas, dan Laporan & Aktifitas (`animate` + `stagger` dari `motion`). Elemen ditandai atribut `data-anim-card`, `data-anim-item`, `data-anim-seg`; kelas `anim-busy` mematikan transisi CSS sementara animasi berjalan.
- **Angka KPI** berhitung naik dari nilai sebelumnya.
- **Transisi tema** dan **pindah halaman**: lingkaran melebar dari tombol yang diklik memakai *View Transitions API* (fallback langsung ganti bila tidak didukung).
- **Bar navigasi mobile**: satu spring (`useSpring`) menggerakkan lekukan bar dan lingkaran ikon aktif; nama menu hanya tampil pada tab aktif. Slot tengah adalah tombol aksi **Input & Scan**.
- **Skeleton shimmer** dan **layar pembuka berteks shimmer** (`sp-text-shimmer` pada judul & subjudul di `index.html`, logo statis bersih sebelum React dimuat) tetap CSS murni.
- **Kurangi gerakan**: seluruh animasi dan kilau teks dimatikan untuk pengguna dengan `prefers-reduced-motion: reduce`; hanya spinner kecil aksi proses yang tetap berputar.

### D. Daftar Komponen & Animasi
Daftar lengkap komponen UI dan animasinya (dibagi Desktop/Mobile dan per layar) ada di [`UI_ANIMASI.md`](./UI_ANIMASI.md).

### E. Penulisan UI
Lihat [`UX_WRITING.md`](./UX_WRITING.md) untuk nada suara, istilah baku, dan pola pesan. Pesan galat jaringan/status server terpusat di `src/services/httpClient.ts` dan `src/utils/errorUtils.ts`.

---

## 🎨 1. Palette Warna & Token Desain (`frontend/src/index.css`)

Aplikasi menggunakan **Tailwind CSS v4** (`@import "tailwindcss";` dengan `@custom-variant dark (&:where(.dark, .dark *));`) dan variabel CSS terstruktur:

### A. Tema Terang (Light Mode)
- **Background Halaman**: `--color-bg-page: #f8fafc` (`bg-slate-50`) dengan aksen radial halus.
- **Card / Surface**: `--color-surface-card: #ffffff` (`bg-white`) & efek frosted glass `.glass` (`rgba(255, 255, 255, 0.65)`, `backdrop-filter: blur(14px)`).
- **Teks Utama & Sekunder**: `--color-text-main: #0f172a` (`text-slate-900`), `--color-text-sub: #475569` (`text-slate-600`), `--color-text-muted: #64748b` (`text-slate-500`).
- **Border**: `--color-border-default: #e2e8f0` (`border-slate-200`).
- **Primary Brand**: `--color-brand-primary: #0f172a` (`slate-900`) & aksen operasional **Emerald** (`--color-accent-emerald: #10b981`) di samping aksen biru (`blue-600`) pada kontrol aksi tertentu.

### B. Tema Gelap (Dark Mode)
- **Background Halaman**: `--color-bg-page: #0f172a` (`bg-slate-900`) dan latar belakang tubuh `#020617` (`bg-slate-950`).
- **Card / Surface**: `--color-surface-card: #1e293b` (`dark:bg-slate-800` / `dark:bg-slate-900`) agar tetap kontras jelas dengan latar belakang utama, plus `.glass` gelap (`rgba(15, 23, 42, 0.65)`).
- **Teks Utama & Sekunder (WCAG AA)**: `--color-text-main: #f8fafc` (`dark:text-slate-50` / `dark:text-slate-100`), `--color-text-sub: #cbd5e1` (`dark:text-slate-300`), `--color-text-muted: #94a3b8` (`dark:text-slate-400`).
- **Border**: `--color-border-subtle: #1e293b` (`dark:border-slate-800`) dan `--color-border-default: #334155` (`dark:border-slate-700`).
- **Primary Brand & Aksen**: `--color-brand-primary: #10b981` (`emerald-500`) & `--color-accent-emerald: #34d399` (`emerald-400`).

### C. Token Status Semantik
- **Success / Aman**: `emerald-50` / `emerald-700` (terang) & `emerald-300` (gelap).
- **Warning / Menipis**: `amber-50` / `amber-700` (terang) & `amber-300` (gelap).
- **Danger / Habis / Rusak**: `rose-50` / `rose-700` (terang) & `rose-300` (gelap).

### D. Tipografi
- **UI & Display**: `Inter`, `Plus Jakarta Sans`, `Outfit`, `system-ui, sans-serif`.
- **Metrik, Kode SKU/SN, & Timestamp WIB**: `Space Mono`, `JetBrains Mono`, `monospace` dengan `font-variant-numeric: tabular-nums`.

---

## 🚫 2. Disiplin Zero-Pill & Perbaikan Border Gelap

1. **Pembersihan Garis Pemisah Menu (Zero-Pill Border)**:
   - Dilarang menambahkan border putih mencolok pada elemen navigasi atau submenu di tema gelap; gunakan border halus `dark:border-slate-800/60` atau `dark:border-slate-700`.
2. **Kontrol Profil & Kotak Logo Top Navigation**:
   - Avatar profil pengguna di header menggunakan `dark:bg-slate-800/80` dengan teks `dark:text-slate-200` (menghilangkan pill putih terang).
   - Kotak Logo kiri atas (`rounded-xl`, `bg-white` / `dark:bg-slate-100`) menjaga logo kubus tetap tajam di mode terang maupun gelap, dengan teks `"FieldOps IT"` responsif (`hidden sm:inline-block` pada layar sempit).
3. **Modal & Dialog In-App (Tanpa `alert`/`confirm`/`prompt` Native) & Animasi `motion`**:
   - Seluruh notifikasi aksi dan konfirmasi destruktif menggunakan `ToastContext` dan komponen modal in-app (`ConfirmDeleteModal.tsx`, `MobileInputScanSheet.tsx`, & modal koreksi roll kabel) agar kompatibel dengan runtime iframe dan tetap mengikuti tema aktif.
   - Transisi komponen dan drawer tetap menggunakan pustaka **`motion`** (`^12.23.24`) tanpa GSAP agar animasi konsisten di desktop maupun mobile.
4. **Header & Footer Bersih dari Penanda Database/Kantor (`v1.3.5`)**:
   - Header dan footer (desktop maupun mobile) bebas dari pill/badge status database (`MariaDB`) maupun label kantor (`Kantor Pusat ISP`/`Satu Kantor Tunggal`); seluruh detail database dipusatkan pada kartu **Setting → Database MariaDB & Backup**.
5. **Kartu & Tab `Log Aktivitas User` (`UserActivityLogsTab.tsx`, `v1.2.8.5`)**:
   - Menyajikan log login/logout, keamanan sesi, dan manajemen akun langsung di dalam kartu **Kelola User** (`UserRoleSwitcher.tsx`) tanpa kartu bersarang berlebih (*single-elevation*), memakai timestamp WIB `tabular-nums`, lencana status semantik, skeleton loading, serta status kosong/galat yang jelas di mode terang maupun gelap.

---

## 📱 3. Responsivitas & Isolasi Cetak A4

- **Breakpoints, Global Search, & Navbar Mobile (`v1.3.5`)**:
  - `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
  - Desktop menampilkan **5 menu utama** (`Dashboard`, `Katalog`, `Checklist Tas`, `Laporan & Aktifitas`, `Setting` — 4 menu untuk Teknisi) plus **satu Search Bar Global** di header (menggantikan kotak pencarian lokal pada Katalog, Tab Laporan, dan Tab Log Aktifitas).
  - Mobile (`< 768px`) memindahkan menu **`Setting`** ke **Dropdown Utama** di logo kiri atas header (sedangkan *User Profile Dropdown* di kanan atas difokuskan khusus untuk akun & sesi) dan menampilkan **bottom navigation bar 5 slot seimbang** dengan tombol cepat **`Input`** tepat di tengah (`Dashboard` · `Katalog` · **`Input`** · `Cek Tas` · `Laporan`), dilengkapi pembungkus tabel `overflow-x-auto`.
- **Isolasi Cetak A4 (`@media print` & `.print-sheet`)**:
  - Aturan `@page { size: A4 portrait; margin: 0; }` otomatis memaksa warna cetak terang (putih/hitam) dan menyembunyikan navbar, footer, serta kontrol interaktif (`.no-print { display: none !important; }`).
  - Lembar cetak label QR Batch (`BatchLabelPrintModal.tsx`) menggunakan `.print-sheet` berdimensi presisi **`210mm × 296mm`** (`overflow: hidden`) dengan kartu label `190 × 89 mm` agar cetak 1–3 label selalu tepat dalam 1 halaman A4.
