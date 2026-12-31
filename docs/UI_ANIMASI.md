# Dokumentasi Komponen UI & Animasi - FieldOps IT

Dokumen ini mendata komponen UI yang ada di aplikasi dan animasi yang dipasang pada tiap komponen. Daftarnya dibagi menjadi **Desktop** dan **Mobile**, lalu dibagi lagi per layar. Disusun dari kode frontend **v1.5.0** (setelah restyle, *Slate Charcoal Dark Theme*, sudut konsentris, sliding tabs, & validasi form). Untuk aturan desain umum lihat [`TEMA_DAN_DESAIN.md`](./TEMA_DAN_DESAIN.md), untuk penulisan teks lihat [`UX_WRITING.md`](./UX_WRITING.md).

---

## 0. Cara membaca dokumen ini

### Pembagian perangkat

| Istilah | Lebar layar | Ciri utama |
|---|---|---|
| **Mobile** | di bawah 768px | Push Sidebar dari kiri (`AppSidebar`, 276px mendorong layar utama ke kanan), bar navigasi bawah (*floating notch*) yang *slide down* saat sidebar dibuka & *slide up* saat ditutup, tombol cari di header, sheet Input & Scan dari bawah |
| **Tablet** | 768px sampai 1279px | Expanding Sidebar permanen di kiri (bawaan 72px ikon-only, bisa dilebarkan ke 260px), kolom cari global di header ringkas |
| **Desktop** | 1280px ke atas | Expanding Sidebar permanen di kiri (bawaan 260px melebar, bisa diciutkan ke 72px) lengkap dengan tooltip kustom saat hover, header ringkas tanpa duplikasi tab navigasi |

Pada dokumen ini, bagian **Desktop** mencakup lebar 768px ke atas (tablet dan desktop), dan perbedaan tablet dicatat tersendiri. Bagian **Mobile** mencakup lebar di bawah 768px. Titik pisah memakai breakpoint Tailwind `md` (768px) dan `xl` (1280px).

### Jenis animasi

| Kode | Jenis | Keterangan |
|---|---|---|
| **M** | Motion | Pustaka `motion` (`animate`, `stagger`, `motion.div`, `useSpring`) |
| **VT** | View Transitions | Lingkaran melebar memakai View Transitions API browser |
| **CSS** | CSS kustom | `@keyframes` dan transisi di `index.css` atau `index.html` |
| **TW** | Tailwind | Utilitas `animate-in`, `animate-spin`, `animate-pulse`, dan `transition-*` |
| **-** | Tanpa animasi | Muncul atau berubah langsung |

### Aturan yang berlaku di semua layar

- **Kurangi gerakan (`prefers-reduced-motion`)**: animasi Motion dan View Transitions dilewati, durasi transisi CSS dibuat hampir nol, dan kilau skeleton disembunyikan. Pengecualian: ikon spinner kecil (`animate-spin`) tetap berputar agar indikator loading tidak tampak macet.
- **Hover**: efek hover (`hover:*`) hanya berlaku pada perangkat dengan penunjuk mouse. Di layar sentuh, efek ini praktis tidak terlihat.
- **Pustaka**: animasi JavaScript memakai `motion`. GSAP **tidak** dipakai.

---

## 1. Animasi dan komponen bersama

Bagian ini menjelaskan satu kali semua komponen yang dipakai ulang di banyak layar. Bagian Desktop dan Mobile di bawah hanya merujuknya.

### 1.1 Animasi global

| Animasi | Jenis | Perilaku | File |
|---|---|---|---|
| **Layar pembuka** | CSS | Logo bersih tanpa cincin putar disertai animasi **teks shimmer** (`sp-text-shimmer`, 1,3 detik) pada judul dan subjudul. **Hanya aktif pada pemuatan awal sebelum layar login muncul** (`hasAuthSessionHint` tidak aktif). Bila pengguna sudah memiliki sesi login, `#app-splash` disembunyikan otomatis via `data-skip-splash="1"` saat boot sehingga reload halaman (`F5`) langsung menampilkan header + `AppShellSkeleton` / `PageSkeleton` shimmer. Bila pemuatan pra-login lebih dari 12 detik, muncul petunjuk muat ulang. | `index.html`, `main.tsx` |
| **Refresh & Muat Ulang Pasca-Login** | CSS | Menekan tombol **Refresh** (Navbar/Mobile) atau me-reload browser saat sudah login tetap menampilkan header dan merender **skeleton shimmer halaman penuh (`PageSkeleton`)** sampai penyegaran data selesai, tanpa memunculkan layar pembuka penuh (`#app-splash`) ataupun backdrop gelap. | `App.tsx`, `InventoryContext.tsx`, `AuthContext.tsx`, `common/Skeleton.tsx` |
| **Pindah halaman** | M | *Overslide* terarah mengikuti urutan menu utama (`Home` → `Catalog` → `Bag Check` → `Reports & Activity` → `Settings`) **khusus pada isi menu di dalam `<main>`** (`TabSlideView`), sementara **sidebar, header (`Navbar`), footer (`relative z-10`), dan `MobileBottomNav` tetap diam** (animasi *notch*/pill tetap hidup). Halaman baru meluncur di atas (`zIndex: 2`, `opacity: 0.92 → 1`) sementara halaman lama bergeser tipis (`±22%` arah berlawanan) dan meredup (`opacity: 1 → 0.55 → 0`) di bawah (`zIndex: 1`), durasi **320 ms**, easing `cubic-bezier(0.32, 0.72, 0, 1)`. Dilewati bila kurangi gerakan aktif atau halaman yang sama diklik ulang. | `common/TabSlideView.tsx`, `App.tsx`, `utils/pageTransition.ts`, `AppSidebar.tsx`, `MobileBottomNav.tsx` |
| **Ganti tema** | VT | Lingkaran melebar (*circle reveal*) dari opsi tema yang diklik, durasi 950 ms. Dilewati bila tampilan tidak berubah (mis. Terang ke Sistem saat perangkat memang terang). | `context/ThemeContext.tsx`, `ThemeSelector.tsx` |
| **Masuk halaman** | M | Digantikan `TabSlideView` di `<main>` agar pindah menu utama tidak menumpuk dengan fade naik; komponen `PageEnter` tetap tersedia bila diperlukan di tempat lain. | `common/PageEnter.tsx`, `common/TabSlideView.tsx`, `App.tsx` |
| **Highlight tab bergeser** | M | Semua tombol pindah tab memakai satu highlight bersama. Saat tab lain diklik, highlight meluncur dan melebar ke tab itu dengan spring (kekakuan 380, redaman 34), bukan tiap tombol berganti warna sendiri. Dua bentuk: latar pill dan garis bawah. Kurangi gerakan: highlight langsung pindah. | `common/SlidingTabs.tsx` |
| **Geser konten antar-tab** | M | *Overslide* terarah mengikuti urutan tab: konten baru meluncur penuh di atas (`zIndex: 2`, `opacity: 0.92 → 1`), sedangkan konten lama bergeser tipis (`±22%` arah berlawanan) dan meredup (`opacity: 1 → 0.55 → 0`) di bawah (`zIndex: 1`), durasi **0,32 detik**, easing `cubic-bezier(0.32, 0.72, 0, 1)`. Layar `< 768px` bergeser selebar layar, layar lebar lebih pendek. `center` mengembalikan `zIndex: 'auto'` dan `x: 0` agar modal/dropdown tidak terperangkap. Render pertama tanpa animasi. Kurangi gerakan: konten langsung berganti. | `common/TabSlideView.tsx` |
| **Validasi formulir global** | CSS | Memblokir tooltip bawaan browser (`invalid` capture); kolom valid ditandai `[data-field-valid="true"]` (ring emerald), sedangkan kolom kosong/invalid saat submit ditandai `[data-field-invalid="true"]` (ring rose) dan digetarkan horizontal (`ui-field-shake`, 420 ms) lalu fokus otomatis ke kolom pertama yang bermasalah. | `utils/formValidation.ts`, `index.css` |
| **Skeleton shimmer** | CSS | Kerangka abu dengan kilau bergerak (1,4 detik, berulang) serta sudut dalam konsentris (`.ui-skeleton-nested`). Dipakai saat memuat awal, refresh data, dan reload pasca-login. | `index.css` (`.ui-skeleton`), `common/Skeleton.tsx` |
| **Koordinasi animasi** | CSS | Atribut `data-page-reveal` di `<html>` (dikelola timer `320 ms` di `pageTransition.ts`) menunda animasi Motion (`PAGE_REVEAL_DELAY_S = 0,14 s`, `CountUp` `0,22 s`) selama *overslide* berjalan. Kelas `anim-busy` mematikan transisi CSS sementara animasi Motion berjalan. | `index.css`, `utils/pageTransition.ts` |

### 1.2 Komponen bersama dan animasinya

| Komponen | Fungsi | Animasi | File |
|---|---|---|---|
| `Button` & `IconButton` | Tombol aksi kapsul terpadu (14 varian `Button`, 8 varian `IconButton` wajib `aria-label`, desktop & mobile konsisten) + tombol `<button>` mentah Tahap 3 (22 tombol aksi: ikon/pill/badge di `Navbar`, `DataSyncStatus`, `FormControls`, `ScannerCameraControls`, `MobileInputScanSheet`, `CatalogBrowseCategoriesTab`, `ProductSummaryTable`, `BoxContentModal`, `BatchLabelPrintModal`, `SnLabelPrintModal`) | Transisi `transition duration-150`; efek tekan *Soft Press* saat aktif (`enabled:active:shadow-press-solid` untuk solid, `enabled:active:shadow-soft-pressed` untuk outline/soft/netral/ghost/ikon/badge; `link`, tab, segmen, baris, tautan teks, dan tombol tengah Input & Scan `active:scale-95` dikecualikan; nonaktif/`loading` tidak bereaksi); hover khusus pointer mouse; spinner `Loader2` `animate-spin` (TW) saat `loading` tetap berputar di mode kurangi gerakan | `common/Button.tsx` + 10 berkas tombol mentah |
| `Skeleton` | Blok kerangka konsentris | Shimmer (CSS) | `common/Skeleton.tsx` |
| `PageSkeleton` | Kerangka halaman penuh (hero banner, 4 kartu KPI, 2 panel konten besar) saat muat awal, pemuatan chunk layar lazy (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), maupun klik **Refresh** dengan header tetap tampil | Shimmer (CSS) | `common/Skeleton.tsx`, `App.tsx` |
| `AppShellSkeleton` | Kerangka header dan konten halaman saat sesi login diperiksa ulang setelah reload browser | Shimmer (CSS) | `common/Skeleton.tsx` |
| `ModalSkeleton` | Overlay dan kartu kerangka konsentris (`rounded-3xl`) untuk modal dan sheet yang dimuat lazy (`StockInputModal`, `StockInOutModal`, `MobileInputScanSheet`, dll.) | Shimmer (CSS) | `common/Skeleton.tsx`, `App.tsx` |
| `SlidingTabsTrack` + `SlidingTab` | Dasar semua tombol pindah tab: satu highlight (`layoutId`) yang bergeser ke tab aktif. Varian `pill` dan `underline`, plus navigasi panah keyboard (`ArrowLeft`/`ArrowRight`/`Home`/`End`) & *roving `tabIndex`* pada `tablist` | Highlight meluncur dengan spring (M) | `common/SlidingTabs.tsx` |
| `Tabs` & `Segmented` | Komponen tab (`underline`, `role="tablist"`) & segmen (`pill`, `role="group"`) deklaratif bersama untuk modal, filter, dan panel di luar `PageHeroCard` (desktop & mobile). Mendukung slot ikon, jumlah, badge, `disabled`, dan lebar penuh | Highlight meluncur lewat `SlidingTabs` (M); perpindahan konten tetap instan tanpa menambah animasi baru | `common/Tabs.tsx` |
| `FormField` & `FormControls` | Pembungkus label + pesan galat inline (`aria-invalid` / `role="alert"`) dan kontrol input/select/textarea pill, termasuk **`PasswordInput`** (ikon mata `Eye`/`EyeOff` seragam tanpa pill border di seluruh 8 input kata sandi / token rahasia) | Transisi fokus single-border, toggle `aria-pressed` ikon mata, & getar invalid `ui-field-shake` (CSS) | `common/FormField.tsx`, `common/FormControls.tsx` |
| `Modal` (`base` / `nested`) | Dialog konsentris terpadu (`z-50` / `z-[60]`) dengan *Tab focus trap*, kunci gulir body, dan pengembalian fokus ke pemicu | Panel fade + membesar dari 95%, 200 ms (TW `animate-in fade-in zoom-in-95`) | `common/Modal.tsx` |
| `Checkbox`, `Radio`, & `Switch` | Kontrol pilihan boolean dan opsi eksklusif berbasis `<input>` HTML asli tersembunyi (`peer sr-only`, `Switch` dengan `role="switch"`). Mendukung label, deskripsi, `indeterminate` (pilih semua), ukuran `sm`/`md`, area sentuh minimal 44px di mobile (`min-h-[44px]` atau hit-target perluasan `-inset-3.5 sm:inset-0` untuk baris tabel padat), cincin fokus emerald/rose/blue, serta token warna *Slate Charcoal* | Transisi warna & geser thumb `Switch` (TW `transition-colors` / `transition-transform`, menghormati `prefers-reduced-motion`) | `common/Checkbox.tsx`, `common/Radio.tsx`, `common/Switch.tsx` |
| `PageHeroCard` | Kartu hero di puncak halaman dengan bayangan *Soft UI* (`shadow-soft`). Atas: eyebrow, judul, deskripsi, strip status `DataSyncStatus` (`hero`), tombol aksi (kanan atas). Bawah: baris tab bergaris bawah yang menempel di tepi kartu, posisinya sama di semua layar | - | `common/CardKit.tsx` |
| `DataSyncStatus` | Indikator status sinkronisasi data, jam terakhir refresh (WIB + usia relatif), dan jadwal otomatis 5 menit pada varian `hero`, `topbar` (`md+`), dan `dropdown` | Ikon `RefreshCw` `animate-spin` (TW) saat menyinkronkan + titik status `animate-pulse` (TW); menghormati `prefers-reduced-motion` | `common/DataSyncStatus.tsx` |
| `HeroTabsTrack` + `HeroTab` | Tab halaman (Laporan/Log, sub-tab Katalog, tampilan Checklist, menu Integrasi Tiket). Garis bawah emerald meluncur ke tab aktif | Garis bawah bergeser lewat `SlidingTabs` (M) | `common/CardKit.tsx` |
| `HeroSegmentedTrack` + `HeroSegmentedButton` | Filter berbentuk pill (rentang hari, periode laporan, jenis mutasi) berbasis token desain + `aria-pressed`. Dipasang lewat prop `filters`; di baris tab hero ukurannya otomatis lebih slim (tinggi tombol 28px) | Highlight pill bergeser lewat `SlidingTabs` (M) | `common/CardKit.tsx` |
| `BentoKpiTile` | Kartu KPI slim (±92px): ikon bulat di kiri, label + angka di kanannya, keterangan satu baris di bawah. Mendukung prop opsional `soft` (`false` bawaan; aktif di Home, Catalog, Bag Check, Reports & Activity) untuk efek *Soft UI* (`shadow-soft` / `shadow-soft-pressed`) | Angka berhitung (`CountUp`, M); hover naik 2px (TW) | `common/CardKit.tsx` |
| `TabSlideView` | Pembungkus konten sub-tab bergaya **overslide** searah urutan tab (margin negatif luar + padding dalam senilai `<main>` agar bayangan kartu tepi tidak terpotong kotak). Dipakai di Katalog, Laporan & Aktifitas, Checklist Tas, dan Integrasi Tiket | Overslide + parallax lama (±22% & meredup), 0,32 detik (M) | `common/TabSlideView.tsx` |
| `PageEnter` | Pembungkus konten halaman | Fade + naik 8px, 0,32 detik (M) | `common/PageEnter.tsx` |
| `Reveal` | Pembungkus kartu agar muncul saat di-scroll ke layar (sekali saja, default `amount: 0.2`, bisa diturunkan untuk kartu tinggi seperti `0.08–0.1` di grafik/daftar; saat ini dipakai di **Home/Dashboard**). Menyediakan konteks visibilitas untuk `CountUp` & `SegmentBar` tanpa dipakai pada baris tabel, daftar panjang, atau pembungkus modal `position: fixed` | Fade + naik 16px, 0,35 detik `easeOut` saat masuk viewport (`whileInView`, `once: true`, M); menunggu `data-page-reveal` (jeda 0,14 dtk bila pindah halaman via VT). Kurangi gerakan: langsung tampil | `common/Reveal.tsx` |
| `CountUp` | Angka berhitung naik/turun | Berhitung 1,1 detik, easeOut; mulai setelah jeda 0,2 detik (0,22 detik saat overslide; 0,1 detik saat dipicu `Reveal`). Di dalam `Reveal`, hitungan menunggu kartunya masuk layar. Saat nilai berubah, bergerak dari nilai yang sedang tampil (M) | `common/CountUp.tsx` |
| `CardHeader` | Label kecil di atas judul kartu | - | `common/CardKit.tsx` |
| `IconCircle` | Ikon dalam lingkaran | - | `common/CardKit.tsx` |
| `StatusPill` | Badge status berbentuk pill | - | `common/CardKit.tsx` |
| `SegmentBar` | Bar progres bersegmen dengan arsiran | Segmen terisi bertahap dari kiri (M). Di dalam `Reveal`, tiap segmen terisi menunggu kartunya masuk layar lalu memanjang (0,4 detik, jeda 0,15 + 0,03 dtk per segmen); di luar `Reveal` diatur oleh halaman yang memakainya | `common/CardKit.tsx` |
| `useStaggerIn` | Hook muncul bertahap untuk daftar (mendukung pengurutan visual `orderStaggerTargets` pada `MobileStaggeredGrid`) | Fade + naik, total sebaran maksimal 0,5 detik (M) | `hooks/useStaggerIn.ts` |
| `MobileStaggeredGrid` | Tata letak kartu staggered 2 kolom khusus layar mobile (`< 640px` / `< 768px`) dengan distribusi urutan baca kiri-ke-kanan pada dua kolom tinggi mandiri (`items-start`) tanpa pemotongan bayangan | Terkoordinasi dengan `useStaggerIn` / `Dashboard` agar kartu muncul bergelombang kiri-ke-kanan, atas-ke-bawah (M) | `common/MobileStaggeredGrid.tsx` |
| `AppSidebar` | Expanding Sidebar permanen Desktop/Tablet (`72px` ↔ `260px`, simpan di `localStorage`) dengan tooltip kustom hover & dua grup datar (`Navigasi Utama` dan `Alat Operasional`), serta Push Sidebar Mobile (`276px`) | Lebar sidebar transisi 240 ms (M), tooltip hover fade + geser 4px 120 ms (M, `AnimatePresence`), push mobile `translateX` 280 ms (M); menghormati `prefers-reduced-motion` | `AppSidebar.tsx` |
| `MobileBottomNav` | Bar navigasi bawah mobile (*floating notch*); otomatis *slide down* saat push sidebar terbuka & *slide up* saat tertutup | Lihat bagian B.1 | `MobileBottomNav.tsx` |
| `ThemeSelector` | Pemilih Terang / Gelap / Sistem | Highlight meluncur ke opsi yang dipilih (M); memicu lingkaran melebar (VT) | `ThemeSelector.tsx` |
| `ToastContainer` | Notifikasi pojok layar | Naik dari bawah 20px dalam 200 ms (TW `animate-in slide-in-from-bottom-5`); tanpa animasi keluar | `ToastContainer.tsx` |
| `ConfirmDeleteModal` | Dialog konfirmasi hapus | Tanpa animasi masuk; spinner kecil saat proses (TW) | `common/ConfirmDeleteModal.tsx` |

### 1.3 Penanda animasi pada elemen

| Atribut | Dipakai untuk | Animasi |
|---|---|---|
| `data-anim-card` | Kartu utama halaman (Home, ringkasan Catalog) | Fade, naik, sedikit membesar, muncul bertahap |
| `data-anim-item` | Baris tabel, item daftar, dan kartu produk di Catalog | Fade + naik, muncul bertahap |
| `data-anim-seg` | Segmen terisi pada `SegmentBar` | Memanjang dari kiri, bertahap |

---

## BAGIAN A - DESKTOP (lebar 768px ke atas)

### A.1 Kerangka aplikasi (muncul di semua layar)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Expanding Sidebar kiri** (`AppSidebar`, 768px ke atas) | Permanen di kiri (`260px` melebar / `72px` ikon-only, tersimpan di `localStorage`). Dua grup datar tanpa dropdown bersarang: **Navigasi Utama** (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings` — `Reports & Activity` tetap aktif untuk sub-tab `Period Report` maupun `Activity Log` dan mempertahankan sub-tab terakhir yang dibuka) dan **Alat Operasional** (`Batch QR Labels`, **`Print SN Labels`**, `Export Data`, `Mobile Access & PWA`), ditambah footer `ThemeSelector`, `DataSyncStatus` (`dropdown`), `Refresh`, & lencana versi | Transisi lebar 240 ms (M); hover mouse / fokus keyboard memunculkan **tooltip kustom** (`role="tooltip"`, fade + geser 4px 120 ms, M `AnimatePresence`, tidak terpotong gulir); klik halaman memicu **overslide** searah urutan menu (VT 320 ms) |
| **Header ringkas (sticky)** & **Skip-to-content** | Kartu solid (`z-30`) menempel rata dengan sisi kanan sidebar; menampilkan judul halaman aktif, **kolom cari global**, `DataSyncStatus` (`topbar`), tombol PWA, dan profil akun | Transisi warna 200 ms (TW) |
| **Kolom cari global** (768px ke atas) | Cari produk/SN/box/transaksi, dengan daftar hasil cepat | Tanpa animasi; daftar hasil muncul langsung (-) |
| **Status Sync & Refresh Cepat** (`md+`) | Tombol pill ringkas (`DataSyncStatus` varian `topbar`): ikon + jam refresh WIB (teks jam tampil mulai `lg`) yang memicu refresh tanpa meninggalkan halaman aktif | Ikon `RefreshCw` `animate-spin` (TW) saat menyinkronkan |
| **Tombol PWA** | Pasang aplikasi / status offline | Transisi hover (TW) |
| **Profil** | Avatar, nama, peran; dropdown profil khusus akun berisi info sesi, pemilih tema varian ringkas, kelola akun / matriks wewenang, dan keluar | Dropdown fade + turun 4px, 150 ms (TW). Memilih tema memicu **lingkaran tema** (VT 950 ms) |
| **Konten halaman** | Pembungkus tiap halaman di sisi kanan sidebar (tanpa `transform` agar modal `fixed` aman) | **Masuk halaman** fade + naik (M 0,32 detik) |
| **Footer** | Nama aplikasi, nomor versi, tautan Unduh Berkas Aplikasi (.ZIP), zona waktu WIB | Tautan berubah warna saat hover (TW) |
| **Toast** | Notifikasi | Naik dari bawah 200 ms (TW) |

Catatan **tablet (768 sampai 1279px)**: Expanding Sidebar bawaannya mulai dalam mode ringkas `72px` (ikon-only) dan bisa dilebarkan kapan saja ke `260px`. Sheet Input & Scan dibuka dari tombol tengah bar bawah yang hanya tampil di mobile (lihat B.1).

### A.2 Layar Login

| Komponen | Animasi |
|---|---|
| Kartu login (logo bulat, judul, form) | Masuk fade, naik 16px, dan membesar dari 98% ke 100%, 0,5 detik (M) |
| Kolom nama pengguna, `PasswordInput` (ikon mata), & input OTP 6 digit monospace | Transisi fokus (TW); toggle tampil/sembunyikan kata sandi tanpa pill border |
| Tombol **Kirim Kode** (jeda 60 detik) di sebelah kolom OTP | Spinner kecil berputar saat mengirim (TW); label hitung mundur `60 dtk → 0` |
| Banner info biru (antrean OTP), hijau (terkirim), & merah (galat) | Fade masuk (TW `animate-in fade-in`); transisi otomatis mengikuti polling status tiap 3 detik (maks ~66 detik) tanpa menggeser layout |
| Tombol Masuk (`LoginSubmitButton`) — mode `login` | State machine `idle → loading → error → idle` / `loading → success → collapse → fly → reveal → done` (easing `cubic-bezier(0.65, 0, 0.35, 1)`). `loading`: menyusut dari lebar penuh ke lingkaran `48×48px` (`350 ms`), spinner `800 ms/putaran`, tampil min. `600 ms`. `error`: melebar kembali dengan latar bahaya `"Gagal masuk"` (`1800 ms`). `success`: latar emerald, garis centang tergambar (`400 ms`, jeda `150 ms`), 12 sparkle metalik perak/emas (`900 ms`, token `--grad-sparkle-*` di `palette.ts`, di wrapper luar `pointer-events: none`), tahan total `1300 ms`. Seluruh layer ditumpuk `absolute inset-0 grid place-items-center` dengan `aria-label` dinamis. Mode `forgot` tetap memakai `Button` standar |
| Collapse, Logo Terbang & Circle Reveal (`LoginScreen`, `App.tsx`) | `collapse`: elemen Login mengecil & memudar bawah→atas ke pusat logo (`450 ms`, jeda `60 ms`, kartu di `250 ms`). `fly`: satu elemen logo `position: fixed` (`z-[90]`) membesar ke `1,15` (`180 ms`) lalu meluncur & mengecil (`80→36px`, padding `12→4px`, `650 ms`) ke logo **`AppSidebar`** (desktop `md+`) atau **`Navbar`** (mobile `< md`) yang ditandai `data-login-logo-target` (`visibility: hidden` sementara). `reveal`: aplikasi dibuka dengan `clip-path: circle(0 → 150vmax)` dari pusat logo tujuan (`750 ms`) dengan `inert` & `data-page-reveal` agar kartu Dashboard/`CountUp` menunggu, lalu `clip-path` dan `inert` dilepas. Fallback `prefers-reduced-motion: reduce`: tanpa sparkle/collapse/fly/reveal; spinner tetap berputar, centang tampil ±`400 ms` lalu langsung masuk. |
| Tautan "Lupa kata sandi" dan banner mode pemulihan WhatsApp | Garis bawah saat hover (TW); banner peringatan tanpa animasi (-) |

### A.3 Layar Home (`Dashboard.tsx`)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Kartu hero** (`PageHeroCard`) | Eyebrow bersih, judul display `h1`, deskripsi, pemilih rentang 7/14/30 hari, & aksi utama | Masuk di awal saat halaman dibuka (`data-anim-card`, M) |
| **Pemilih rentang hari** (7/14/30) | Segmen berbentuk pill (`HeroSegmentedTrack`) | Transisi warna saat berpindah (TW) |
| **Tombol Keluarkan Barang dan Cek Tas Lapangan** | Tombol pill | Transisi hover (TW) |
| **Kartu KPI x4** (`BentoKpiTile`) | Ikon bulat, angka besar di dalam `.ui-inset`, keterangan; baris tambahan total meter kabel | Muncul saat masuk layar via **`Reveal`** (`amount: 0.2`, fade + naik 16px, 0,35 detik, sekali saja, M; tanpa `data-anim-card`). Angka berhitung naik (`CountUp`, M) setelah kartunya terlihat. Hover: naik 2px (TW) |
| **Grafik tren masuk vs keluar** | Grafik area Recharts | Muncul saat di-scroll via **`Reveal`** (`amount: 0.1`, M; `lg:col-span-7` dipindah ke `Reveal`). Animasi bawaan Recharts **dimatikan**, jadi garis langsung tampil. Tooltip muncul saat hover |
| **Top-moving (daftar peringkat)** | Nama, jumlah, `SegmentBar` | Muncul saat di-scroll via **`Reveal`** (`amount: 0.08`, M; `lg:col-span-5` dipindah ke `Reveal`). Segmen bar terisi dari kiri setelah kartunya terlihat (M) |
| **Donut kategori** | Porsi stok per kategori, total di tengah | Muncul saat di-scroll via **`Reveal`** (`amount: 0.1`, M; `lg:col-span-5` dipindah ke `Reveal`). Animasi bawaan Recharts dimatikan |
| **Daftar barang keluar terbaru** | `CardHeader` + baris `.ui-inset` dengan kuantitas dalam lingkaran gelap | Muncul saat di-scroll via **`Reveal`** (`amount: 0.1`, M; `lg:col-span-7` dipindah ke `Reveal`). Hover baris (TW) |
| **Kartu peringatan kekurangan stok** | Muncul bila ada item kurang | Muncul saat di-scroll via **`Reveal`** (`amount: 0.1`, M; tanpa `data-anim-card`) |
| **Skeleton pemuatan awal** | Tampil sampai data pertama tiba | `PageSkeleton` shimmer (CSS) |

Tata letak (lg ke atas): KPI 4 kolom. Baris pertama grafik tren (7 kolom) dan top-moving (5 kolom). Baris kedua donut kategori (5 kolom) dan daftar aktivitas (7 kolom).

### A.4 Layar Catalog (`InventoryCatalog.tsx`)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Hero card terpadu** (`PageHeroCard`) | Eyebrow, judul display `h1`, deskripsi, pengalih 4 sub-tab (`HeroSegmentedTrack`), serta tombol aksi Impor Excel dan Input Stok Massal (sesuai izin) | Transisi hover tombol pill (TW) |
| **Kartu ringkasan stok x4** (`BentoKpiTile` `soft`: Semua, Aman, Menipis, Habis) | Gaya bento identik dengan Dashboard (`.glass` + `.ui-inset` + `IconCircle`); bisa diklik untuk memfilter | Masuk bertahap saat tab dibuka atau selesai loading (M). Angka berhitung (`CountUp`, M). *Soft UI*: `shadow-soft` timbul, `shadow-soft-pressed` saat ditekan (`:active`) atau filter aktif (`aria-pressed`), dengan cincin status aktif tetap dipertahankan. Hover naik 2px (TW `transition`) |
| **Toolbar filter** | Cari (pill), filter kategori dan status | Transisi fokus (TW) |
| **Toolbar tampilan** | Hanya menampilkan rentang data dan pemilih **Batch Tampil** (10/25/50/100 per halaman) plus pagination pill; pengalih mode Kartu/Daftar Ringkas telah dihapus agar seluruh sub-tab Katalog konsisten memakai **Tabel** | Transisi warna (TW). Jumlah baris tersimpan di browser (`fieldops_batch_*`) |
| **Tabel Produk** (`ProductSummaryTable.tsx`) | Mode tampilan satu-satunya pada tab **Products**. Grid 5 kolom desktop (`Nama Produk` + kategori, `Jumlah Total` + sub-info meter kabel, `Normal` klik-rincian, `Rusak` klik-rincian, `Aksi ⋮`); klik baris membuka dropdown 3 kartu kondisi; menu `⋮` (`Edit Produk`, `Pindahkan Produk`, `Hapus Produk` sesuai izin) | Baris muncul bertahap (M, `useStaggerIn`: naik 14px, 0,4 detik, total sebaran maksimal 0,5 detik). Menu `⋮` `rounded-3xl` fade + turun 150 ms (M, `AnimatePresence`, menghormati kurangi gerakan) |
| **Skeleton pemuatan** | 5 baris kerangka tabel konsisten (5 kolom desktop / 3 kolom mobile) | Shimmer (CSS) |
| **Layar Rincian Stok Produk** | Breadcrumb, 3 tab (Jumlah Total, Baru/Normal, Rusak), cari dan filter, daftar stok, drawer ubah kondisi / pindah unit / hapus | Transisi warna tab dan tombol (TW). Spinner saat memuat (TW). Tanpa stagger (-) |
| **Tab Categories** (`CatalogBrowseCategoriesTab.tsx`) | Tabel grid responsif tunggal untuk daftar kategori (6 kolom desktop: `Nama Kategori`, `Prefix ID`, `Produk`, `Total Stok`, `Status`, `Aksi`) dan produk dalam kategori (4 kolom desktop: `Produk`, `Mode & Kondisi`, `Stok Tersedia`, `Aksi`) | Baris muncul bertahap (M, `useStaggerIn`) + transisi hover/warna (TW) |
| **Tab Storage Boxes** (`CatalogBoxesTab.tsx`) | `CardHeader` + tabel grid responsif tunggal (4 kolom desktop: `Kode Box`, `Keterangan Lokasi`, `Item Aktif`, `Aksi`) | Baris muncul bertahap (M, `useStaggerIn`) + transisi hover (TW) |
| **Tab Manage & Settings** (`CatalogManageTab.tsx`) | Tabel grid berbingkai tunggal pada Kartu 01 (Produk & Aturan ID), Kartu 02 (Kategori & Anggota manual, kotak centang menyatu di kolom pertama), dan Kartu 03 (Storage Box) | Transisi hover/warna (TW). Spinner pada aksi impor/validasi (TW) |

### A.5 Layar Bag Check (`ChecklistView.tsx`)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Hero card terpadu** (`PageHeroCard`) | Eyebrow, judul display `h1`, deskripsi, pengalih segmen `Cek Isi Tas` · `Daftar Tas` · `Riwayat`, dan aksi `Buat Tas Baru` | Kartu masuk bertahap (M) & transisi segmen (TW) |
| **Kartu ringkasan bento x4** (`BentoKpiTile`) | Template Tas Kerja, Alat Dalam Tas Aktif, Alat Lengkap (Fase Aktif), dan Kendala / Riwayat Audit | Kartu masuk bertahap (M) & angka berhitung (`CountUp`, M) |
| **Panel isi tampilan aktif** | `.glass` + `CardHeader` + wadah dalam `.ui-inset` (pemilih tas, fase berangkat/pulang, daftar checklist, daftar tas, riwayat) | Masuk bertahap (M) & transisi status warna (TW) |

### A.6 Layar Reports & Activity (`ReportsAndActivityView.tsx`)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Hero card terpadu** (`PageHeroCard`) | Satu hero tunggal tanpa header ganda: judul dinamis mengikuti periode aktif (`Laporan Stok Mingguan/Bulanan/Tahunan/Menyeluruh Teknisi IT` / `Log Aktivitas Barang Masuk & Keluar`), segmen sub-tab `Period Report` · `Activity Log`, filter periode, dan tombol aksi kontekstual tab aktif | Transisi warna segmen & tombol pill (TW) |
| **Kartu ringkasan bento** (`BentoKpiTile`) | 4 kartu KPI periode di `Period Report` (`Keluar`, `Masuk`, `Menipis`, `Kosong`) & 3 kartu ringkasan di `Activity Log` (`Total`, `Keluar`, `Masuk`) | Kartu masuk bertahap (M) & angka berhitung (`CountUp`, M) |
| **Panel Period Report** | Verifikasi jam server, 5 produk teratas, matriks pergerakan dengan judul periode dinamis, dan blok pengesahan dalam `.glass` + `CardHeader` + `.ui-inset` | Masuk bertahap (M) & transisi hover (TW) |
| **Modal cetak laporan A4** | Pratinjau cetak | Panel fade + membesar dari 95% (TW `animate-in fade-in zoom-in-95`) |
| **Filter & tabel Log Aktifitas** | Filter mutasi `HeroSegmentedTrack` di dalam `.glass` dan tabel ledger | Kartu masuk bertahap (M) & hover baris (TW) |
| **Modal detail transaksi** | Detail dan form koreksi audit | Panel fade + membesar dari 95% (TW) |

### A.7 Layar Settings (`SettingsHub.tsx`)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Bar navigasi atas dengan tombol kembali** | Kembali ke daftar modul | Transisi warna (TW) |
| **Strip kesehatan sistem** | Status cek koneksi | Spinner pada tombol periksa ulang (TW) |
| **Kartu 7 modul**: `System Check`, `Database`, `Cloudflare Tunnel`, `WhatsApp Alerts`, `Ticket Integration` *(berlabel `Integration Logs` baca-saja untuk Admin)*, `User Accounts`, `Security & Trash` *(pengaturan `SN Patterns` berada di tab **Catalog → Manage & Settings**)* | Grid 1 kolom (`< 768px`), 2 kolom (`768px`), dan 3 kolom (`1024px` ke atas) | Kartu muncul bertahap (`useStaggerIn` dengan jarak `y: 18px`) (M) + transisi hover (TW) |
| **Panel modul** (Database, Tunnel, Cek Sistem) | Form pengaturan | Spinner pada tombol simpan/periksa (TW) |
| **Manajemen pengguna**: daftar, matriks peran, persetujuan, log aktivitas | Tab dan tabel | Modal edit pengguna: fade + membesar dari 95% (TW). Baris kerangka log berdenyut saat memuat (TW `animate-pulse`) |
| **Integrasi Tiket** | Tab kunci API, simulasi, log, dokumen | Spinner pada aksi muat/simulasi (TW) |

### A.8 Modal dan overlay (desktop)

| Modal | Animasi masuk |
|---|---|
| Catat Barang Masuk (`StockInputModal`), Catat Barang Keluar (`StockInOutModal`) | Dimuat lazy (`React.lazy` + `ModalSkeleton`) di Katalog dan App; panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW `animate-in fade-in zoom-in-95`); spinner saat memuat data (TW) |
| Isi Box (`BoxContentModal`), Kelola Box (`BoxManagerModal`) | Panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW); form inline di Kelola Box fade (TW) |
| Roll Kabel (`CableRollsModal`), Impor Katalog (`CatalogImportModal`), Buat Produk Baru (`CatalogV2Manager`), Pola SN | Panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW); spinner pada aksi (TW) |
| Konfirmasi Hapus (`ConfirmDeleteModal`, `layer="nested"`) | Panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW); spinner saat proses (TW) |
| Pemulihan Data (`DataRestoreModal`), Go-Live (`GoLiveModal`), Detail Transaksi (`TransactionHistory`), Cetak Dokumen, Cetak Laporan, Cetak Label Massal | Kontrol layar (`.no-print`) memakai `ModalHeader`, `Segmented`, & `Checkbox` bersama dan SVG QR/ikon JSX murni; `@media print` menetralkan transform/overflow `.print-modal-panel` serta mempertahankan presisi A4 `210mm × 296mm` |
| Pengalih Peran (`UserRoleSwitcher`), Laporan Keamanan, WhatsApp (`WaConfigTab` opsi auth **Webhook JSON** & dropdown **Format Nomor Tujuan** `08`/`62`/`+62` per gateway + `WaLogsTab` status antrean ketik, alasan `DITAHAN`, & respons gateway), Edit Pengguna, Ubah/Pindah/Hapus Produk & Kategori (`CatalogV2Manager`) | Panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW); `ConfirmDeleteModal` bertumpuk memakai `layer="nested"` (`z-[60]`); uji koneksi/gateway menyegarkan tab Delivery Logs baik saat sukses maupun gagal |
| Unduh (`DownloadModal`), Mobile Access (`MobileAccessModal`), Kotak Sampah (`TrashModal`) | Panel fade + membesar dari 95%, 200 ms via `Modal` bersama (TW) |
| **`Print SN Labels` (`SnLabelPrintModal`)** | Selaras `BatchLabelPrintModal` (`max-w-6xl`, header gelap `ui-modal-header` + chip ukuran aktif + tombol `Cetak Sekarang (Ctrl+P)`, split `lg:col-span-4` kontrol & `lg:col-span-8` pratinjau vektor SVG, footer skala cetak). *Segmented control* memakai `SlidingTabs` berkontras tinggi (`bg-accent-solid-hover` + `text-on-solid`, ikon-teks sejajar); Mobile `< 1024px` memakai tab `Pilih SN` / `Pratinjau`; portal cetak terpisah (`@page` A4 grid / thermal mm) |
| Modal dan sheet yang dimuat lazy (`StockInputModal`, `StockInOutModal`, `MobileInputScanSheet`, `UserRoleSwitcher`, `SnLabelPrintModal`, dll.) | Selama chunk diunduh pertama kali tampil `ModalSkeleton` (`z-[60]`, shimmer CSS) |

---

## BAGIAN B - MOBILE (lebar di bawah 768px)

Komponen dan animasi yang sama dengan Desktop tetap berlaku kecuali disebutkan lain di sini. Perbedaan utama ada di navigasi dan tata letak.

### B.1 Kerangka aplikasi (muncul di semua layar)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Header** | Tombol logo + ikon menu pemicu Push Sidebar (`AppSidebar`), tombol cari, PWA, profil. Indikator `topbar` disembunyikan pada `< 768px`; status terakhir refresh tampil di `PageHeroCard` dan footer Push Sidebar | Transisi warna 200 ms (TW) |
| **Push Sidebar Mobile** (`AppSidebar`) | Panel kiri penuh tinggi (`276px`) berisi dua grup datar (`Navigasi Utama` & `Alat Operasional`), `ThemeSelector`, status terakhir refresh WIB, dan `Refresh`. Saat dibuka, mendorong bidang utama ke kanan beserta scrim klik-tutup | Panel & bidang utama bergeser serempak `translateX` 280 ms (M, `cubic-bezier(0.16, 1, 0.3, 1)`), lalu `transform` dibersihkan saat tertutup agar modal `fixed` aman; menghormati kurangi gerakan |
| **Tombol cari + panel cari** | Menggantikan kolom cari global; panel muncul di bawah header | Tanpa animasi (-) |
| **Bar navigasi bawah (floating notch)** (`MobileBottomNav`) | Melayang 12px dari tepi layar, sudut `rounded-2xl` dengan inset slot internal `12px` kiri/kanan dan mask notch `26px` agar lingkaran aktif `Home` (`44px`) tidak memotong sudut kiri bar pada `360px`–`393px`. 4 tab halaman (`Home`, `Catalog`, `Bag Check`, `Reports`) dengan **slot tengah = tombol Input & Scan**. Otomatis disembunyikan saat Push Sidebar terbuka | **Slide down** (`y: +128`, fade 0, 280 ms, M) saat Push Sidebar dibuka, dan **slide up** (`y: 0`, fade 1, 280 ms, M) saat ditutup; ditambah animasi notch di bawah |
| **Sheet Input & Scan** (`MobileInputScanSheet`) | Muncul dari bawah (bottom sheet) berisi pilihan input barang dan scan | Panel naik dari bawah layar dengan spring (kekakuan 380, redaman 36) dan turun lagi saat ditutup; latar buram fade 0,22 detik (M, `AnimatePresence`). Bisa ditarik ke bawah lewat handle untuk menutup (lepas lewat 100px atau cukup cepat). Pada lebar 640 sampai 767px tampil sebagai modal di tengah layar yang fade + membesar dari 95%. Kurangi gerakan: fade tanpa geser |
| **Footer** | Padding bawah ekstra agar tidak tertutup bar | - |
| **Toast** | Sama dengan desktop | Naik dari bawah 200 ms (TW) |

**Rincian `MobileBottomNav`:**

| Bagian | Animasi |
|---|---|
| Visibilitas saat Push Sidebar mobile buka/tutup | **Slide down** (`y: +128`, `opacity: 0`, `pointer-events: none`, 280 ms) saat sidebar terbuka; **slide up** (`y: 0`, `opacity: 1`, 280 ms) saat sidebar ditutup (M) |
| Lekukan (notch) di latar bar | Bergeser mengikuti tab aktif dengan spring (kekakuan 320, redaman 30) (M `useSpring`). Satu nilai yang sama menggerakkan lekukan dan lingkaran, jadi selalu sinkron |
| Lingkaran ikon aktif (naik di atas notch) | Posisi mengikuti spring yang sama; muncul/menghilang dengan skala dan opasitas (spring) (M) |
| Ikon di dalam lingkaran | Pop saat tab berganti: naik 6px, membesar dari 60% (spring) (M) |
| Ikon tab tidak aktif | Menghilang ke atas saat tab menjadi aktif, fade 300 ms (TW) |
| Nama menu | Hanya tampil pada tab aktif, di bawah notch; fade dan naik tipis 300 ms (TW). Tab tidak aktif hanya ikon, dengan `aria-label` berisi nama menu |
| Titik amber stok menipis (tab Catalog) | Tanpa animasi (-) |
| Tombol tengah Input & Scan (lingkaran emerald) | Mengecil sedikit saat ditekan (TW `active:scale-95`) |
| Klik tab | Memicu **overslide** searah urutan menu (VT 320 ms) |
| Kurangi gerakan | Lekukan, lingkaran, dan slide down/up langsung pindah tanpa animasi |

### B.2 Layar Login

Sama seperti A.2. Kartu login mengisi lebar layar dengan margin 16px. Pada tahap `fly`, logo terbang mendarat tepat ke logo di **`Navbar`** (`data-login-logo-target`, karena sidebar desktop disembunyikan pada `< 768px`), lalu circle reveal `750 ms` membuka aplikasi dari pusat logo header mobile tersebut. Baris kolom OTP 6 digit dan tombol **Kirim Kode** tetap sejajar horizontal dengan input numerik (`inputMode="numeric"`). Dialog **Ubah Nomor WhatsApp** pada **User Accounts** memakai `Modal` bertumpuk (`layer="nested"`).

### B.3 Layar Home

Animasi sama seperti A.3. Perbedaan tata letak:

- Kartu KPI x4 (`DashboardKpiCards`) memakai **`MobileStaggeredGrid` 2 kolom staggered** (`< 640px`) dengan tata letak tile vertikal ringkas (`BentoKpiTile`), sehingga tinggi kartu mengikuti konten (termasuk baris meter kabel & badge alert) tanpa ruang kosong; tiap kartu muncul saat masuk layar via `Reveal` (`amount: 0.2`) tanpa `data-anim-card`, diikuti hitungan `CountUp`.
- Grafik tren, top-moving, donut, dan aktivitas bertumpuk satu kolom agar grafik tetap lega dibaca; `amount` diturunkan (`0.08` pada top-moving dan `0.1` pada grafik/donut/aktivitas/peringatan defisit) agar kartu tinggi di layar 360px tetap muncul saat di-scroll.
- Kartu hero: pemilih rentang dan tombol aksi turun ke bawah teks.

### B.4 Layar Catalog

Animasi sama seperti A.4. Perbedaan:

- Kartu ringkasan stok x4 (`CatalogSummaryCards`) tampil **2 kolom staggered** (`MobileStaggeredGrid`).
- Seluruh 4 sub-tab (**Products**, **Categories**, **Storage Boxes**, dan **Manage & Settings**) memakai **Tabel sebagai mode tampilan satu-satunya** dengan **3 kolom pas layar tanpa gulir horizontal** (`< 768px`):
  - **Products**: `Produk`, `Total`, `Kondisi / Aksi` (`Normal X`/`Rusak Y` non-klik + tombol `⋮` ≥ `44px`).
  - **Categories**: daftar kategori (`Kategori` + prefix, `Produk / Stok` bertumpuk, `Status / Aksi` + panah buka) dan produk dalam kategori (`Produk` + ringkasan kondisi, `Stok`, `Aksi`).
  - **Storage Boxes**: `Box & Lokasi`, `Item`, `Aksi` (`Buka` ringkas + hapus).
  - **Manage & Settings** (Kartu 01/02/03): checkbox menyatu di kolom pertama (`Produk & Aturan` / `Kategori` / `Box & Lokasi`), angka stok/produk/item, dan tombol aksi ikon ringkas.
- Toolbar di atas tabel hanya menampilkan rentang jumlah data dan **Batch Tampil** (`10 / 25 / 50 / 100`).
- Menu `⋮` (`rounded-3xl`) menggunakan animasi fade + turun 150 ms (M, `AnimatePresence`) yang sama seperti desktop dan rata kanan agar tidak terpotong di tepi layar.
- Tombol aksi di header dan toolbar turun baris (wrap).
- Layar Rincian Stok Produk (`ProductStockDetailScreen.tsx`) menyesuaikan lebar layar; animasinya sama.

### B.5 Layar Bag Check

Animasi sama seperti A.5. Kartu ringkasan bento x4 tampil **2 kolom staggered** (`MobileStaggeredGrid`), sedangkan daftar item checklist dan bar submit tetap satu kolom. Tab halaman ini ada di bar bawah dengan nama **Bag Check**.

### B.6 Layar Reports & Activity

Animasi sama seperti A.6. Kartu KPI x4 dan 5 kartu *High Demand* pada **Reports** memakai **2 kolom staggered** (`MobileStaggeredGrid`), sedangkan 3 kartu KPI pada **Activity Logs** memakai bento staggered `1 + 2` (kartu pertama lebar penuh, 2 kartu di bawahnya berdampingan). Tabel pergerakan dan log bisa digeser ke samping. Tab halaman ini ada di bar bawah dengan nama **Reports**.

### B.7 Layar Settings

Animasi sama seperti A.7. **Settings tidak ada di bar bawah mobile**; aksesnya lewat Push Sidebar mobile (tombol logo). Strip kesehatan sistem (kartu status Developer) dan kartu 7 modul tampil dalam **1 kolom penuh** (`< 768px`) dengan teks judul `16px` semibold, deskripsi `14px` regular, serta tanpa pemotongan label; animasi muncul bertahap memakai `useStaggerIn`.

### B.8 Modal dan overlay (mobile)

Animasi masuk sama seperti A.8, dengan catatan:

- Sheet Input & Scan tampil dari bawah (bukan di tengah), naik dengan spring dan bisa ditarik ke bawah untuk menutup.
- Modal besar memenuhi lebar layar dengan margin kecil dan bisa digulir.

---

## 2. Yang sengaja tidak dianimasikan

- Daftar hasil pencarian global dan panel pencarian mobile.
- Pindah tab di modal dan panel (konten berganti langsung); geser konten hanya dipasang di tab halaman.
- Animasi bawaan grafik Recharts (dimatikan agar tidak berebut dengan animasi kartu).
- Animasi keluar toast, dialog konfirmasi, dan sebagian besar modal.
- Tabel besar di layar Settings dan Reports & Activity (tanpa stagger agar tidak lambat).

## 3. Panduan menambah animasi pada komponen baru

0. **Tombol pindah tab**: jangan buat sendiri. Tab halaman masuk ke prop `tabs` di `PageHeroCard` (pakai `HeroTabsTrack` + `HeroTab`), filter pill ke prop `filters`. Di luar hero pakai `SlidingTabsTrack` + `SlidingTab` supaya highlight-nya satu dan bergeser. Pilih `variant="underline"` untuk tab bergaris bawah. Warna highlight diatur lewat `highlightClassName`.

1. **Pakai `motion`**, bukan pustaka lain. Untuk animasi imperatif gunakan `animate` dan `stagger` dari `motion`; untuk deklaratif gunakan `motion.div` dari `motion/react`.
2. **Hormati kurangi gerakan**: cek `window.matchMedia('(prefers-reduced-motion: reduce)')` atau `useReducedMotion()`. Hook `useStaggerIn`, `CountUp`, dan `PageEnter` sudah melakukannya.
3. **Daftar yang muncul bertahap**: beri atribut `data-anim-item` pada elemen dan panggil `useStaggerIn(ref, '[data-anim-item]', [dependensi])`. Total sebaran dibatasi 0,5 detik.
4. **Angka yang berhitung**: pakai `<CountUp value={n} />`.
5. **Status loading**: pakai komponen `Skeleton` (halaman atau kartu), bukan spinner penuh halaman. Spinner kecil `animate-spin` hanya untuk tombol dan aksi.
6. **Hindari transform pada elemen induk** yang membungkus modal `position: fixed`; transform yang tersisa membuat modal tidak lagi menempel pada layar. Hapus properti inline setelah animasi selesai (lihat `useStaggerIn`).
7. **Hindari konflik dengan transisi CSS**: elemen yang dianimasikan Motion tidak boleh bergantung pada `transition-all` saat animasi berjalan. Gunakan atribut `data-anim-*` agar kelas `anim-busy` mematikan transisinya sementara.
8. **Sertakan perbedaan perangkat** pada dokumen ini saat menambah komponen baru.

## 4. Catatan dan batasan

- Animasi **overslide** pindah halaman dan **lingkaran melebar** ganti tema memakai View Transitions API. Di browser tanpa dukungan, halaman dan tema berganti langsung tanpa efek.
- Lekukan notch pada bar mobile digerakkan lewat spring Motion dan tidak bergantung pada CSS `@property`.
- Aturan CSS `label:has(...)` yang menggeser label di atas kolom pill memerlukan browser yang mendukung `:has()`.
- Dokumen ini disusun dari kode. Nilai durasi dan jarak yang tertulis berasal dari kode; tampilan nyata tetap perlu diverifikasi manual di perangkat.
