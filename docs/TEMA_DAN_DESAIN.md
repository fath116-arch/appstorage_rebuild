# Sistem Tema, Desain & Responsivitas - FieldOps IT (v1.5.0)

Dokumen ini memuat spesifikasi sistem desain, sumber tunggal warna OKLCH di `frontend/src/theme/palette.ts` dan pemetaan `@theme inline` di `frontend/src/index.css`, tema gelap **Slate Charcoal**, aturan *Concentric Nested Rounded Corners*, validasi formulir global, tipografi, responsivitas layout 5 menu + mobile `Input` tengah, serta isolasi cetak A4 pada **FieldOps IT (`v1.5.0`)**. Penanda versi seperti `v1.3.5` atau `v1.4.1` di dalam dokumen menunjukkan kapan sebuah aturan pertama kali berlaku, bukan versi dokumen.

> **Peta dokumen.** Nama menu mengikuti `UX_WRITING.md`: Home, Catalog, Bag Check, Reports & Activity, Settings. Bagian 0 sampai 3 adalah identitas desain FieldOps yang berlaku (kartu bento `2rem`, pill, *Slate Charcoal*, *sage-emerald*, `motion`). Bagian 4 sampai 18 melengkapi aturan yang sebelumnya kurang rinci: prinsip, tata letak, aturan warna & kontras WCAG 2.2 AA, tipografi, elevasi, ikon, gerak, overlay, pola halaman, visualisasi data, aksesibilitas, performa, dan checklist PR. Bagian 4 sampai 18 **tidak mengubah** palet, bentuk, atau tata letak di bagian 0 sampai 3. Bila ada yang bertabrakan, bagian 0 sampai 3 yang menang.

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
- **Checkbox, Radio, & Switch** memakai komponen bersama (`Checkbox.tsx`, `Radio.tsx`, `Switch.tsx`) berbasis `<input>` asli dengan aksen emerald/blue/rose, target sentuh minimal 44 px di mobile, dan token permukaan *Slate Charcoal*.

### B. Komponen Bersama & Validasi Formulir
- `components/common/Button.tsx`: `Button` (varian `primary`, `accent`, `accent-soft`, `secondary`, `outline`, `ghost`, `link`, `danger`, `danger-soft`, `warning`, `warning-soft`, `info`, `info-soft`, `contrast`; ukuran `xs`–`lg`; `loading` + `leftIcon`/`rightIcon`/`fullWidth`; hover khusus perangkat mouse) dan `IconButton` (`aria-label` wajib, varian `ghost`/`secondary`/`outline`/`danger`/`danger-soft`/`accent-soft`/`warning-soft`/`info-soft`).
- `components/common/FormControls.tsx`, `FormField.tsx`, `Checkbox.tsx`, `Radio.tsx`, `Switch.tsx`: `Input`, `Select`, `Textarea`, `FormField` (pembungkus label + pesan galat inline), `Checkbox` (termasuk `indeterminate` & target sentuh mobile ≥ 44 px), `Radio`, dan `Switch` (`role="switch"`).
- `components/common/Modal.tsx`, `ConfirmDeleteModal.tsx`, `AlertBanner.tsx`, `EmptyState.tsx`, `Spinner.tsx`, `Table.tsx`, `Pagination.tsx`: cangkang dialog konsentris (`base` `z-50` / `nested` `z-[60]`), banner peringatan, status kosong, spinner standar, serta tabel & paginasi.
- `components/common/Card.tsx` & `CardKit.tsx`: `Card`, `CardInset`, `PageHeroCard` (hero banner terpadu 4 layar utama), `HeroTabsTrack` & `HeroTab`, `HeroSegmentedTrack` & `HeroSegmentedButton`, `BentoKpiTile` (kartu ringkasan bento konsentris), `CardHeader` (label kecil di atas judul), `IconCircle`, `StatusPill`, `SegmentBar` (bar bersegmen konsentris).
- `components/common/Tabs.tsx`, `SlidingTabs.tsx`, & `TabSlideView.tsx`: `Tabs` / `Segmented` deklaratif, highlight tab bergeser (`pill` / `underline` spring `380/34`, navigasi panah keyboard), dan animasi geser isi antar-tab halaman.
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

## 🎨 1. Palette Warna, *Slate Charcoal Dark Theme*, & Token Desain (`frontend/src/theme/palette.ts`)

Seluruh warna didefinisikan dalam format **OKLCH** di satu sumber tunggal: **`frontend/src/theme/palette.ts`** (mode terang & gelap), lalu disuntikkan ke CSS variables dan dipetakan melalui `@theme inline` di `frontend/src/index.css` (`@import "tailwindcss";` dengan `@custom-variant dark (&:where(.dark, .dark *));`). **Seluruh nilai `#hex` di bawah adalah nilai turunan/perkiraan dari OKLCH di `palette.ts` untuk referensi baca cepat** — jangan pernah menyalinnya ke komponen.

### A. Tema Terang (Light Mode — turunan dari `roles.light` & `ramps.light`)
- **Background Halaman**: `--bg-page` (`#f4f6f9`) dan latar belakang tubuh `--bg-canvas` (`#e6ebf1`) dengan gradasi radial halus (`grad-ambient`, `grad-glow`).
- **Card / Surface**: `--surface-card` (`#ffffff`, `.glass` solid tanpa blur, bayangan `.ui-shadow-1`), area dalam `--surface-inset` (`#f6f8fb`, `.ui-inset`), kontrol `--control` (`#ffffff`), track `--track` (`#f1f5f9`), hover `--hover` (`#f1f5f9`), active `--active` (`#e2e8f0`).
- **Teks Utama & Sekunder (WCAG AA)**: `--text-main` (`#0f172a`), `--fg-label` (`neutral-700`), `--text-sub` (`#425064`), `--text-muted` (`#586577`).
- **Border**: `--border-subtle` (`#edf1f6`), `--border-default` (`#dde4ee`), `--border-strong` (`#c5d0de`).
- **Primary Brand & Aksen *Sage-Emerald***: CTA `--cta` (`neutral-900` / `#0f172a`) & aksen utama **`--accent`** (`#4c9475`) / **`--accent-strong`** (`#33795c`, khusus penanda/border) / **`--accent-text`** (`#286049`, khusus teks WCAG AA).

### B. Tema Gelap (*Slate Charcoal Layered Elevation* — turunan dari `roles.dark` & `ramps.dark`, tanpa hitam pekat)
- **Hierarki Lapisan Permukaan (semakin tinggi = semakin terang)**:
  - **Layer 0 (Kanvas)**: `--bg-page` / `--bg-canvas` (`#181d26`, `dark.neutral[950]`)
  - **Layer 1 (Navbar, Footer, Hero, Kartu Utama)**: `--surface-card` (`#212834`, `dark.neutral[900]`)
  - **Layer 1.5 (Inset / Tile dalam Kartu)**: `--surface-inset` (`#252e3c`)
  - **Layer 2 (Kartu Interaktif, Control, Track Aktif, Bottom Bar)**: `--elevated` / `--control` / `--track` (`#28303f`, `dark.neutral[800]`)
  - **Layer 3 (Dropdown & Quick Search)**: `--dropdown` (`#2d3748`, `.ui-surface-dropdown`, `--shadow-layer-3`)
  - **Layer 4 (Modal & Bottom Sheet)**: `--modal` (`#323d50`, `.ui-surface-modal`, `--shadow-layer-4`)
  - **Layer 4+ (Sub-panel Modal, Pill Aktif, & Toast/Tooltip)**: `--modal-elevated` / `--pill-active` (`#3a465c`), `--toast` (`#384459`)
- **Teks Utama & Sekunder (WCAG AA >= 4.5:1 di semua layer)**: `--text-main` (`#e4e9f0`), `--text-sub` / `--fg-label` (`#c7d1de`), `--text-muted` (`#a7b4c6`).
- **Border & Bayangan Bertingkat**: `--border-subtle` (alpha 14%), `--border-default` (alpha 22%), `--border-strong` (alpha 34%) berbasis `DARK_BORDER_BASE`, dipadukan bayangan `.ui-shadow-1..4` dengan *top rim highlight*.
- **Primary CTA & Aksen**: `--cta` (`#286049` / `light.accent[700]`, teks putih), `--accent` / `--accent-text` (`#83c1a4`), `--accent-strong` (`#4c9475`, hanya penanda/border — dilarang untuk teks gelap).

### C. Token Status Semantik, Tombol, & Validasi Formulir (turunan dari `palette.ts`)
- **Success / Aman**: `--success-bg` / `--success-fg` / `--success-hover` / `--success-border` (terang `#f1f7f4` / `#286049`; gelap `rgba(51,121,92,0.26)` / `#93c3ab`).
- **Warning / Menipis**: `--warning-bg` / `--warning-fg` / `--warning-hover` / `--warning-border` (terang `#fffbeb` / `#a14d08`; gelap `rgba(161,98,7,0.24)` / `#ebd08b`).
- **Info**: `--info-bg` / `--info-fg` / `--info-hover` / `--info-border` (terang `#ecfeff` / `#0e7490`; gelap `rgba(14,116,144,0.24)` / `#67e8f9`).
- **Danger / Habis / Rusak**: `--danger-bg` / `--danger-fg` / `--danger-hover` / `--danger-border` (terang `#fef2f2` / `#b91c1c`; gelap `rgba(159,18,57,0.24)` / `#f3aeb7`).
- **Permukaan Tombol Bersama (`Button.tsx`)**: `--btn-secondary-bg/hover/fg`, `--btn-outline-bg/hover`, `--btn-ghost-hover`, dan `--code` / `--code-bg` / `--code-fg` / `--code-border`, serta slot grafik `--chart-slot-1..6`, `--chart-slot-other`, `--chart-inflow`/`--chart-outflow`, dan teks arus WCAG AA `--text-inflow`/`--text-outflow`.
- **Validasi Input Global (`formValidation.ts`)**: Kontrol yang terisi valid ditandai `[data-field-valid="true"]` (`--val-valid`), sedangkan input invalid/kosong saat submit ditandai `[data-field-invalid="true"]` (`--val-invalid`) dan bergetar `420ms` (`[data-field-shake="true"]` / `@keyframes ui-field-shake`) tanpa pop-up tooltip bawaan browser; `FormField` menampilkan pesan galat inline di bawah kontrol.

#### Cara mengubah atau menambah warna
1. **Ubah hanya `frontend/src/theme/palette.ts`** (ramp atau role OKLCH di `light` dan `dark`; jangan menulis `#hex`, `rgb()`, `hsl()`, atau `oklch()` di komponen).
2. Jika menambah role baru yang perlu utilitas Tailwind, daftarkan aliasnya di blok `@theme inline` pada `frontend/src/index.css` (`--color-<nama>: var(--<nama>);`) dan tambahkan pratinjaunya di `frontend/src/dev/PalettePreview.tsx`.
3. Jalankan **`npm run lint`** (mencakup `tsc --noEmit` dan `lint:colors`) serta **`npm run check:contrast`** (wajib lulus ambang teks normal **`≥ 4,5:1`**).
4. Periksa tampilan terang dan gelap berdampingan di **`/dev/palette`** (khusus mode development; build produksi memverifikasi halaman tersebut tidak ikut terbundel lewat `verify:dist`).

#### Daftar Kelas Semantik Tailwind (`@theme inline`, sumber: `frontend/src/theme/palette.ts`)
- `bg-page` — latar belakang kanvas halaman utama (terang/gelap).
- `bg-card` — permukaan kartu utama (`.glass`).
- `bg-inset` — permukaan bersarang di dalam kartu.
- `bg-elevated` — permukaan terangkat Layer 2 (track tab, tombol topbar, track switch mati di mode gelap).
- `border-line` — garis pembatas standar (mendukung modifier opasitas seperti `/70`, `/50`, `/40`).
- `border-line-strong` — garis pembatas penekanan kuat.
- `text-fg` — teks utama kontras tinggi.
- `text-fg-label` — teks label formulir, judul status kosong, dan nilai meta menonjol (`neutral-700` terang / `neutral-300` gelap).
- `text-fg-sub` — teks sekunder untuk deskripsi dan tab nonaktif.
- `text-fg-muted` — teks redup untuk petunjuk, metadata, dan timestamp.
- `bg-cta` / `bg-cta-hover` / `text-on-cta` — latar, hover, dan teks tombol aksi primer (terang `slate-900`/`slate-800`, gelap `emerald-700`/`emerald-800`, teks putih).
- `bg-inverse` / `text-on-inverse` — pasangan permukaan & teks terbalik (terang `slate-900`/putih, gelap `slate-100`/`slate-900`) untuk `Button contrast`, lencana kuantitas Dashboard, garis tab `neutral`, dan nada `inverse` di `CardKit`.
- `bg-accent-solid` / `bg-accent-solid-hover` / `text-on-solid` — isian solid emerald untuk `Button accent`, `Checkbox`, `Radio`, dan `Switch` terpilih beserta teks putih.
- `text-accent-text` — teks aksen emerald yang lulus WCAG AA (`emerald-700` terang / `emerald-400` gelap; pengganti `text-accent-strong` untuk teks gelap).
- `bg-accent` / `bg-accent-strong` / `bg-accent-soft` / `text-on-accent` — penanda grafis, ring fokus, garis tab aktif, dan latar aksen lembut (**jangan** pakai `text-accent-strong` untuk teks mode gelap).
- `bg-danger-solid` / `bg-danger-solid-hover` — isian solid bahaya (`rose-600` / hover `rose-700`) untuk `Button danger` dan `Radio` error.
- `bg-warning-solid` / `bg-warning-solid-hover` — isian solid peringatan (`amber-700` / hover `amber-800`) untuk `Button warning`.
- `bg-info-solid` / `bg-info-solid-hover` — isian solid informasi (`cyan-700` / hover `cyan-800`) untuk `Button info` dan `SegmentBar` info.
- `text-success` / `bg-success-soft` — teks/ikon dan latar badge status aman atau berhasil.
- `text-warning` / `bg-warning-soft` — teks/ikon dan latar badge status peringatan atau menipis.
- `text-danger` / `bg-danger-soft` — teks/ikon dan latar badge status bahaya, habis, atau gagal.
- `text-info` / `bg-info-soft` — teks/ikon dan latar badge status informasi netral.
- `bg-modal-elevated` — sub-panel di dalam modal (`--modal-elevated`).
- `bg-hover` — latar hover netral daftar, baris tabel, dan kontrol (`--hover`).
- `bg-code` — latar panel kode/inspektor perintah (`--code`).
- `bg-toast` — latar tooltip grafik dan elemen mengambang (`--toast`).
- `border-line-subtle` — garis pembatas halus antar baris atau bagian (`--border-subtle`).
- `bg-chart-inflow` / `bg-chart-outflow` — warna garis, bidang grafik, dan titik legenda **Barang Masuk / Keluar** (`--chart-inflow` / `--chart-outflow`).
- `text-inflow` / `text-outflow` — role teks padanan WCAG AA (`>= 4,5:1` di semua permukaan termasuk `track`, `modal-elevated`, dan `toast`) untuk angka KPI, tabel, dan teks tooltip **Barang Masuk / Keluar** (`--text-inflow` / `--text-outflow`, Fase 2E-4).
- `border-success-line` / `border-warning-line` / `border-danger-line` / `border-info-line` — garis tepi status semantik lembut (`--{status}-border`).
- `bg-surface-nested` — kartu bersarang di dalam modal sub (`bg-card` terang / `oklch(0.299 0.028 259.112)` gelap, identik `bg-card dark:bg-inset`).
- `bg-modal-header-bg` / `border-modal-header-border` / `text-on-modal-header` — permukaan header modal gelap konsisten (`slate-900`/`slate-800`/putih terang; `inset`/`line-subtle`/putih gelap).
- `bg-header-chip-bg` / `border-header-chip-border` / `text-header-chip-fg` — chip/badge di dalam header modal gelap (`white/10`, `white/20`, `slate-200` terang; `elevated`, `line`, `fg-sub` gelap).
- `border-header-icon-border` / `text-header-icon-fg` — bingkai & ikon kotak di header modal gelap (`white/15`, `slate-200` terang; `line`, `fg-muted` gelap).
- `bg-code-bg` / `text-code-fg` / `border-code-border` — blok kode/terminal (`slate-950`, `emerald-400`, `slate-800` terang; `page`, `emerald-400`, `line-subtle` gelap).
- `bg-logo-tile-bg` / `border-logo-tile-border` — kotak logo kontras (`white`, `border-line/90` terang; `slate-100`, `slate-300/50` gelap).
- Alias pelengkap Fase 2E-1 untuk mengganti utilitas `[var(--color-...)]`: `bg-dropdown`, `bg-input`, `bg-success-hover`, `bg-warning-hover`, `bg-danger-hover`, `bg-info-hover`, `bg-btn-secondary-bg`, `bg-btn-secondary-hover`, `text-btn-secondary-fg`, `bg-btn-outline-bg`, `bg-btn-outline-hover`, `bg-btn-ghost-hover`.
- Alias pelengkap Fase 2E-3b untuk pasangan `dark:` berulang:
  - `bg-control` (`control`: putih terang / `elevated` `#28303f` gelap) — pengganti `bg-card dark:bg-elevated`.
  - `bg-track` (`track`: `slate-100` `#f1f5f9` terang / `elevated` `#28303f` gelap) — pengganti `bg-slate-100 dark:bg-elevated` dan `bg-hover dark:bg-elevated`.
  - `bg-track-strong` (`track-strong`: `slate-200` `#e2e8f0` terang / `elevated` `#28303f` gelap) — pengganti `bg-slate-200 dark:bg-elevated`.
  - `bg-pill-active` (`pill-active`: putih terang / `modal-elevated` `#3a465c` gelap) — pengganti `bg-white` / `bg-card dark:bg-modal-elevated`.
- `ink` / `on-ink` — token lama yang dipertahankan tetapi **tidak dipakai** pada komponen.

#### Kelas Pola Warna Bersama (Fase 2E-1 & 2E-3b, `frontend/src/index.css`)
- `.ui-modal-header` — latar, border bawah, dan warna teks header modal gelap (`--modal-header-bg`, `--modal-header-border`, `--on-modal-header`).
- `.ui-header-chip` — latar, border, dan teks chip di header modal (`--header-chip-bg`, `--header-chip-border`, `--header-chip-fg`).
- `.ui-header-icon` — latar, border, dan teks kotak ikon di header modal (`--header-chip-bg`, `--header-icon-border`, `--header-icon-fg`).
- `.ui-icon-tile` — kotak ikon header netral (`bg-inset`, `border-line`, `text-fg-muted`) di `CatalogManageTab`, `CatalogImportModal`, `StockInputModal`, `BoxContentModal`, `UserManagementTab`, dan `WaConfigTab` (Fase 2E-3b).
- `.ui-chart-tooltip` — permukaan tooltip grafik gelap (`bg-toast` dengan teks & border gelap kontras) pada `CategoryDonutChart` (Fase 2E-3b).
- `.ui-code-block` — latar, teks, dan border blok kode/terminal (`--code-bg`, `--code-fg`, `--code-border`).
- `.ui-logo-tile` — latar dan border kotak logo kontras (`--logo-tile-bg`, `--logo-tile-border`).
- `StatusPill`, `IconCircle`, `BentoKpiTile`, & `SegmentBar` (`components/common/CardKit.tsx`) sejak Fase 2E-3a memakai union semantik tunggal `'inverse' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'` (nama warna lama `dark`, `emerald`, `amber`, `rose`, `blue`, `cyan`, `indigo`, dan `slate` telah dihapus). `RadioTone` = `'accent' | 'danger'`, `CheckboxTone` = `'accent'`, `TabTone` = `'accent' | 'neutral'`.

#### Konvensi Warna Peran & Arus Barang (Fase 2E-3b)
- **Badge Peran Kanonik (`getRoleBadgeTone()` di `frontend/src/utils/permissions.ts`)**: `developer` → `info`, `admin` → `accent`, `technician` → `neutral` (`bg-inset text-fg-muted border-line`). Seluruh `StatusPill` peran (`RoleMatrixTab`, `UserManagementTab`, `UserApprovalsTab`, `UserRoleSwitcher`, `Navbar`, dan lencana akses `SettingsHub`) wajib mengikuti pemetaan ini dengan `bordered`.
- **Warna Arus Barang (`text-inflow` / `text-outflow` vs `chart-*`)**: Angka KPI, tabel, ringkasan modal, dan teks tooltip **Barang Masuk** memakai `text-inflow` (`oklch(0.532 0.086 163.662)` / `#357c5f` terang; `oklch(0.758 0.083 163.388)` / `#7ec1a2` gelap), sedangkan **Barang Keluar** memakai `text-outflow` (`oklch(0.539 0.092 237.609)` / `#32769d` terang; `oklch(0.765 0.081 236.941)` / `#80bbe0` gelap). Warna `chart-inflow` / `chart-outflow` tetap khusus untuk garis, area grafik, dan titik legenda.
- **Pemeriksa Kontras Otomatis (`scripts/check-contrast.ts`, Fase 2E-4)**: Jalankan manual dengan **`npm run check:contrast`** (atau `npm run check:contrast -- --all --hex` untuk tabel lengkap + nilai hex). Skrip ini **tidak** dimasukkan ke `npm run lint`, memeriksa seluruh pasangan teks vs latar (`page`, `card`, `inset`, `elevated`, `track`, `control`, `modal-elevated`, `toast`, `*-soft`, `cta`, `*-solid`, `inverse`, `modal-header-bg`, `header-chip-bg`, `code-bg`, `btn-secondary-bg`), memisahkan baris `3,0–4,49:1` sebagai *"hanya teks besar (≥ 24 px, atau ≥ 18,66 px tebal)"*, dan keluar `1` bila ada pasangan teks wajib `< 4,5:1`. Tabel kontras `/dev/palette` ikut diperluas untuk mencerminkan pasangan utama tersebut.

> **Penutup Fase 2D & Aturan Fase 2E-1/2E-3b (`lint:colors`)**:
> - `scripts/lint-colors.allowlist.json` tetap kosong (`[]`); seluruh berkas di `frontend/src` wajib bebas literal warna hex/fungsi, keluarga di luar palet, dan `text-accent-strong`, kecuali sumber palet `frontend/src/theme/palette.ts`, pratinjau `/dev/palette`, aturan `@media print` / `mask-image` di `index.css`, serta pengecualian cetak/QR terarah pada `MobileAccessModal.tsx` dan `BatchLabelPrintModal.tsx`.
> - Aturan tambahan `[var(--color-` pada `scripts/lint-colors.mjs` melarang utilitas arbitrer CSS variable warna di seluruh `frontend/src` (allowlist `scripts/lint-colors-arbitrary.allowlist.json` resmi kosong `[]` sejak penutupan Fase 2E-2c; 0 temuan).
> - **Ringkasan Daftar Pengecualian Sah (pasca Fase 2E-3b — 323 `fam`, 125 `dark:` di luar `palette.ts` & `PalettePreview.tsx`)**: rincian per baris tercatat di `laporan_fase2E3b.md`, terbagi ke **lembar cetak** (`PrintReportModal`, `PrintDocumentModal`, `BatchLabelPrintModal`: 163 `fam`, 8 `dark:`), **titik indikator** (`AppSidebar`, `MobileBottomNav`, `DataSyncStatus`, `CableRollsModal`, `ProductStockDetailScreen`, `CategoryDonutChart`), **bar data** (`CardKit` `SegmentBar`, `SecurityReportModal` bundle bar), **blok kontras gelap** (header modal gelap, toast selalu gelap, tooltip, terminal/kode, pratinjau kamera, header drawer mobile, CTA gelap `MobileInputScanSheet`), serta **lainnya** (scrim overlay, knob putih `Radio`/`Switch`, kanvas putih QR, hover/border transparan tipis, `bg-inset dark:bg-elevated` yang berbeda nilai terang, aturan kompatibilitas CSS di `index.css`, serta 2 kunci objek/opsi JS `dark:`).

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

---

# Pelengkap Aturan Desain (Bagian 4 sampai 18)

Bagian di bawah ini melengkapi detail yang belum ada di bagian 0 sampai 3. Semuanya ditulis dengan identitas FieldOps: kartu bento `2rem`, pill, palet *Slate Charcoal* / *sage-emerald* / amber / rose, `motion`, dan bahasa Indonesia. Angka ukuran yang berlaku untuk komponen yang akan dibuat ditandai **(standar komponen baru)**; komponen lama tidak perlu diubah sekaligus, cukup disesuaikan saat disentuh. Angka kontras sudah dihitung (rumus WCAG) dari palet Tailwind v4 dan token desain di bagian 1.

---

## 🧭 4. Prinsip Desain

1. **Konten dulu, hiasan mundur.** Hindari kartu di dalam kartu. Satu-satunya pengecualian adalah tile konsentris `.ui-inset` / `CardInset` di bagian 0.A, dan itu pun maksimal satu lapis.
2. **Satu pertanyaan per halaman.** Jawaban utama tampil di layar pertama tanpa menggulir (KPI atau daftar utama). Sisanya adalah rincian yang dibuka lewat klik.
3. **Bahasa sehari-hari.** Istilah teknis (regex, payload, endpoint, hash, snake_case) tidak tampil di layar teknisi dan petugas gudang. Taruh di balik tombol atau bagian "Detail" dan hanya untuk layar admin/developer (selaras `UX_WRITING.md`).
4. **Tunjukkan, jangan jelaskan.** Paling banyak satu kalimat di bawah judul.
5. **Warna adalah makna.** Antarmuka didominasi slate. Emerald menandai aksi utama, pilihan aktif, dan fokus. Amber dan rose hanya untuk status.
6. **Tidak ada halaman yang hanya dirancang untuk jalur mulus.** Kunjungan pertama (kosong), hari sibuk (data padat), dan kegagalan (galat, offline) dirancang juga.
7. **Satu cara untuk satu hal.** Bila halaman butuh varian, kembangkan komponen bersama (`Button`, `FormControls`, `Checkbox`/`Radio`/`Switch`, `Modal`, `Tabs`, `CardKit`, `Table`), jangan membuat salinan sendiri.
8. **Gerak hanya menunjukkan ke mana sesuatu pergi** (lihat bagian 10).
9. **Keyboard dan sentuhan sama-sama utama.** Semua alur bisa diselesaikan tanpa mouse, dan semua target sentuh cukup besar (lihat bagian 14).

---

## 📐 5. Tata Letak, Jarak, & Kerapatan **(standar komponen baru)**

- **Grid 4 px.** Semua jarak kelipatan 4 px (utilitas Tailwind `1`, `2`, `3`, `4`, ...).
- **Padding halaman**: 16 px di mobile, 24 px dari `md`, 32 px dari `lg`.
- **Jarak antar bagian** 32 px, di dalam satu bagian 16 px, antar kontrol yang berkaitan 8 px.
- **Lebar konten**: halaman bacaan dan formulir dibatasi sekitar 1200 px; tabel, log, dan laporan boleh selebar layar.
- **Kerapatan**: tinggi baris tabel 36 px (Tabel Padat 32 px), kontrol pill 36 px di desktop dan **minimal 44 px di layar sentuh**, kontrol kecil 28 px hanya untuk aksi sekunder di baris padat.
- **Header**: menempel di atas (`header.glass`); jangan menambah bar kedua di atasnya.

---

## 🎯 6. Aturan Penggunaan Warna

### A. Aturan umum
- **Nama semantik saja.** Di komponen, pakai token CSS (`--color-*`) atau kelas semantik yang sudah ada (`bg-slate-*`, `text-slate-*`, `emerald-*`, `amber-*`, `rose-*`). Dilarang menulis hex gelap mentah di komponen dan dilarang memakai `white`/`black` murni untuk teks atau latar (kecuali pada lembar cetak A4).
- **Status tidak pernah hanya warna.** Selalu titik atau ikon **plus kata** ("Aman", "Menipis", "Habis", "Rusak"). `StatusPill` wajib memuat teks.
- **Angka tetap warna teks utama.** Penanda berwarna di sampingnya yang membawa makna, bukan angkanya.
- **Emerald berperan ganda** (merek dan "Aman"). Agar tidak membingungkan: emerald sebagai **aksen** dipakai pada tombol utama, tab/segmen aktif, fokus, dan checkbox; emerald sebagai **status** selalu disertai kata "Aman/Berhasil". Amber dan rose tidak pernah dipakai sebagai warna aksen atau seri grafik.
- **Bayangan dan scrim netral** (hitam transparan), tidak berwarna.

### B. Kontras teks (WCAG 2.2 AA)
Minimal 4,5:1 untuk teks biasa, 3:1 untuk teks besar dan penanda grafis. Nilai di bawah dihitung untuk palet standar (putih / `slate-50` pada mode terang dan permukaan kartu gelap); untuk pasangan warna baru di bawah 5:1, ukur ulang di perangkat di kedua mode tema (termasuk *Slate Charcoal* di bagian 1.B).

| Peran | Terang (putih / `slate-50`) | Gelap (`slate-900` / `slate-800` / *Slate Charcoal*) |
|---|---|---|
| Teks utama | `slate-900` 17,9 / 17,1 | `slate-50` 17,1 / 14,0 (`--color-text-main: #e4e9f0`) |
| Teks sekunder | `slate-600` 7,6 / 7,2 | `slate-300` 12,0 / 9,9 (`--color-text-sub: #c7d1de`) |
| Teks redup (meta, label sumbu, timestamp) | `slate-500` 4,8 / 4,6 (batas bawah, jangan lebih terang) | `slate-400` 7,0 / 5,7 (`--color-text-muted: #a7b4c6`) |
| Placeholder, disabled | boleh di bawah 4,5:1, **tidak untuk isi** | sama |
| Teks aksen emerald | `emerald-700` 5,4 / 5,1 | `emerald-400` 9,2 / 7,6 |

### C. Tombol berisi (fill) & penanda
- **Teks putih hanya di atas isian `emerald-700` ke atas** (5,4:1). `emerald-600` standar Tailwind hanya 3,6:1 dan `emerald-500` 2,5:1 terhadap teks putih pada ukuran 13–14 px.
- **Tombol utama standar proyek (`Button` / Opsi 3)**:
  - Terang: `bg-slate-900 text-white` (17,8:1).
  - Gelap: pertahankan token tombol proyek pada `Button.tsx` (untuk pasangan isian gelap baru berlatar `emerald-600`, gunakan teks gelap `dark:text-slate-950` 5,5:1 atau pastikan token `--color-emerald-600` memenuhi kontras teks 4,5:1).
- **Varian emerald (mis. Login)**: terang `bg-emerald-700 text-white` (5,4:1), hover `hover:bg-emerald-800` (7,6:1); gelap mengikuti `Button.tsx`.
- **Penanda saja** (titik, ikon, bar progres, checkbox) butuh 3:1 terhadap permukaannya: di tema terang pakai **`emerald-600`** (`--color-emerald-600: #33795c`, lolos >= 3:1 di atas putih), di tema gelap `emerald-500` (`--color-emerald-500: #4c9475`, lolos >= 3:1 di atas permukaan *Slate Charcoal*).

### D. Status semantik (melengkapi bagian 1.C)

| Status | Latar | Teks terang | Teks gelap | Kontras (terang / gelap) | Kata wajib |
|---|---|---|---|---|---|
| Aman / berhasil | `emerald-50` | `emerald-700` | `emerald-300` | 5,1 / 7,5 | "Aman", "Berhasil" |
| Menipis / perlu dicek | `amber-50` | `amber-700` | `amber-300` | 4,9 / 7,8 | "Menipis" |
| Habis / rusak / galat | `rose-50` | `rose-700` | `rose-300` | 5,5 / 6,9 | "Habis", "Rusak", "Gagal" |
| Informasi netral | `blue-50` | `blue-700` | `blue-300` | 6,3 / 6,7 | (kata sesuai konteks) |

Di tema gelap, latar status memakai token semantik (`--color-*-bg`) dengan opasitas sekitar 15–26% di atas permukaan kartu (`--color-surface-card` / `--color-surface-inset`), bukan blok solid terang. `amber-700` di atas `amber-50` (4,9:1) paling tipis; jangan dipakai untuk teks lebih kecil dari 12 px.

---

## 🔤 7. Tipografi: Peran & Ukuran **(standar komponen baru)**

Keluarga huruf tetap seperti bagian 1.D. Tabel ini menetapkan peran.

| Peran | Tailwind | Ukuran / tinggi baris | Bobot |
|---|---|---|---|
| Judul halaman (hero) | `text-xl font-semibold tracking-tight` | 20 / 28 | 600 |
| Nilai KPI | `text-2xl font-semibold tabular-nums` | 24 / 32 | 600 |
| Judul bagian / kartu | `text-sm font-semibold` | 14 / 20 | 600 |
| Isi teks | `text-sm` | 14 / 20 | 400 |
| UI (baris, menu, kontrol) | `text-[13px]` | 13 / 18 | 400, 500 saat aktif |
| Meta dan label | `text-xs` | 12 / 16 | 400, 500 untuk label |
| Kode, SN, SKU, timestamp | `font-mono text-xs` | 12 / 16 | 400 |

- Tidak ada teks di bawah 12 px (pengecualian: lembar cetak label QR dan badge mikro yang ukurannya diatur terpisah).
- Tanpa judul kecil berhuruf kapital semua (eyebrow uppercase) pada komponen baru. Label kecil di atas judul kartu (`CardHeader`) memakai huruf biasa.
- Angka selalu `tabular-nums`. Bobot hanya 400, 500, dan 600.

---

## 🧱 8. Radius, Elevasi, & Lapisan

Radius mengikuti bagian 0.A (kartu `2rem`, modal `rounded-3xl`, kontrol satu baris pill). Tabel berikut menambahkan aturan elevasi dan lapisan.

| Material | Bentuk | Elevasi | Contoh |
|---|---|---|---|
| Kontrol | `rounded-full` (pill) | tanpa bayangan | Tombol, input, badge, tab, segmen |
| Permukaan | kartu `2rem`, tile dalam konsentris | border 1 px + bayangan `.ui-shadow-1` lembut | Kartu bento, `BentoKpiTile`, bingkai tabel |
| Melayang | `rounded-3xl` | border + bayangan overlay (`.ui-shadow-3`) | Dropdown, menu profil, hasil pencarian, toast |
| Penuh layar | `rounded-3xl` | bayangan dialog (`.ui-shadow-4`) | Modal besar, bottom sheet, pratinjau cetak |

- **Bayangan hanya pada permukaan melayang** dan kartu utama (`.ui-shadow-1..4`). Tidak pernah berwarna.
- **Bayangan *Soft UI* (`shadow-soft` / `shadow-soft-pressed`)**: didefinisikan di `frontend/src/index.css` lewat `--soft-shade`, `--soft-shine`, dan `--soft-edge` berbasis `color-mix()` dari token bayangan yang ada (`--shadow-tone-1`/`--shadow-tone-2`/`--shadow-rim`, tanpa mengubah `palette.ts`): mode terang `16%`/`95%`/`transparent`, mode gelap `65%`/`6%`/`8%` (`inset 0 1px 0 var(--soft-edge)` pada `--shadow-soft`). Diterapkan pada kartu tingkat pertama (`PageHeroCard`, `BentoKpiTile` dengan prop `soft`, kartu ringkasan/grafik/toolbar/empty state), kartu klik (termasuk kartu status/modul Settings), dan tombol aksi utama di **Home**, **Catalog** (seluruh sub-tab & detail produk), **Bag Check**, **Reports & Activity**, dan **Settings** (termasuk panel tertanam). Elemen bersarang (`.ui-inset`), baris tabel, header, sidebar, bottom nav, dropdown, modal, sheet, toast, input, pill tab, badge, grafik internal, Login, dan lembar cetak tidak disentuh. Aturan `.glass` berada di `@layer components` agar utilitas `shadow-soft` tidak kalah oleh spesifisitas lapisan.
- **Skala z-index acuan**: tooltip grafik `z-[20]`, `z-sticky` `z-30` (header), `z-rail` `z-40` (bar bawah mobile), `z-panel` `z-50` (`Modal` `layer="base"`), `z-dialog` `z-[60]` (`Modal` `layer="nested"` & `ModalSkeleton`), dropdown (`backdrop z-[64]`, popover `z-[65]`), dan `z-toast` `z-[70]` (`ToastContainer`). Dropdown yang dibuka dari dalam modal berada di atas modalnya; modal bertumpuk selain konfirmasi hapus (`ConfirmDeleteModal`) tidak dianjurkan (lihat bagian 11).

---

## 🔣 9. Ikon **(standar komponen baru)**

- Satu pustaka ikon untuk seluruh aplikasi (`lucide-react`), gaya garis.
- Ukuran 16 px (`size-4`) bawaan, 14 px di baris padat. Tebal garis seragam.
- Item menu dan tombol ikon selalu berikon. Judul bagian dan sel tabel biasanya tanpa ikon.
- **Tombol hanya-ikon (`IconButton`) wajib punya `aria-label` dan tooltip.** Ikon dekoratif diberi `aria-hidden`. Nama menu di bar bawah mobile sudah memakai `aria-label` pada tab tidak aktif; pertahankan.
- Ikon status selalu berpasangan dengan kata (bagian 6.A).

---

## 🎞️ 10. Gerak: Durasi & Aturan

Detail per komponen ada di [`UI_ANIMASI.md`](./UI_ANIMASI.md). Tabel ini adalah patokan durasi untuk animasi baru.

| Durasi | Dipakai untuk |
|---|---|
| 120 sampai 150 ms | Warna hover, tekan tombol |
| 150 sampai 200 ms | Dropdown, menu, tooltip, modal, sheet |
| 300 sampai 350 ms | Konten halaman masuk (`PageEnter`), perubahan sub-bagian |
| 500 sampai 600 ms | Kartu bento muncul bertahap, angka berhitung (maksimal 1,1 detik) |
| 750 sampai 950 ms | Lingkaran melebar (pindah halaman, ganti tema) |

- Animasi masuk memakai kurva *ease-out*; animasi keluar sedikit lebih cepat dari masuknya.
- Total sebaran muncul bertahap dibatasi 0,5 detik (sudah di `useStaggerIn`).
- Animasi tidak boleh menahan pengguna: konten bisa dibaca dan ditekan tanpa menunggu animasi selesai.
- Semua animasi wajib patuh `prefers-reduced-motion` (bagian 0.C dan 14).

---

## 🪟 11. Overlay: Mana yang Dipakai

| Kebutuhan | Pakai | Jangan |
|---|---|---|
| Rincian satu baris atau produk, lalu kembali ke daftar | **Drawer / layar rincian** di dalam tab (mis. `ProductStockDetailScreen`) | Modal di tengah layar |
| Isi lebih panjang dari satu layar, atau perlu dibagikan | **Halaman / layar penuh** | Drawer tanpa ujung |
| Konfirmasi tindakan yang tidak bisa dibatalkan | **`ConfirmDeleteModal`**: akibatnya dalam satu kalimat, tombol bahaya bernama sama dengan aksinya | Modal bertumpuk sembarangan |
| Hapus massal | Konfirmasi ketik `delete` (sudah berlaku di Catalog) | Konfirmasi satu klik |
| Formulir pendek (sampai 5 isian) | **Modal**, Enter mengirim | Formulir panjang di modal |
| Input dan Scan dari mobile | **Bottom sheet** `MobileInputScanSheet` | Modal tengah di bawah 640 px |
| Memilih nilai, filter, aksi baris | **Dropdown / popover** | Modal |
| Menjelaskan ikon, nilai yang terpotong | **Tooltip** | Informasi penting |
| Hasil sebuah aksi | **Toast**, dengan tombol Urungkan bila bisa dibatalkan | Modal konfirmasi untuk simpan yang bisa dibatalkan |

Tidak ada `alert`/`confirm`/`prompt` bawaan browser (aturan bagian 2.3).

---

## 🧩 12. Pola Halaman

**Anatomi halaman.** `PageHeroCard`, paling banyak satu banner peringatan (`AlertBanner`), jawaban utama (baris KPI atau daftar utama), lalu rincian di bawahnya.

**Daftar.** Filter di atas, tabel atau kartu di bawah. Klik baris atau tekan `Enter` membuka rincian. Aksi massal muncul di bar bawah daftar setelah ada pilihan. Pilihan jumlah per halaman (10/25/50/100) dan mode tampilan (`Cards` / `Dense Table` / `Compact List`) sudah ada; tetap simpan pilihan terakhir.

**Angka.**
- Label `text-xs` warna redup, nilai `text-2xl font-semibold tabular-nums`.
- Format Indonesia: titik untuk ribuan, koma untuk desimal (`Intl.NumberFormat('id-ID')`).
- Satuan setelah spasi tak-terputus ("12 m", "3 Roll"). Satuan kabel konsisten dengan README: Roll aktif dengan sub-info total meter.
- KPI boleh disingkat ("12,4 rb") dengan akhiran menempel; tabel selalu angka eksak.
- Selisih (delta) bertanda panah dan baru berwarna bila arahnya jelas baik atau buruk.

**Waktu.** Semua dalam WIB (`Asia/Jakarta`). Di daftar boleh relatif ("5 menit lalu") dengan waktu penuh di tooltip; di halaman rincian dan laporan selalu waktu penuh.

**Keadaan kosong.** Menggunakan `EmptyState` menggantikan data: ikon 20 px, satu baris judul, satu kalimat, satu aksi utama (rumus di `UX_WRITING.md`). Kosong bukan `Skeleton`; skeleton hanya untuk memuat.

**Memuat.** `Skeleton` untuk halaman dan kartu, dimensinya sama dengan tata letak akhir agar tidak bergeser saat data tiba. Tombol aksi memakai spinner kecil (`Button loading` / `Spinner`) di dalam tombol. Tidak ada spinner satu layar penuh.

**Galat.** Bagian yang gagal menampilkan `AlertBanner` galat di tempatnya sendiri, sisa halaman tetap bisa dipakai. Kegagalan membaca berwarna rose dan menyebut langkah berikutnya.

**Formulir.** Setiap kontrol berada dalam satu pembungkus yang memegang label dan pesan galatnya. Galat validasi tampil di bawah kolom, bukan hanya di toast.

**Tindakan destruktif.** Yang tidak bisa kembali meminta konfirmasi bernama objek. Yang bisa kembali (mis. Kotak Sampah 14 hari) langsung terjadi dengan toast dan Urungkan.

**Pengenal (SN, SKU, ID).** Font mono, dipotong di tengah bila panjang, ketuk untuk menyalin. Kolom isian SN dan hasil scan **tidak boleh memblokir tempel (paste)**.

**Mutasi stok.** Perubahan stok memakai respons server sebagai sumber kebenaran (transaksi atomik, `AGENTS.md` invarian 5). Jangan memperbarui angka stok secara optimistis sebelum server menjawab.

---

## 📊 13. Visualisasi Data

- Satu angka utama = KPI. Tren = garis atau batang. Bagian dari keseluruhan = `SegmentBar` atau donut.
- **Donut** hanya untuk komposisi (mis. porsi stok per kategori) dengan paling banyak 6 irisan, total di tengah, dan legenda berkata (bukan hanya warna). Irisan ke-7 dan seterusnya digabung menjadi "Lainnya".
- Warna seri diambil **berurutan**, tidak diulang, dan mengikuti entitasnya (satu kategori selalu satu warna di semua grafik).
- **Warna status (emerald-sebagai-aman, amber, rose) tidak dipakai sebagai seri grafik.** Pengecualian yang sudah ada: pasangan Barang Masuk dan Barang Keluar pada grafik tren; pertahankan pasangan warna yang berlaku sekarang.
- Garis 2 px, ujung batang membulat 4 px, satu sumbu Y, sumbu dan label memakai warna teks redup.
- Animasi bawaan Recharts tetap dimatikan (bagian 0.C dan `UI_ANIMASI.md` bagian 2).
- Setiap grafik punya alternatif teks (ringkasan angka atau tabel) untuk pembaca layar.

**Slot warna seri.** Bila Home saat ini sudah memakai warna lain, pertahankan warna itu; tabel ini berlaku untuk grafik baru.

| Slot | Warna | Terang | Gelap | Kontras terang (putih / `slate-50`) | Kontras gelap (`slate-800` / `slate-900`) |
|---|---|---|---|---|---|
| 1 | biru | `blue-600` | `blue-400` | 5,3 / 5,0 | 5,6 / 6,8 |
| 2 | teal | `teal-600` | `teal-400` | 3,7 / 3,5 | 7,8 / 9,6 |
| 3 | ungu | `violet-600` | `violet-400` | 5,9 / 5,6 | 5,1 / 6,3 |
| 4 | fuchsia | `fuchsia-600` | `fuchsia-400` | 4,7 / 4,5 | 5,7 / 6,9 |
| 5 | lime | `lime-700` | `lime-400` | 5,0 / 4,8 | 9,5 / 11,6 |
| 6 | cyan | `cyan-600` | `cyan-400` | 3,6 / 3,5 | 8,1 / 9,9 |
| Lainnya | abu | `slate-500` | `slate-400` | 4,8 / 4,6 | 5,6 / 6,8 |

Semua slot lolos 3:1 untuk penanda grafis di kedua tema. Slot 2 dan 6 sama-sama kehijauan-kebiruan, jadi jangan menaruhnya bersebelahan tanpa legenda atau label langsung. Hijau status (`emerald`), kuning (`amber`), dan merah (`rose`) sengaja tidak ada di tabel ini.

---

## ♿ 14. Aksesibilitas (WCAG 2.2 AA)

- Semua alur bisa dijalankan dengan keyboard. Fokus tampil memakai `:focus-visible` dengan cincin emerald 2 px dan jarak 2 px. Kolom isian pill cukup memperjelas border saat fokus (kursor sudah menunjukkan posisi); jangan memberi cincin ganda.
- Target sentuh minimal 24 px (desktop) dan **44 px di layar sentuh**, termasuk tab bar bawah, tombol tengah `Input`, dan kontrol pilihan (`Checkbox`, `Radio`, `Switch`).
- Kontras teks minimal 4,5:1, teks besar dan penanda grafis 3:1 (bagian 6.B).
- Tombol hanya-ikon punya `aria-label`; ikon dekoratif `aria-hidden`.
- Satu `h1` per halaman (judul `PageHeroCard`), urutan heading benar, landmark jelas, ada tautan lompat ke konten.
- Hasil proses asinkron diumumkan lewat `aria-live="polite"` (toast sudah melakukannya).
- Status tidak pernah hanya warna.
- `prefers-reduced-motion` mematikan animasi dan kilau (bagian 0.C).
- Kolom tidak memblokir tempel. Kolom isian di mobile berukuran 16 px agar iOS tidak memperbesar layar.
- Tabel yang digeser ke samping tetap bisa dijangkau keyboard dan memberi tanda ada konten di sisi lain.

---

## ⚡ 15. Performa

- Halaman dan modal berat dimuat malas (sudah: `ModalSkeleton`). Modal baru yang berat mengikuti pola yang sama.
- Daftar lebih dari 200 baris dipaginasi (sudah, 10/25/50/100) atau divirtualisasi.
- Pustaka grafik dan pemindai kamera diimpor malas, tidak di bundel awal.
- Dimensi `Skeleton` sama dengan tata letak akhir.
- Pembaruan latar (penyegaran senyap 5 menit di `InventoryContext`) tidak boleh menggeser posisi gulir atau menutup modal yang sedang dibuka.
- Perubahan stok tidak diperbarui optimistis (lihat bagian 12). Optimistis hanya untuk preferensi tampilan (mode tampilan, jumlah per halaman).

---

## ✍️ 16. Isi & Teks

Aturan lengkap ada di [`UX_WRITING.md`](./UX_WRITING.md). Penegasan untuk desain:

- Tombol menyebut apa yang dilakukannya ("Simpan Barang Masuk", "Hapus Produk").
- Tanpa tanda pisah panjang (—) pada teks antarmuka: label, tooltip, pesan, dan placeholder. Pakai titik atau koma.
- Kosakata di `UX_WRITING.md` adalah daftar resmi. Istilah baru ditambahkan di sana lebih dulu, baru dipakai di layar.
- Istilah teknis dan nama mesin tidak tampil di tampilan bawaan; taruh di bagian "Detail" untuk admin/developer.

---

## ✅ 17. Checklist Pull Request untuk Perubahan UI

- [ ] Memakai komponen bersama (`components/common/`) dan token/kelas semantik yang ada, tanpa hex gelap mentah.
- [ ] Prinsip 2, 3, 6, dan 7 (bagian 4) terpenuhi; aksesibilitas (14) dan performa (15) terpenuhi.
- [ ] Diperiksa di tema **Terang dan Gelap (*Slate Charcoal*)**, lebar **mobile dan desktop**, dan dengan *kurangi gerakan* aktif.
- [ ] Tangkapan layar keadaan **kosong**, **padat**, **memuat**, dan **galat**.
- [ ] Kontras pasangan warna baru sudah diukur (bagian 6.B dan 6.C).
- [ ] Bila menyangkut cetak: diuji di lembar A4 (bagian 3).
- [ ] `UI_ANIMASI.md` diperbarui bila ada komponen atau animasi baru; `UX_WRITING.md` bila ada istilah baru; `CHANGELOG.md` untuk fitur baru (`AGENTS.md` bagian 6).
- [ ] `npm run lint` (`tsc --noEmit` + `lint:colors`), `npm run check:contrast` (bila menyentuh token warna), dan `npm run build` (termasuk `verify:dist`) lulus (`AGENTS.md` bagian 5).
- [ ] Periksa `/dev/palette` (terang dan gelap berdampingan) bila mengubah token atau komponen bersama.

---

## 🗺️ 18. Letak Berkas

| Apa | Di mana |
|---|---|
| Sumber tunggal warna OKLCH (light & dark) | `frontend/src/theme/palette.ts` |
| Pemetaan `@theme inline`, radius, bayangan, & kelas bersama | `frontend/src/index.css` |
| Pratinjau palet & tabel kontras (dev-only) | `frontend/src/dev/PalettePreview.tsx` (`/dev/palette`) |
| Pemeriksa warna, kontras, & penjaga build produksi | `scripts/lint-colors.mjs`, `scripts/check-contrast.ts`, `scripts/verify-dist.mjs` |
| Mode tampilan Terang/Gelap (otomatis ikuti sistem) | `frontend/src/context/ThemeContext.tsx` |
| Primitif UI bersama (`Button`, `FormControls`, `FormField`, `Modal`, `Tabs`, `Checkbox`, `Radio`, `Switch`, `Table`, `Pagination`, `Card`, `CardKit`, `AlertBanner`, `EmptyState`, `Spinner`) | `frontend/src/components/common/` |
| Skeleton, CountUp, PageEnter | `frontend/src/components/common/` |
| Navigasi bawah mobile | `frontend/src/components/MobileBottomNav.tsx` |
| Animasi muncul bertahap & pindah halaman | `frontend/src/hooks/useStaggerIn.ts`, `frontend/src/utils/pageTransition.ts` |
| Pesan galat terpusat | `frontend/src/services/httpClient.ts`, `frontend/src/utils/errorUtils.ts` |
| Daftar komponen dan animasi | [`UI_ANIMASI.md`](./UI_ANIMASI.md) |
| Penulisan teks UI | [`UX_WRITING.md`](./UX_WRITING.md) |
