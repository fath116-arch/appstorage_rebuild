# Dokumentasi Komponen UI & Animasi - FieldOps IT

Dokumen ini mendata komponen UI yang ada di aplikasi dan animasi yang dipasang pada tiap komponen. Daftarnya dibagi menjadi **Desktop** dan **Mobile**, lalu dibagi lagi per layar. Disusun dari kode frontend v1.4 (setelah restyle). Untuk aturan desain umum lihat [`TEMA_DAN_DESAIN.md`](./TEMA_DAN_DESAIN.md), untuk penulisan teks lihat [`UX_WRITING.md`](./UX_WRITING.md).

---

## 0. Cara membaca dokumen ini

### Pembagian perangkat

| Istilah | Lebar layar | Ciri utama |
|---|---|---|
| **Mobile** | di bawah 768px | Bar navigasi bawah (floating notch), tombol cari di header, sheet Input & Scan dari bawah |
| **Tablet** | 768px sampai 1279px | Kolom cari global tampil di header; tab halaman **belum** tampil di header, akses halaman lewat menu aplikasi (tombol logo) |
| **Desktop** | 1280px ke atas | Tab halaman tampil di header (Dashboard, Katalog, Checklist Tas, Laporan & Aktifitas, Setting) |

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
| **Layar pembuka** | CSS | Logo dengan cincin berputar (1 detik per putaran). Tampil seketika sebelum React dimuat, ditutup dengan fade 0,45 detik setelah aplikasi siap (minimal tampil 0,8 detik). Bila lebih dari 12 detik, muncul petunjuk muat ulang. Kurangi gerakan: cincin berputar lebih pelan (2 detik), elemen lain statis. | `index.html`, `main.tsx` |
| **Pindah halaman** | VT | Lingkaran melebar dari titik tengah tombol navbar yang diklik, durasi 750 ms. Dilewati bila browser tidak mendukung, kurangi gerakan aktif, atau halaman yang sama diklik ulang. | `utils/pageTransition.ts`, `Navbar.tsx` |
| **Ganti tema** | VT | Lingkaran melebar dari opsi tema yang diklik, durasi 950 ms. Dilewati bila tampilan tidak berubah (mis. Terang ke Sistem saat perangkat memang terang). | `context/ThemeContext.tsx`, `ThemeSelector.tsx` |
| **Masuk halaman** | M | Konten halaman fade masuk dan naik 8px dalam 0,32 detik setiap tab berganti. Dilewati saat halaman datang lewat lingkaran melebar, agar tidak menumpuk. | `common/PageEnter.tsx`, `App.tsx` |
| **Skeleton shimmer** | CSS | Kerangka abu dengan kilau yang bergerak (1,4 detik, berulang). Dipakai saat memuat. | `index.css` (`.ui-skeleton`), `common/Skeleton.tsx` |
| **Koordinasi animasi** | CSS | Atribut `data-page-reveal` di `<html>` membuat animasi Motion menunggu lingkaran. Kelas `anim-busy` mematikan transisi CSS sementara animasi Motion berjalan. | `index.css`, `utils/pageTransition.ts` |

### 1.2 Komponen bersama dan animasinya

| Komponen | Fungsi | Animasi | File |
|---|---|---|---|
| `Skeleton` | Blok kerangka | Shimmer (CSS) | `common/Skeleton.tsx` |
| `PageSkeleton` | Kerangka halaman (judul, 4 tile, 2 kartu) | Shimmer (CSS) | `common/Skeleton.tsx` |
| `AppShellSkeleton` | Kerangka header dan halaman saat sesi login dicek | Shimmer (CSS) | `common/Skeleton.tsx` |
| `ModalSkeleton` | Overlay dan kartu kerangka untuk modal yang dimuat lazy | Shimmer (CSS) | `common/Skeleton.tsx` |
| `PageEnter` | Pembungkus konten halaman | Fade + naik 8px, 0,32 detik (M) | `common/PageEnter.tsx` |
| `CountUp` | Angka berhitung naik/turun | Berhitung 1,1 detik, easeOut; mulai setelah jeda 0,2 detik (0,4 detik saat lingkaran). Saat nilai berubah, bergerak dari nilai yang sedang tampil (M) | `common/CountUp.tsx` |
| `CardHeader` | Label kecil di atas judul kartu | - | `common/CardKit.tsx` |
| `IconCircle` | Ikon dalam lingkaran | - | `common/CardKit.tsx` |
| `StatusPill` | Badge status berbentuk pill | - | `common/CardKit.tsx` |
| `SegmentBar` | Bar progres bersegmen dengan arsiran | Segmen terisi bertahap dari kiri (M, diatur oleh halaman yang memakainya) | `common/CardKit.tsx` |
| `useStaggerIn` | Hook muncul bertahap untuk daftar | Fade + naik, total sebaran maksimal 0,5 detik (M) | `hooks/useStaggerIn.ts` |
| `MobileBottomNav` | Bar navigasi bawah mobile | Lihat bagian B.1 | `MobileBottomNav.tsx` |
| `ThemeSelector` | Pemilih Terang / Gelap / Sistem | Transisi warna tombol (TW); memicu lingkaran melebar (VT) | `ThemeSelector.tsx` |
| `ToastContainer` | Notifikasi pojok layar | Naik dari bawah 20px dalam 200 ms (TW `animate-in slide-in-from-bottom-5`); tanpa animasi keluar | `ToastContainer.tsx` |
| `ConfirmDeleteModal` | Dialog konfirmasi hapus | Tanpa animasi masuk; spinner kecil saat proses (TW) | `common/ConfirmDeleteModal.tsx` |

### 1.3 Penanda animasi pada elemen

| Atribut | Dipakai untuk | Animasi |
|---|---|---|
| `data-anim-card` | Kartu utama halaman (Dashboard, ringkasan Katalog) | Fade, naik, sedikit membesar, muncul bertahap |
| `data-anim-item` | Baris tabel, item daftar, dan kartu produk di Katalog | Fade + naik, muncul bertahap |
| `data-anim-seg` | Segmen terisi pada `SegmentBar` | Memanjang dari kiri, bertahap |

---

## BAGIAN A - DESKTOP (lebar 768px ke atas)

### A.1 Kerangka aplikasi (muncul di semua layar)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Header (sticky)** | Kartu putih, sudut bawah membulat, menempel di atas | Transisi warna 200 ms (TW) |
| **Tombol logo + menu aplikasi** | Membuka dropdown: Dashboard, Katalog Inventaris, Checklist Isi Tas Kerja, Laporan Pergerakan Mingguan, Log Aktifitas Masuk / Keluar, Setting Sistem, dan pemilih tema | Dropdown masuk fade + turun 8px, 200 ms (TW). Grup menu yang dibuka fade 150 ms (TW). `ThemeSelector` varian penuh ada di dalamnya |
| **Kolom cari global** (768px ke atas) | Cari produk/SN, dengan daftar hasil | Tanpa animasi; daftar hasil muncul langsung (-) |
| **Tab halaman** (1280px ke atas) | Dashboard, Katalog, Checklist Tas, Laporan & Aktifitas, Setting; berbentuk pill | Transisi warna dan latar saat hover atau aktif (TW). Klik memicu **lingkaran melebar** dari tab (VT 750 ms) |
| **Tombol Tools** | Dropdown alat harian (Mobile Access, Excel, Label, Unduh) | Dropdown fade + turun 4px, 150 ms (TW) |
| **Tombol PWA** | Pasang aplikasi / status offline | Transisi hover (TW) |
| **Profil** | Avatar, nama, peran; dropdown profil berisi pemilih tema varian ringkas dan keluar | Dropdown fade + turun 4px, 150 ms (TW). Memilih tema memicu **lingkaran tema** (VT 950 ms) |
| **Konten halaman** | Pembungkus tiap halaman | **Masuk halaman** fade + naik (M 0,32 detik) |
| **Footer** | Nama aplikasi, nomor versi, tautan Unduh Berkas Aplikasi (.ZIP), zona waktu WIB | Tautan berubah warna saat hover (TW) |
| **Toast** | Notifikasi | Naik dari bawah 200 ms (TW) |

Catatan **tablet (768 sampai 1279px)**: tab halaman belum tampil; pindah halaman lewat menu aplikasi. Animasi lingkaran melebar tetap berlaku untuk tautan di menu itu. Sheet Input & Scan dibuka dari tombol tengah bar bawah, yang hanya ada di mobile (lihat B.1).

### A.2 Layar Login

| Komponen | Animasi |
|---|---|
| Kartu login (logo bulat, judul, form) | Masuk fade, naik 16px, dan membesar dari 98% ke 100%, 0,5 detik (M) |
| Kolom nama pengguna dan kata sandi (pill) | Transisi fokus (TW) |
| Banner galat dan banner sukses | Fade masuk (TW `animate-in fade-in`) |
| Tombol Masuk (pill) | Transisi hover; spinner kecil berputar saat proses (TW) |
| Tautan "Lupa kata sandi" dan banner mode lupa kata sandi | Garis bawah saat hover (TW); banner info tanpa animasi (-) |

### A.3 Layar Dashboard

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Kartu hero** | Judul, deskripsi, indikator status | Masuk bertahap sebagai kartu pertama (M). Titik hijau di eyebrow berdenyut (TW `animate-pulse`) |
| **Pemilih rentang hari** (7/14/30) | Segmen berbentuk pill | Transisi warna saat berpindah (TW) |
| **Tombol Keluarkan Barang dan Cek Tas Lapangan** | Tombol pill | Transisi hover (TW) |
| **Kartu KPI x4** (Barang Masuk, Barang Keluar, Total Mutasi, Item Perlu Restock) | Ikon bulat, angka besar, keterangan; baris tambahan total meter kabel | Masuk bertahap: fade, naik 24px, membesar dari 98%; jeda 0,07 detik antar kartu, 0,6 detik per kartu (M). Angka berhitung naik (`CountUp`, M). Hover: naik 2px (TW) |
| **Grafik tren masuk vs keluar** | Grafik area Recharts | Kartu masuk bertahap (M). Animasi bawaan Recharts **dimatikan**, jadi garis langsung tampil. Tooltip muncul saat hover |
| **Top-moving (daftar peringkat)** | Nama, jumlah, `SegmentBar` | Kartu masuk bertahap (M). Segmen bar terisi satu per satu dari kiri, mulai 0,55 detik setelah kartu (M) |
| **Donut kategori** | Porsi stok per kategori, total di tengah | Kartu masuk bertahap (M). Animasi bawaan Recharts dimatikan |
| **Daftar barang keluar terbaru** | Baris dengan kuantitas dalam lingkaran gelap | Kartu masuk bertahap (M). Hover baris (TW) |
| **Kartu peringatan kekurangan stok** | Muncul bila ada item kurang | Masuk bertahap bersama kartu lain (M) |
| **Skeleton pemuatan awal** | Tampil sampai data pertama tiba | `PageSkeleton` shimmer (CSS) |

Tata letak (lg ke atas): KPI 4 kolom. Baris pertama grafik tren (7 kolom) dan top-moving (5 kolom). Baris kedua donut kategori (5 kolom) dan daftar aktivitas (7 kolom).

### A.4 Layar Katalog

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Kartu header** | Judul, deskripsi, tombol aksi Impor Excel / Spreadsheet dan Input Stok Kamera / Massal (sesuai izin) | Transisi hover tombol pill (TW) |
| **Sub-tab** (Produk, Jelajah Kategori, Storage Box, Kelola & Pengaturan) | Pill | Transisi warna (TW). Pindah sub-tab tanpa animasi konten (-) |
| **Kartu ringkasan stok x4** (Semua, Aman, Menipis, Habis) | Bisa diklik untuk memfilter | Masuk bertahap saat tab dibuka atau selesai loading, naik 18px, 0,5 detik (M). Angka berhitung (`CountUp`, M). Hover naik 2px dan cincin saat aktif (TW) |
| **Toolbar filter** | Cari (pill), filter kategori dan status | Transisi fokus (TW) |
| **Kontrol tampilan** | Pemilih mode **Kartu / Tabel Padat / Daftar Ringkas**, jumlah per halaman (10/25/50/100), pagination pill | Transisi warna (TW). Mode terakhir disimpan di browser |
| **Tampilan Tabel Padat** | Baris produk, klik membuka rincian | Baris muncul bertahap (M, `useStaggerIn`: naik 14px, 0,4 detik, total sebaran maksimal 0,5 detik) |
| **Tampilan Daftar Ringkas** | Item produk | Sama seperti tabel (M) |
| **Tampilan Kartu** | Kartu produk | Sama seperti tabel (M); kartu `glass` dengan transisi warna (TW) |
| **Skeleton pemuatan** | 5 baris kerangka | Shimmer (CSS) |
| **Layar Rincian Stok Produk** | Breadcrumb, 3 tab (Jumlah Total, Baru/Normal, Rusak), cari dan filter, daftar stok, drawer ubah kondisi / pindah unit / hapus | Transisi warna tab dan tombol (TW). Spinner saat memuat (TW). Tanpa stagger (-) |
| **Tab Jelajah Kategori** | Kategori, produk, tombol kondisi cepat | Transisi hover/warna (TW) |
| **Tab Storage Box** | Kartu box | Transisi hover pada kartu (TW) |
| **Tab Kelola & Pengaturan** | Kartu pengaturan produk, kategori, Storage Box, aturan SN; impor dan pemulihan | Transisi hover/warna (TW). Spinner pada aksi impor/validasi (TW) |

### A.5 Layar Checklist Tas

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Header banner** | Judul, ringkasan | Masuk halaman (M) |
| **Tiga tampilan**: Kelola Daftar Tas, Riwayat Pengecekan, Cek Isi Tas | Pemilih tampilan | Transisi warna (TW); pindah tampilan tanpa animasi konten (-) |
| **Pemilih tas aktif, catatan, pemilih fase** | Form dan segmen | Transisi fokus/warna (TW) |
| **Banner ringkasan status** | Hitungan item siap/kurang | Tanpa animasi (-) |
| **Daftar item checklist** | Item dengan kotak centang dan isian per item | Transisi warna dan fokus (TW) |
| **Bar submit** | Tombol simpan | Transisi hover (TW) |

### A.6 Layar Laporan & Aktifitas

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Strip header dan sub-tab** (Laporan Mingguan, Log Aktifitas) | Segmen dengan `role="tablist"` | Transisi warna (TW); pindah sub-tab tanpa animasi konten (-) |
| **Laporan Mingguan**: matriks KPI, panel barang paling banyak keluar, tabel pergerakan, blok pengesahan | Kartu dan tabel | Transisi hover (TW). Spinner pada tombol muat ulang (TW). Tanpa stagger (-) |
| **Modal cetak laporan A4** | Pratinjau cetak | Panel fade + membesar dari 95% (TW `animate-in fade-in zoom-in-95`) |
| **Log Aktifitas**: ringkasan, filter, tabel transaksi | Daftar mutasi | Transisi hover baris (TW) |
| **Modal detail transaksi** | Detail dan form koreksi audit | Panel fade + membesar dari 95% (TW) |

### A.7 Layar Setting

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Bar navigasi atas dengan tombol kembali** | Kembali ke daftar modul | Transisi warna (TW) |
| **Strip kesehatan sistem** | Status cek koneksi | Spinner pada tombol periksa ulang (TW) |
| **Kartu 8 modul**: Status & Cek Koneksi Sistem, Database MariaDB & Backup, Cloudflare Tunnel & Akses HP, Notifikasi WhatsApp Alert, Integrasi Tiket Eksternal, Akun Pengguna & Matriks Peran, Pengaturan Pola Serial Number, Laporan Audit Keamanan & Sampah | Grid 2 kolom (768px) dan 3 kolom (1024px ke atas) | Transisi hover (TW). Tanpa stagger (-) |
| **Panel modul** (Database, Tunnel, Cek Sistem) | Form pengaturan | Spinner pada tombol simpan/periksa (TW) |
| **Manajemen pengguna**: daftar, matriks peran, persetujuan, log aktivitas | Tab dan tabel | Modal edit pengguna: fade + membesar dari 95% (TW). Baris kerangka log berdenyut saat memuat (TW `animate-pulse`) |
| **Integrasi Tiket** | Tab kunci API, simulasi, log, dokumen | Spinner pada aksi muat/simulasi (TW) |

### A.8 Modal dan overlay (desktop)

| Modal | Animasi masuk |
|---|---|
| Catat Barang Masuk (`StockInputModal`) | Tanpa animasi masuk; spinner saat memuat data (TW) |
| Catat Barang Keluar (`StockInOutModal`) | Tanpa animasi masuk (-) |
| Isi Box (`BoxContentModal`), Kelola Box (`BoxManagerModal`) | Panel tanpa animasi; form inline di Kelola Box fade (TW) |
| Roll Kabel, Impor Katalog, Pola SN | Tanpa animasi masuk; spinner pada aksi (TW) |
| Konfirmasi Hapus | Tanpa animasi masuk; spinner saat proses (TW) |
| Unduh, Go-Live, Cetak Dokumen, Cetak Laporan, WhatsApp, Detail Transaksi, Edit Pengguna | Panel fade + membesar dari 95% (TW) |
| Mobile Access | Panel fade + membesar dari 95%, 150 ms (TW) |
| Pemulihan Data, Cetak Label Massal, Laporan Keamanan | Latar fade 200 ms (TW) |
| Pengalih Peran (`UserRoleSwitcher`) | Dropdown fade + membesar dari 95% (TW) |
| Modal yang dimuat lazy | Selama dimuat tampil `ModalSkeleton` (shimmer, CSS) |

---

## BAGIAN B - MOBILE (lebar di bawah 768px)

Komponen dan animasi yang sama dengan Desktop tetap berlaku kecuali disebutkan lain di sini. Perbedaan utama ada di navigasi dan tata letak.

### B.1 Kerangka aplikasi (muncul di semua layar)

| Komponen | Isi / fungsi | Animasi |
|---|---|---|
| **Header** | Tombol logo + menu aplikasi, Tools, profil. Teks "Tools" disembunyikan di bawah 640px | Dropdown sama dengan desktop (TW) |
| **Tombol cari + panel cari** | Menggantikan kolom cari global; panel muncul di bawah header | Tanpa animasi (-) |
| **Bar navigasi bawah (floating notch)** (`MobileBottomNav`) | Melayang 12px dari tepi layar, kapsul besar. 4 tab halaman (Dashboard, Katalog, Cek Tas, Laporan) dengan **slot tengah = tombol Input & Scan** | Lihat rincian di bawah |
| **Sheet Input & Scan** (`MobileInputScanSheet`) | Muncul dari bawah (bottom sheet) berisi pilihan input barang dan scan | Panel naik dari bawah 20px, 200 ms (TW `animate-in slide-in-from-bottom-5`). Latar buram tanpa fade. Pada lebar 640 sampai 767px sheet tampil sebagai modal di tengah layar |
| **Footer** | Padding bawah ekstra agar tidak tertutup bar | - |
| **Toast** | Sama dengan desktop | Naik dari bawah 200 ms (TW) |

**Rincian `MobileBottomNav`:**

| Bagian | Animasi |
|---|---|
| Lekukan (notch) di latar bar | Bergeser mengikuti tab aktif dengan spring (kekakuan 320, redaman 30) (M `useSpring`). Satu nilai yang sama menggerakkan lekukan dan lingkaran, jadi selalu sinkron |
| Lingkaran ikon aktif (naik di atas notch) | Posisi mengikuti spring yang sama; muncul/menghilang dengan skala dan opasitas (spring) (M) |
| Ikon di dalam lingkaran | Pop saat tab berganti: naik 6px, membesar dari 60% (spring) (M) |
| Ikon tab tidak aktif | Menghilang ke atas saat tab menjadi aktif, fade 300 ms (TW) |
| Nama menu | Hanya tampil pada tab aktif, di bawah notch; fade dan naik tipis 300 ms (TW). Tab tidak aktif hanya ikon, dengan `aria-label` berisi nama menu |
| Titik amber stok menipis (tab Katalog) | Tanpa animasi (-) |
| Tombol tengah Input & Scan (lingkaran emerald) | Mengecil sedikit saat ditekan (TW `active:scale-95`) |
| Klik tab | Memicu **lingkaran melebar** dari tab yang ditekan (VT 750 ms) |
| Kurangi gerakan | Lekukan dan lingkaran langsung pindah tanpa spring |

### B.2 Layar Login

Sama seperti A.2. Kartu login mengisi lebar layar dengan margin 16px.

### B.3 Layar Dashboard

Animasi sama seperti A.3. Perbedaan tata letak:

- Kartu KPI bertumpuk 1 kolom (2 kolom mulai 640px).
- Grafik tren, top-moving, donut, dan aktivitas bertumpuk satu kolom.
- Kartu hero: pemilih rentang dan tombol aksi turun ke bawah teks.
- Semua kartu dianimasikan saat halaman dibuka dalam urutan susunan dokumen, termasuk yang masih di bawah layar.

### B.4 Layar Katalog

Animasi sama seperti A.4. Perbedaan:

- Kartu ringkasan stok tampil 2 kolom.
- Mode tampilan bawaan **Kartu**. **Tabel Padat** bisa digeser ke samping.
- Tombol aksi di header dan toolbar turun baris (wrap).
- Layar Rincian Stok Produk menyesuaikan lebar layar; animasinya sama.

### B.5 Layar Checklist Tas

Animasi sama seperti A.5. Daftar item dan bar submit tampil satu kolom. Tab halaman ini ada di bar bawah dengan nama **Cek Tas**.

### B.6 Layar Laporan & Aktifitas

Animasi sama seperti A.6. Tabel pergerakan dan log bisa digeser ke samping. Tab halaman ini ada di bar bawah dengan nama **Laporan**.

### B.7 Layar Setting

Animasi sama seperti A.7. **Setting tidak ada di bar bawah mobile**; aksesnya lewat menu aplikasi (tombol logo). Kartu 8 modul tampil satu kolom (2 kolom mulai 768px).

### B.8 Modal dan overlay (mobile)

Animasi masuk sama seperti A.8, dengan catatan:

- Sheet Input & Scan tampil dari bawah (bukan di tengah).
- Modal besar memenuhi lebar layar dengan margin kecil dan bisa digulir.

---

## 2. Yang sengaja tidak dianimasikan

- Daftar hasil pencarian global dan panel pencarian mobile.
- Pindah sub-tab di Katalog, Laporan & Aktifitas, dan Checklist Tas (konten berganti langsung).
- Animasi bawaan grafik Recharts (dimatikan agar tidak berebut dengan animasi kartu).
- Animasi keluar toast, dialog konfirmasi, dan sebagian besar modal.
- Tabel besar di layar Setting dan Laporan (tanpa stagger agar tidak lambat).

## 3. Panduan menambah animasi pada komponen baru

1. **Pakai `motion`**, bukan pustaka lain. Untuk animasi imperatif gunakan `animate` dan `stagger` dari `motion`; untuk deklaratif gunakan `motion.div` dari `motion/react`.
2. **Hormati kurangi gerakan**: cek `window.matchMedia('(prefers-reduced-motion: reduce)')` atau `useReducedMotion()`. Hook `useStaggerIn`, `CountUp`, dan `PageEnter` sudah melakukannya.
3. **Daftar yang muncul bertahap**: beri atribut `data-anim-item` pada elemen dan panggil `useStaggerIn(ref, '[data-anim-item]', [dependensi])`. Total sebaran dibatasi 0,5 detik.
4. **Angka yang berhitung**: pakai `<CountUp value={n} />`.
5. **Status loading**: pakai komponen `Skeleton` (halaman atau kartu), bukan spinner penuh halaman. Spinner kecil `animate-spin` hanya untuk tombol dan aksi.
6. **Hindari transform pada elemen induk** yang membungkus modal `position: fixed`; transform yang tersisa membuat modal tidak lagi menempel pada layar. Hapus properti inline setelah animasi selesai (lihat `useStaggerIn`).
7. **Hindari konflik dengan transisi CSS**: elemen yang dianimasikan Motion tidak boleh bergantung pada `transition-all` saat animasi berjalan. Gunakan atribut `data-anim-*` agar kelas `anim-busy` mematikan transisinya sementara.
8. **Sertakan perbedaan perangkat** pada dokumen ini saat menambah komponen baru.

## 4. Catatan dan batasan

- Animasi lingkaran melebar (pindah halaman dan ganti tema) memakai View Transitions API. Di browser tanpa dukungan, halaman dan tema berganti langsung tanpa efek.
- Lekukan notch pada bar mobile digerakkan lewat spring Motion dan tidak bergantung pada CSS `@property`.
- Aturan CSS `label:has(...)` yang menggeser label di atas kolom pill memerlukan browser yang mendukung `:has()`.
- Dokumen ini disusun dari kode. Nilai durasi dan jarak yang tertulis berasal dari kode; tampilan nyata tetap perlu diverifikasi manual di perangkat.
