# Panduan Perbaikan Hasil Lighthouse: FieldOps IT

Disusun 5 Des 2026 dari laporan Lighthouse 13.6.0 (desktop, layar login https://apps.f4th.my.id/). Dokumen ini ditulis agar bisa langsung diberikan ke AI agent pengembang.

## 1. Cara memakai dokumen ini

- Kerjakan tugas berurutan: T1, T2, dan seterusnya. Setelah tiap tugas jalankan `npm run lint` dan `npm run build`. Keduanya harus lulus sebelum lanjut.
- Nomor baris di bawah adalah perkiraan dari salinan kode v1.4.0. Cari berdasarkan potongan kode, bukan nomor baris.
- Bila kode sebenarnya tidak cocok dengan deskripsi, berhenti pada tugas itu dan laporkan. Jangan menebak.
- Bila memakai git, buat satu commit per tugas.

## 2. Konteks proyek

- Frontend React 19 + Vite 8 ada di `frontend/` (termasuk `frontend/vite.config.ts` dan `frontend/index.html`). Backend Express 5 ada di `backend/src/server.ts`.
- Skrip: `npm run build` (sama dengan `vite build --outDir dist frontend`, hasil di `frontend/dist`), `npm start` (produksi, `NODE_ENV=production`), `npm run dev` (mode dev dengan middleware Vite), `npm run lint` (sama dengan `tsc --noEmit`).
- Situs live sudah berjalan dalam mode produksi lewat Cloudflare Tunnel di PC Windows (Git Bash, folder `/d/appstorage_rebuild`). Laporan di bawah diambil dari mode produksi.
- Baca dan patuhi `AGENTS.md`, `docs/TEMA_DAN_DESAIN.md`, `docs/UX_WRITING.md`, dan `docs/UI_ANIMASI.md`.

## 3. Kondisi awal dan target

| Kategori | Skor awal | Target |
| --- | --- | --- |
| Performa | 94 | 97 atau lebih |
| Aksesibilitas | 97 | 100 |
| Praktik Terbaik | 96 | 96 (100 bila T6 dikerjakan) |
| SEO | 100 | tetap 100 |
| Agentic | 100 | tetap 100 |

Metrik awal: FCP 0,4 dtk, LCP 1,2 dtk, TBT 100 md, CLS 0, Speed Index 1,7 dtk. Total transfer 804 KiB (13 permintaan). Bundel entri `assets/index-*.js` berukuran 725 KB ditransfer (2,6 MB asli) dan 73,7% isinya tidak terpakai di layar login.

Target bundel (indikatif, ukur lalu laporkan): bundel entri di bawah 300 KB ditransfer, dan `exceljs`, `recharts`, `@zxing` tidak diunduh di layar login.

## 4. Aturan yang tidak boleh dilanggar

- Patuhi invarian `AGENTS.md`: tidak ada secret yang di-hardcode, jangan sentuh hashing PBKDF2, ekspor tetap lewat `sanitizeFormulaInput()`, aturan tema gelap (`bg-slate-900` / `bg-slate-950`), dan transaksi mutasi stok tetap atomik.
- Jangan mengubah perilaku fitur. Perubahan hanya pada cara pemuatan, markup, dan konfigurasi.
- Teks UI tetap sesuai `UX_WRITING.md` (bahasa Indonesia, menyapa dengan Anda). Jangan menambah teks baru kecuali disebut.
- Hormati `prefers-reduced-motion` dan jangan menambah animasi.
- Jangan mempublikasikan source map. Jangan menambah dependensi baru kecuali disebut.
- Setelah selesai, perbarui `CHANGELOG.md` dan `docs/CHANGELOG.md`. Perbarui `docs/UI_ANIMASI.md` bila ada skeleton atau pemuatan baru yang terlihat pengguna.

## 5. Ringkasan tugas

| ID | Tugas | File utama | Dampak | Usaha |
| --- | --- | --- | --- | --- |
| T1 | Tambah landmark main di layar login | `LoginScreen.tsx` | Aksesibilitas 97 ke 100 | Kecil |
| T2 | Pecah bundel (lazy-load) | `App.tsx`, `Navbar.tsx` | Terbesar: JS tak terpakai, LCP, JS lama | Sedang |
| T3 | Font tidak memblokir render | `frontend/index.html` | sekitar 200 md | Kecil |
| T4 | Logo versi kecil | `public/`, 5 komponen | 15 KiB | Kecil |
| T5 | Cache berkas statis | `backend/src/server.ts` | 11 KiB | Kecil |
| T6 | Hilangkan error 401 di konsol (opsional) | `routes/auth.ts` | Praktik Terbaik | Kecil, berisiko |
| T7 | Rapikan konfigurasi PWA dan build | `vite.config.ts` | Pendukung | Kecil |
| T8 | Perbaiki Dockerfile (opsional) | `Dockerfile` | Docker bisa dibuild | Kecil |

## 6. Rincian tugas

### T1. Landmark main di layar login

**Masalah.** Audit `landmark-one-main` gagal: layar login tidak punya elemen `<main>`. Aplikasi utama sudah punya (`App.tsx` sekitar baris 107).

**Perubahan.** Di `frontend/src/components/LoginScreen.tsx`, ubah elemen akar pada `return` (sekitar baris 111) dari `div` menjadi `main`, termasuk tag penutupnya di akhir komponen. Jangan mengubah kelas.

```tsx
<main id='main-content' className='(kelas yang sama seperti div sebelumnya)'>
  <motion.div ...> ... </motion.div>
</main>
```

**Selesai bila.** Lighthouse tidak lagi menampilkan `landmark-one-main`, dan layar login tampil sama seperti sebelumnya. Hanya ada satu `<main>` per tampilan.

### T2. Pecah bundel (lazy-load)

**Masalah.** Semua layar utama, modal stok, dan pustaka berat (`recharts`, `exceljs`, `@zxing`) masuk ke satu bundel entri, padahal layar login hanya butuh sebagian kecil. Efeknya: JS tak terpakai 521 KiB, JS versi lama 22 KiB, dan LCP tertahan eksekusi JS.

**T2a. `exceljs` hanya dimuat saat ekspor.** Di `frontend/src/components/Navbar.tsx` hapus impor statis `import { exportProductsToExcel } from '../utils/excelExporter'` (sekitar baris 34). Pada fungsi yang memanggilnya (sekitar baris 270), jadikan `async` dan impor saat dipakai. Pertahankan penanganan galat yang sudah ada.

```ts
const { exportProductsToExcel } = await import('../utils/excelExporter');
exportProductsToExcel(products);
```

Lakukan hal yang sama untuk `exportWeeklyReportToExcel` di `components/TransactionHistory.tsx` dan `components/WeeklyReport.tsx` (impor di sekitar baris 27).

**T2b. Lazy-load layar dan modal di `App.tsx`.** Hapus impor statis `Dashboard`, `InventoryCatalog`, `StockInputModal`, `StockInOutModal`, dan `MobileInputScanSheet`. Tambahkan definisi `lazy` di dekat `lazy()` yang sudah ada (komponen memakai named export, jadi pakai pola `.then`):

```tsx
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const InventoryCatalog = lazy(() => import('./components/InventoryCatalog').then(m => ({ default: m.InventoryCatalog })));
const StockInputModal = lazy(() => import('./components/stock/StockInputModal').then(m => ({ default: m.StockInputModal })));
const StockInOutModal = lazy(() => import('./components/StockInOutModal').then(m => ({ default: m.StockInOutModal })));
const MobileInputScanSheet = lazy(() => import('./components/MobileInputScanSheet').then(m => ({ default: m.MobileInputScanSheet })));
```

Bungkus halaman dengan `Suspense` seperti `ChecklistView`:

```tsx
{activeTab === 'dashboard' && (
  <Suspense fallback={<TabLoadingFallback />}>
    <Dashboard onOpenStockIn={() => handleOpenStockIn()} onOpenStockOut={() => handleOpenStockOut()} />
  </Suspense>
)}
```

Lakukan hal yang sama untuk `InventoryCatalog` (props tidak berubah). Pasang modal hanya saat terbuka, seperti modal lain di file ini yang sudah lazy:

```tsx
{isStockInputOpen && (
  <Suspense fallback={<ModalSkeleton />}>
    <StockInputModal isOpen={isStockInputOpen} onClose={() => setIsStockInputOpen(false)} onSuccess={() => refreshData()} />
  </Suspense>
)}
```

Ulangi untuk `StockInOutModal` (pertahankan `initialItem` dan `onSuccessPrint`) dan `MobileInputScanSheet` (pertahankan seluruh props). Catatan: state internal modal akan reset saat ditutup. Itu sama dengan perilaku modal lain yang sudah dipasang bersyarat.

Opsional: muat Dashboard dan Katalog di latar belakang setelah login agar pindah tab terasa instan. Letakkan hook ini sebelum `return` awal (`isLoading` dan `!isAuthenticated`) agar aturan hooks terpenuhi.

```tsx
useEffect(() => {
  if (isAuthenticated) {
    void import('./components/Dashboard');
    void import('./components/InventoryCatalog');
  }
}, [isAuthenticated]);
```

**T2c. Periksa sisa impor statis berat.** Pastikan pustaka berikut tidak ikut ke bundel entri: `jszip` (hanya lewat `utils/projectDownloader.ts` dan `DownloadModal` yang sudah lazy), `@zxing/*` (lewat `utils/scannerUtils.ts`, seharusnya ikut keluar setelah T2b), `qrcode`, dan `recharts`. Impor ikon `lucide-react` harus bernama (bukan `import * as`). Jangan memakai opsi `manualChunks`: Vite 8 memakai bundler baru dan opsinya berbeda. Cukup andalkan `import()` dinamis.

**Selesai bila.**

- Setelah `npm run build`, `ls -lS frontend/dist/assets | head` menunjukkan bundel entri jauh lebih kecil, dengan chunk terpisah untuk `exceljs`, `recharts`, dan scanner.
- Di DevTools Network pada layar login, chunk `exceljs`, `recharts`, dan scanner tidak diunduh.
- Semua fitur tetap berfungsi (lihat daftar uji di bagian 7).

### T3. Font tidak memblokir render

**Masalah.** Stylesheet Google Fonts menunda render sekitar 200 md.

**Perubahan.** Di `frontend/index.html` (sekitar baris 22), pertahankan URL yang sudah ada, tambahkan `media='print'` dan `onload`, lalu sediakan cadangan `noscript`:

```html
<link rel="stylesheet" href="(URL Google Fonts yang sama)" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="(URL Google Fonts yang sama)"></noscript>
```

Jangan menghapus dua `preconnect` di atasnya. Jangka panjang boleh dipindah ke hosting sendiri lewat paket `@fontsource`, tetapi itu di luar tugas ini.

**Selesai bila.** Audit render-blocking tidak lagi menyebut `fonts.googleapis.com`, dan tidak ada lonjakan perubahan tata letak yang terlihat (CLS tetap 0).

### T4. Logo versi kecil

**Masalah.** `logo.webp` berukuran 500x500 piksel tetapi tampil 58x58 (membuang 15 KiB).

**Perubahan.**

1. Buat `frontend/public/logo-128.webp` ukuran 128x128, misalnya `magick frontend/public/logo.webp -resize 128x128 frontend/public/logo-128.webp`. Bila alat tidak tersedia, jangan menambah dependensi. Minta pengguna membuat berkasnya.
2. Ganti `/logo.webp` menjadi `/logo-128.webp` di: `frontend/index.html` (layar pembuka, sekitar baris 141), `LoginScreen.tsx` (sekitar baris 122), `Navbar.tsx` (sekitar baris 538), `UserRoleSwitcher.tsx` (sekitar baris 174), dan `App.tsx` (footer, sekitar baris 156).
3. Jangan ubah `PrintReportModal.tsx`: cetakan butuh resolusi penuh. Biarkan `logo.png` sebagai favicon.
4. Tambahkan `logo-128.webp` ke `includeAssets` di `vite.config.ts`.

**Selesai bila.** Audit penayangan gambar tidak lagi menandai logo, dan logo terlihat tajam di layar biasa maupun retina.

### T5. Cache berkas statis non-assets

**Masalah.** `logo.webp` hanya di-cache 4 jam. Berkas di `/assets/` sudah benar (immutable).

**Perubahan.** Di `backend/src/server.ts`, di dalam `setHeaders` pada `express.static`, tambahkan satu cabang setelah cabang `/assets/`. Jangan mengubah cabang yang ada dan jangan memakai `immutable` di sini karena nama berkasnya tidak memakai hash.

```ts
} else if (/\.(webp|png|svg|ico|woff2)$/i.test(filePath)) {
  res.setHeader('Cache-Control', 'public, max-age=2592000'); // 30 hari
}
```

Pastikan `index.html`, `sw.js`, `registerSW.js`, manifest, `build-meta.json`, dan `workbox-*.js` tetap `no-store`.

**Selesai bila.** `curl -sI https://apps.f4th.my.id/logo-128.webp` menampilkan `cache-control: public, max-age=2592000`. Bila nilainya tetap 4 jam, laporkan ke pengguna: kemungkinan pengaturan Browser Cache TTL di Cloudflare yang menimpa, dan itu hanya bisa diubah pengguna.

### T6. Error 401 di konsol (opsional)

**Masalah.** Sebelum login, `GET /api/auth/me` menjawab 401 sehingga Lighthouse mencatat error konsol. Perilaku ini wajar, jadi tugas ini hanya soal kebersihan.

**Perubahan (hanya bila aman).** `getMe()` di `frontend/src/services/api.ts` sudah menangani respons gagal dengan `{ success: false }`. Bila handler `/me` di `backend/src/routes/auth.ts` mengembalikan status 200 dengan `{ success: false }` saat tidak ada sesi, frontend tidak perlu berubah.

**Sebelum mengubah, wajib:** cari semua pemakai `getMe`, interceptor di `services/httpClient.ts`, dan logika sesi kedaluwarsa di `AuthContext.tsx` yang bergantung pada status 401. Bila ada yang bergantung, lewati T6 dan laporkan.

**Selesai bila.** Tidak ada error konsol di layar login, dan uji manual lolos: login berhasil, logout berhasil, dan sesi kedaluwarsa tetap mengembalikan pengguna ke layar login.

### T7. Rapikan konfigurasi PWA dan build

Di `frontend/vite.config.ts`:

```ts
// di dalam VitePWA({...})
devOptions: { enabled: false },

// di objek yang di-return defineConfig (sejajar dengan plugins dan server)
build: { target: 'es2022' },
```

- Hapus `maximumFileSizeToCacheInBytes` hanya bila setelah T2 semua berkas JS di `frontend/dist/assets` berukuran di bawah 2 MiB. Bila ada yang lebih besar, biarkan dan laporkan.
- Tambahkan `frontend/dev-dist/` ke `.gitignore` (isinya sisa Service Worker mode dev).
- Setelah T2, cek apakah angka audit JavaScript Versi Lama turun. Bila tidak, sisanya berasal dari pustaka pihak ketiga dan bisa diabaikan.

### T8. Dockerfile (opsional, jalur Docker sedang tidak dipakai)

`vite.config.ts` dan `index.html` ada di dalam `frontend/`, tetapi `Dockerfile` baris 14 menyalinnya dari root:

```dockerfile
COPY tsconfig.json vite.config.ts index.html ./
```

Periksa apakah root repo memiliki berkas itu. Bila tidak, ubah menjadi `COPY tsconfig.json ./` (`COPY frontend ./frontend` di atasnya sudah membawa keduanya). Periksa juga baris `COPY src ./src` di tahap runner: hapus bila folder `src` di root tidak ada. Uji dengan `docker build`.

### Tidak dikerjakan

- Source map publik. Menampilkan kode sumber ke internet, jadi peringatan Lighthouse soal ini diabaikan. Audit biasanya hilang sendiri setelah T2 mengecilkan bundel.
- Beacon Cloudflare Web Analytics (cache pendek dan JS lama dari pihak ketiga). Hanya bisa dimatikan pengguna di dasbor Cloudflare.
- CSS aplikasi sebesar 22 KB yang ditandai memblokir render. Ini wajar dan dibiarkan.

## 7. Verifikasi

Urutan perintah (Git Bash di folder proyek):

```bash
npm run lint
npm run build
ls -lS frontend/dist/assets | head
# hentikan proses lama (Ctrl+C di terminalnya, atau taskkill //PID <pid> //F), lalu:
npm start
curl -s http://localhost:3000/ | grep -E '@vite|@react-refresh|/assets/'
```

Hasil `curl` yang benar: tidak ada `@vite` atau `@react-refresh`, hanya `/assets/...`. Lalu:

1. Di browser: DevTools, Application, Service Workers, Unregister, dan Clear site data (sekali saja, agar Service Worker lama hilang).
2. Di tab Network pada layar login, pastikan chunk `exceljs`, `recharts`, dan scanner tidak diunduh.
3. Jalankan Lighthouse desktop dan mobile pada layar login, simpan JSON, dan bandingkan dengan tabel bagian 3. Jalankan juga saat sudah login (Dashboard dan Katalog).
4. Uji manual (semua harus berfungsi seperti sebelumnya): login dan logout; Dashboard menampilkan grafik; Katalog dan rincian produk; Catat Barang Masuk; Catat Barang Keluar; sheet Input dan Scan di mobile; scanner kamera terbuka; Tools, Excel (ekspor produk) menghasilkan berkas; ekspor Laporan Mingguan; tema Terang, Gelap, dan Sistem; mode kurangi gerakan; jendela offline pada PWA.
5. Jalankan `npm audit` sesuai `AGENTS.md`.

## 8. Format laporan akhir dari agent

Serahkan laporan singkat berisi:

- Daftar tugas yang selesai, dilewati, atau tertunda beserta alasannya.
- Daftar berkas yang diubah per tugas.
- Ukuran bundel entri sebelum dan sesudah (hasil `ls -lS`).
- Hasil `npm run lint`, `npm run build`, dan hasil uji manual.
- Bagian yang butuh tindakan pengguna (membuat logo 128 px bila alat tidak ada, pengaturan Cloudflare, Lighthouse ulang).

## 9. Lampiran: pemeriksaan aksesibilitas manual (opsional)

Lighthouse menandai 10 pemeriksaan sebagai manual (jebakan fokus, pengelolaan fokus, urutan Tab, peran dan label kontrol kustom, dll.) dan hanya menguji layar login. Daftar ini belum terverifikasi. Audit dulu, laporkan temuan, dan jangan mengubah kode tanpa persetujuan pengguna.

- Modal dan sheet: ada `role='dialog'` dan `aria-modal='true'`, fokus pindah ke dalam saat dibuka, kembali ke pemicu saat ditutup, dan tombol Esc menutup.
- Toast: memakai `role='status'` atau `aria-live` agar dibacakan pembaca layar.
- Status tidak hanya dengan warna: titik amber stok menipis di tab Katalog dan badge Aman, Menipis, Habis perlu teks atau `aria-label`.
- Grafik Recharts: alternatif teks (`role='img'` dengan `aria-label` ringkasan, atau tabel data).
- Angka `CountUp`: `aria-label` berisi nilai akhir.
- Dropdown dan pencarian global: `aria-expanded`, `aria-controls`, dan pola combobox untuk hasil pencarian.
- Bar navigasi bawah mobile dan tombol aksi baris tabel: area sentuh minimal 44x44 piksel dan fokus terlihat jelas di tema gelap.
- Perpindahan halaman lewat View Transitions: pastikan fokus dan pembaca layar tahu halaman berganti (pindahkan fokus ke judul halaman).
- Pastikan `AppShellSkeleton` (layar saat sesi dicek) tidak membuat dokumen tanpa landmark.
