# Sistem Tema, Desain & Responsivitas - FieldOps IT (v1.4.x)

Dokumen ini memuat spesifikasi sistem desain, token warna CSS di `frontend/src/index.css`, disiplin *Dark Mode & Zero-Pill*, tipografi, responsivitas layout 5 menu + mobile `Input` tengah, serta isolasi cetak A4 pada **FieldOps IT (`v1.4.x`)**. Penanda versi seperti `v1.3.5` di dalam dokumen menunjukkan kapan sebuah aturan pertama kali berlaku, bukan versi dokumen.

> **Peta dokumen.** Nama menu mengikuti `UX_WRITING.md`: Home, Catalog, Bag Check, Reports & Activity, Settings. Bagian 0 sampai 3 adalah identitas desain FieldOps yang berlaku (kartu bento, pill, emerald/slate, `motion`). Bagian 4 sampai 18 melengkapi aturan yang sebelumnya kurang rinci: prinsip, tata letak, aturan warna, tipografi, elevasi, ikon, gerak, overlay, pola halaman, visualisasi data, aksesibilitas, performa, dan checklist PR. Bagian 4 sampai 18 **tidak mengubah** palet, bentuk, atau tata letak di bagian 0 sampai 3. Bila ada yang bertabrakan, bagian 0 sampai 3 yang menang.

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
- **Muncul bertahap**: kartu Home, ringkasan Catalog, Bag Check, dan Reports & Activity (`animate` + `stagger` dari `motion`). Elemen ditandai atribut `data-anim-card`, `data-anim-item`, `data-anim-seg`; kelas `anim-busy` mematikan transisi CSS sementara animasi berjalan.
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
- **Card / Surface**: `--color-surface-card: #ffffff` (`bg-white`). Kelas `.glass` kini kartu putih solid tanpa blur (lihat 0.A); nilai `rgba(255, 255, 255, 0.65)` dan `backdrop-filter: blur(14px)` dari versi lama sudah tidak dipakai.
- **Teks Utama & Sekunder**: `--color-text-main: #0f172a` (`text-slate-900`), `--color-text-sub: #475569` (`text-slate-600`), `--color-text-muted: #64748b` (`text-slate-500`).
- **Border**: `--color-border-default: #e2e8f0` (`border-slate-200`).
- **Primary Brand**: `--color-brand-primary: #0f172a` (`slate-900`) & aksen operasional **Emerald** (`--color-accent-emerald: #10b981`) di samping aksen biru (`blue-600`) pada kontrol aksi tertentu.

### B. Tema Gelap (Dark Mode)
- **Background Halaman**: `--color-bg-page: #0f172a` (`bg-slate-900`) dan latar belakang tubuh `#020617` (`bg-slate-950`).
- **Card / Surface**: `--color-surface-card: #1e293b` (`dark:bg-slate-800` / `dark:bg-slate-900`) agar tetap kontras jelas dengan latar belakang utama. Kelas `.glass` di tema gelap juga solid (`--color-surface-card`); nilai `rgba(15, 23, 42, 0.65)` dari versi lama sudah tidak dipakai.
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
   - Kotak Logo kiri atas (`bg-white` / `dark:bg-slate-100`) menjaga logo kubus tetap tajam di mode terang maupun gelap, dengan teks `"FieldOps IT"` responsif (`hidden sm:inline-block` pada layar sempit). Bentuk sudutnya mengikuti restyle di bagian 0 (bukan `rounded-xl` lama).
3. **Modal & Dialog In-App (Tanpa `alert`/`confirm`/`prompt` Native) & Animasi `motion`**:
   - Seluruh notifikasi aksi dan konfirmasi destruktif menggunakan `ToastContext` dan komponen modal in-app (`ConfirmDeleteModal.tsx`, `MobileInputScanSheet.tsx`, & modal koreksi roll kabel) agar kompatibel dengan runtime iframe dan tetap mengikuti tema aktif.
   - Transisi komponen dan drawer tetap menggunakan pustaka **`motion`** (`^12.23.24`) tanpa GSAP agar animasi konsisten di desktop maupun mobile.
4. **Header & Footer Bersih dari Penanda Database/Kantor (`v1.3.5`)**:
   - Header dan footer (desktop maupun mobile) bebas dari pill/badge status database (`MariaDB`) maupun label kantor (`Kantor Pusat ISP`/`Satu Kantor Tunggal`); seluruh detail database dipusatkan pada kartu **Settings → Database MariaDB & Backup**.
5. **Kartu & Tab `Log Aktivitas User` (`UserActivityLogsTab.tsx`, `v1.2.8.5`)**:
   - Menyajikan log login/logout, keamanan sesi, dan manajemen akun langsung di dalam kartu **Kelola User** (`UserRoleSwitcher.tsx`) tanpa kartu bersarang berlebih (*single-elevation*), memakai timestamp WIB `tabular-nums`, lencana status semantik, skeleton loading, serta status kosong/galat yang jelas di mode terang maupun gelap.

---

## 📱 3. Responsivitas & Isolasi Cetak A4

- **Breakpoints, Global Search, & Navbar Mobile (`v1.3.5`)**:
  - `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).
  - Desktop menampilkan **5 menu utama** (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` — 4 menu untuk Teknisi) plus **satu Search Bar Global** di header (menggantikan kotak pencarian lokal pada Catalog, Tab Laporan, dan Tab Log Aktifitas).
  - Mobile (`< 768px`) memindahkan menu **`Settings`** ke **Dropdown Utama** di logo kiri atas header (sedangkan *User Profile Dropdown* di kanan atas difokuskan khusus untuk akun & sesi) dan menampilkan **bottom navigation bar 5 slot seimbang** dengan tombol cepat **`Input`** tepat di tengah (`Home` · `Catalog` · **`Input`** · `Bag Check` · `Reports`), dilengkapi pembungkus tabel `overflow-x-auto`.
- **Isolasi Cetak A4 (`@media print` & `.print-sheet`)**:
  - Aturan `@page { size: A4 portrait; margin: 0; }` otomatis memaksa warna cetak terang (putih/hitam) dan menyembunyikan navbar, footer, serta kontrol interaktif (`.no-print { display: none !important; }`).
  - Lembar cetak label QR Batch (`BatchLabelPrintModal.tsx`) menggunakan `.print-sheet` berdimensi presisi **`210mm × 296mm`** (`overflow: hidden`) dengan kartu label `190 × 89 mm` agar cetak 1–3 label selalu tepat dalam 1 halaman A4.

---

# Pelengkap Aturan Desain (Bagian 4 sampai 18)

Bagian di bawah ini melengkapi detail yang belum ada di bagian 0 sampai 3. Semuanya ditulis dengan identitas FieldOps: kartu bento 2rem, pill, palet slate/emerald/amber/rose, `motion`, dan bahasa Indonesia. Angka ukuran yang berlaku untuk komponen yang akan dibuat ditandai **(standar komponen baru)**; komponen lama tidak perlu diubah sekaligus, cukup disesuaikan saat disentuh. Angka kontras sudah dihitung (rumus WCAG) dari token di bagian 1 dan palet Tailwind v4.

---

## 🧭 4. Prinsip Desain

1. **Konten dulu, hiasan mundur.** Hindari kartu di dalam kartu. Satu-satunya pengecualian adalah tile konsentris `.ui-inset` di bagian 0.A, dan itu pun maksimal satu lapis.
2. **Satu pertanyaan per halaman.** Jawaban utama tampil di layar pertama tanpa menggulir (KPI atau daftar utama). Sisanya adalah rincian yang dibuka lewat klik.
3. **Bahasa sehari-hari.** Istilah teknis (regex, payload, endpoint, hash, snake_case) tidak tampil di layar teknisi dan petugas gudang. Taruh di balik tombol atau bagian "Detail" dan hanya untuk layar admin/developer (selaras `UX_WRITING.md`).
4. **Tunjukkan, jangan jelaskan.** Paling banyak satu kalimat di bawah judul.
5. **Warna adalah makna.** Antarmuka didominasi slate. Emerald menandai aksi utama, pilihan aktif, dan fokus. Amber dan rose hanya untuk status.
6. **Tidak ada halaman yang hanya dirancang untuk jalur mulus.** Kunjungan pertama (kosong), hari sibuk (data padat), dan kegagalan (galat, offline) dirancang juga.
7. **Satu cara untuk satu hal.** Bila halaman butuh varian, kembangkan komponen bersama (mis. `Button`, `CardKit`), jangan membuat salinan sendiri. Ini sejalan dengan refaktor komponen bersama yang sedang berjalan.
8. **Gerak hanya menunjukkan ke mana sesuatu pergi** (lihat bagian 10).
9. **Keyboard dan sentuhan sama-sama utama.** Semua alur bisa diselesaikan tanpa mouse, dan semua target sentuh cukup besar (lihat bagian 14).

---

## 📐 5. Tata Letak, Jarak, & Kerapatan **(standar komponen baru)**

- **Grid 4 px.** Semua jarak kelipatan 4 px (utilitas Tailwind `1`, `2`, `3`, `4`, ...).
- **Padding halaman**: 16 px di mobile, 24 px dari `md`, 32 px dari `lg`.
- **Jarak antar bagian** 32 px, di dalam satu bagian 16 px, antar kontrol yang berkaitan 8 px.
- **Lebar konten**: halaman bacaan dan formulir dibatasi sekitar 1200 px; tabel, log, dan laporan boleh selebar layar.
- **Kerapatan**: tinggi baris tabel 36 px (Tabel Padat 32 px), kontrol pill 36 px di desktop dan **minimal 44 px di layar sentuh**, kontrol kecil 28 px hanya untuk aksi sekunder di baris padat.
- **Header**: menempel di atas (sudah ada, `header.glass`); jangan menambah bar kedua di atasnya.

---

## 🎯 6. Aturan Penggunaan Warna

### A. Aturan umum
- **Nama semantik saja.** Di komponen, pakai token/kelas yang sudah ada (`bg-slate-*`, `text-slate-*`, `emerald-*`, `amber-*`, `rose-*`). Dilarang menulis hex mentah dan dilarang memakai `white`/`black` murni untuk teks atau latar (kecuali pada lembar cetak A4).
- **Status tidak pernah hanya warna.** Selalu titik atau ikon **plus kata** ("Aman", "Menipis", "Habis", "Rusak"). `StatusPill` wajib memuat teks.
- **Angka tetap warna teks utama.** Penanda berwarna di sampingnya yang membawa makna, bukan angkanya.
- **Emerald berperan ganda** (merek dan "Aman"). Agar tidak membingungkan: emerald sebagai **aksen** dipakai pada tombol utama, tab/segmen aktif, fokus, dan checkbox; emerald sebagai **status** selalu disertai kata "Aman/Berhasil". Amber dan rose tidak pernah dipakai sebagai warna aksen atau seri grafik.
- **Bayangan dan scrim netral** (hitam transparan), tidak berwarna.

### B. Kontras teks (WCAG 2.2 AA)
Minimal 4,5:1 untuk teks biasa, 3:1 untuk teks besar dan penanda grafis. Nilai dihitung dari token di bagian 1 (slate) dan palet Tailwind v4 (emerald); selisih kecil terhadap nilai di browser mungkin ada, jadi untuk nilai di bawah 5:1 ukur ulang di perangkat bila warnanya diubah.

| Peran | Terang (putih / `slate-50`) | Gelap (`slate-900` / `slate-800`) |
|---|---|---|
| Teks utama | `slate-900` 17,9 / 17,1 | `slate-50` 17,1 / 14,0 |
| Teks sekunder | `slate-600` 7,6 / 7,2 | `slate-300` 12,0 / 9,9 |
| Teks redup (meta, label sumbu, timestamp) | `slate-500` 4,8 / 4,6 (batas bawah, jangan lebih terang) | `slate-400` 7,0 / 5,7 |
| Placeholder, disabled | boleh di bawah 4,5:1, **tidak untuk isi** | sama |
| Teks aksen emerald | `emerald-700` 5,4 / 5,1 | `emerald-400` 9,2 / 7,6 |

### C. Tombol berisi (fill) & penanda
- **Teks putih hanya di atas isian `emerald-700` ke atas** (5,4:1). `emerald-600` hanya 3,6:1 dan `emerald-500` 2,5:1, keduanya gagal untuk teks 13 sampai 14 px.
- **Tombol utama standar proyek (Opsi 3)**:
  - Terang: `bg-slate-900 text-white` (17,8:1), tidak berubah.
  - Gelap: isian `dark:bg-emerald-600` dipertahankan, **teks diganti menjadi `dark:text-slate-950`** (5,5:1) dan hover `dark:hover:bg-emerald-500` (8,2:1). Teks putih di atas `emerald-600` dilarang.
- **Varian emerald (mis. Login)**: terang `bg-emerald-700 text-white` (5,4:1), hover `hover:bg-emerald-800` (7,6:1); gelap sama dengan tombol utama gelap di atas.
- **Penanda saja** (titik, ikon, bar progres, checkbox) butuh 3:1 terhadap permukaannya: di tema terang pakai **`emerald-600`** (3,6:1 di atas putih; `emerald-500` hanya 2,5:1), di tema gelap `emerald-500` (5,9:1 di atas `slate-800`).
- **Catatan token**: `--color-brand-primary: #10b981` di tema terang (bagian 1.A) di bawah 3:1 bila dipakai sebagai penanda kecil di atas putih. Untuk penanda kecil di tema terang pakai `emerald-600`.

### D. Status semantik (melengkapi bagian 1.C)

| Status | Latar | Teks terang | Teks gelap | Kontras (terang / gelap) | Kata wajib |
|---|---|---|---|---|---|
| Aman / berhasil | `emerald-50` | `emerald-700` | `emerald-300` | 5,1 / 7,5 | "Aman", "Berhasil" |
| Menipis / perlu dicek | `amber-50` | `amber-700` | `amber-300` | 4,9 / 7,8 | "Menipis" |
| Habis / rusak / galat | `rose-50` | `rose-700` | `rose-300` | 5,5 / 6,9 | "Habis", "Rusak", "Gagal" |
| Informasi netral | `blue-50` | `blue-700` | `blue-300` | 6,3 / 6,7 | (kata sesuai konteks) |

Di tema gelap, latar status memakai warna status yang sama dengan opasitas sekitar 15 persen di atas permukaan kartu (`slate-800`), bukan blok solid terang. Kontras gelap di tabel dihitung dengan latar itu. `amber-700` di atas `amber-50` (4,9:1) paling tipis; jangan dipakai untuk teks lebih kecil dari 12 px.

---|---|---|---|---|
| Aman / berhasil | `emerald-50` | `emerald-700` | `emerald-300` | "Aman", "Berhasil" |
| Menipis / perlu dicek | `amber-50` | `amber-700` | `amber-300` | "Menipis" |
| Habis / rusak / galat | `rose-50` | `rose-700` | `rose-300` | "Habis", "Rusak", "Gagal" |
| Informasi netral | `blue-50` | `blue-700` | `blue-300` | (kata sesuai konteks) |

Di tema gelap, latar status memakai warna yang sama dengan opasitas rendah (sekitar 12 sampai 15 persen) di atas permukaan kartu, bukan blok solid terang.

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

- Tidak ada teks di bawah 12 px (pengecualian: lembar cetak label QR yang ukurannya diatur terpisah).
- Tanpa judul kecil berhuruf kapital semua (eyebrow uppercase). Label kecil di atas judul kartu (`CardHeader`) memakai huruf biasa.
- Angka selalu `tabular-nums`. Bobot hanya 400, 500, dan 600.

---

## 🧱 8. Radius, Elevasi, & Lapisan

Radius mengikuti bagian 0.A (kartu 2rem, modal `rounded-3xl`, kontrol satu baris pill). Tabel berikut menambahkan aturan elevasi dan lapisan.

| Material | Bentuk | Elevasi | Contoh |
|---|---|---|---|
| Kontrol | `rounded-full` (pill) | tanpa bayangan | Tombol, input, badge, tab, segmen |
| Permukaan | kartu `2rem`, tile dalam konsentris | border 1 px + `--shadow-card` lembut | Kartu bento, `BentoKpiTile`, bingkai tabel |
| Melayang | `rounded-3xl` | border + bayangan overlay | Dropdown, menu profil, hasil pencarian, toast |
| Penuh layar | `rounded-3xl` | bayangan dialog | Modal besar, bottom sheet, pratinjau cetak |

- **Bayangan hanya pada permukaan melayang** dan kartu utama (`--shadow-card`). Tidak pernah berwarna.
- **Skala z-index**: `z-sticky` 10 (header), `z-rail` 20 (bar bawah mobile), `z-panel` 50 (drawer), `z-dialog` 60 (modal), `z-popover` 65 (dropdown), `z-toast` 70. Dropdown yang dibuka dari dalam modal harus berada di atas modalnya. Modal yang dibuka dari modal lain tidak dianjurkan (lihat bagian 11).

---

## 🔣 9. Ikon **(standar komponen baru)**

- Satu pustaka ikon untuk seluruh aplikasi (pakai yang sudah terpasang di proyek), gaya garis.
- Ukuran 16 px (`size-4`) bawaan, 14 px di baris padat. Tebal garis seragam.
- Item menu dan tombol ikon selalu berikon. Judul bagian dan sel tabel biasanya tanpa ikon.
- **Tombol hanya-ikon wajib punya `aria-label` dan tooltip.** Ikon dekoratif diberi `aria-hidden`. Nama menu di bar bawah mobile sudah memakai `aria-label` pada tab tidak aktif; pertahankan.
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
| Konfirmasi tindakan yang tidak bisa dibatalkan | **`ConfirmDeleteModal`**: akibatnya dalam satu kalimat, tombol bahaya bernama sama dengan aksinya | Modal bertumpuk |
| Hapus massal | Konfirmasi ketik `delete` (sudah berlaku di Catalog) | Konfirmasi satu klik |
| Formulir pendek (sampai 5 isian) | **Modal**, Enter mengirim | Formulir panjang di modal |
| Input dan Scan dari mobile | **Bottom sheet** `MobileInputScanSheet` | Modal tengah di bawah 640 px |
| Memilih nilai, filter, aksi baris | **Dropdown / popover** | Modal |
| Menjelaskan ikon, nilai yang terpotong | **Tooltip** | Informasi penting |
| Hasil sebuah aksi | **Toast**, dengan tombol Urungkan bila bisa dibatalkan | Modal konfirmasi untuk simpan yang bisa dibatalkan |

Tidak ada `alert`/`confirm`/`prompt` bawaan browser (aturan bagian 2.3).

---

## 🧩 12. Pola Halaman

**Anatomi halaman.** `PageHeroCard`, paling banyak satu banner peringatan, jawaban utama (baris KPI atau daftar utama), lalu rincian di bawahnya.

**Daftar.** Filter di atas, tabel atau kartu di bawah. Klik baris atau tekan `Enter` membuka rincian. Aksi massal muncul di bar bawah daftar setelah ada pilihan. Pilihan jumlah per halaman (10/25/50/100) dan mode tampilan sudah ada; tetap simpan pilihan terakhir.

**Angka.**
- Label `text-xs` warna redup, nilai `text-2xl font-semibold tabular-nums`.
- Format Indonesia: titik untuk ribuan, koma untuk desimal (`Intl.NumberFormat('id-ID')`).
- Satuan setelah spasi tak-terputus ("12 m", "3 Roll"). Satuan kabel konsisten dengan README: Roll aktif dengan sub-info total meter.
- KPI boleh disingkat ("12,4 rb") dengan akhiran menempel; tabel selalu angka eksak.
- Selisih (delta) bertanda panah dan baru berwarna bila arahnya jelas baik atau buruk.

**Waktu.** Semua dalam WIB. Di daftar boleh relatif ("5 menit lalu") dengan waktu penuh di tooltip; di halaman rincian dan laporan selalu waktu penuh.

**Keadaan kosong.** Menggantikan data: ikon 20 px, satu baris judul, satu kalimat, satu aksi utama (rumus di `UX_WRITING.md`). Kosong bukan `Skeleton`; skeleton hanya untuk memuat.

**Memuat.** `Skeleton` untuk halaman dan kartu, dimensinya sama dengan tata letak akhir agar tidak bergeser saat data tiba. Tombol aksi memakai spinner kecil di dalam tombol. Tidak ada spinner satu layar penuh.

**Galat.** Bagian yang gagal menampilkan banner galat di tempatnya sendiri, sisa halaman tetap bisa dipakai. Kegagalan membaca berwarna rose dan menyebut langkah berikutnya.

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

**Slot warna seri.** Bila Home saat ini sudah memakai warna lain, tulis warna itu di tabel ini dan jangan ganti; tabel ini berlaku untuk grafik baru.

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

---|---|---|---|---|---|---|---|
| Tailwind | `blue-500` | `teal-500` | `violet-500` | `fuchsia-500` | `lime-500` | `cyan-600` | `slate-400` |

Tiap slot harus mencapai 3:1 terhadap permukaan kartu di tema terang dan gelap **(verifikasi, sesuaikan langkahnya bila kurang)**.

---

## ♿ 14. Aksesibilitas (WCAG 2.2 AA)

- Semua alur bisa dijalankan dengan keyboard. Fokus tampil memakai `:focus-visible` dengan cincin emerald 2 px dan jarak 2 px. Kolom isian pill cukup memperjelas border saat fokus (kursor sudah menunjukkan posisi); jangan memberi cincin ganda.
- Target sentuh minimal 24 px (desktop) dan **44 px di layar sentuh**, termasuk tab bar bawah dan tombol tengah `Input`.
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

- [ ] Memakai komponen bersama dan token/kelas semantik yang ada, tanpa hex mentah.
- [ ] Prinsip 2, 3, 6, dan 7 (bagian 4) terpenuhi; aksesibilitas (14) dan performa (15) terpenuhi.
- [ ] Diperiksa di tema **Terang dan Gelap**, lebar **mobile dan desktop**, dan dengan *kurangi gerakan* aktif.
- [ ] Tangkapan layar keadaan **kosong**, **padat**, **memuat**, dan **galat**.
- [ ] Kontras pasangan warna baru sudah diukur (bagian 6.B dan 6.C).
- [ ] Bila menyangkut cetak: diuji di lembar A4 (bagian 3).
- [ ] `UI_ANIMASI.md` diperbarui bila ada komponen atau animasi baru; `UX_WRITING.md` bila ada istilah baru; `CHANGELOG.md` untuk fitur baru (`AGENTS.md` bagian 4).
- [ ] `npm run build` dan `npm run lint` lulus (`AGENTS.md` bagian 3).

---

## 🗺️ 18. Letak Berkas

| Apa | Di mana |
|---|---|
| Token warna, radius, bayangan, tema | `frontend/src/index.css` |
| Mode tampilan Terang/Gelap/Sistem | `frontend/src/context/ThemeContext.tsx` |
| Komponen kartu, KPI, hero, pill | `frontend/src/components/common/CardKit.tsx` |
| Skeleton, CountUp, PageEnter | `frontend/src/components/common/` |
| Navigasi bawah mobile | `frontend/src/components/MobileBottomNav.tsx` |
| Animasi muncul bertahap & pindah halaman | `frontend/src/hooks/useStaggerIn.ts`, `frontend/src/utils/pageTransition.ts` |
| Pesan galat terpusat | `src/services/httpClient.ts`, `src/utils/errorUtils.ts` |
| Daftar komponen dan animasi | [`UI_ANIMASI.md`](./UI_ANIMASI.md) |
| Penulisan teks UI | [`UX_WRITING.md`](./UX_WRITING.md) |
