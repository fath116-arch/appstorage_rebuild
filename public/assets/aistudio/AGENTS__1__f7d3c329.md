# AGENTS.md - Panduan & Invarian Pengkodian AI Studio / Developer

Dokumen ini memuat aturan teknis mutlak, invarian sistem, panduan pengkodian, dan **protokol pelacakan perubahan** bagi Agen AI (LLM) dan pengembang yang bekerja pada repositori **FieldOps IT**.

> Berlaku untuk v1.4.x. Baca bagian 0 sebelum mengubah apa pun.

---

## 📚 0. Peta Dokumen (Sumber Kebenaran)

Sebelum mengubah kode, baca dokumen yang relevan. Bila dua dokumen bertentangan, pakai kolom "Otoritas untuk".

| Dokumen | Otoritas untuk | Wajib dibaca bila mengubah |
|---|---|---|
| `README.md` | Ringkasan fitur, versi rilis, tumpukan teknologi | Fitur baru, versi |
| `docs/TEMA_DAN_DESAIN.md` | Token warna, radius, kartu, pill, dark mode, cetak A4 | Tampilan, warna, bentuk komponen |
| `docs/UI_ANIMASI.md` | Daftar komponen UI dan animasi per layar (Desktop/Mobile) | Komponen UI, animasi, tata letak per perangkat |
| `docs/UX_WRITING.md` | Nada suara, istilah baku, nama menu, pola pesan | Teks apa pun yang tampil ke pengguna |
| `docs/DATA.md` | Skema tabel MariaDB, aturan mutasi stok | Skema, migrasi, mutasi stok |
| `docs/DEPLOY.md` | Deployment dan referensi endpoint API | Endpoint API baru |
| `CHANGELOG.md` | Riwayat rilis | Setiap perubahan |

Catatan: bagian **0. Pembaruan Desain** di `TEMA_DAN_DESAIN.md` menggantikan butir lama yang bertentangan (mis. `.glass` sebagai frosted glass, logo `rounded-xl`, dan GSAP).

---

## 🛑 1. Invarian Mutlak (Dilarang Dilanggar)

1. **Aturan Kriptografi Kata Sandi**:
   - Seluruh hashing kata sandi pengelola dan pengguna WAJIB memakai PBKDF2 dengan minimal **100.000 iterasi SHA-256** dan **16-byte random salt** (`frontend/src/utils/security.ts` dan `backend/src/services/authService.ts`).
   - Dilarang menurunkan jumlah iterasi, memakai MD5/SHA-1, atau menyimpan kata sandi sebagai *plain text*.

2. **Aturan Ekspor Data (CWE-1236, pencegahan injeksi CSV/Excel)**:
   - Setiap nilai string yang diekspor ke CSV, Excel, atau PDF WAJIB melewati `sanitizeFormulaInput()` (`frontend/src/utils/security.ts`).
   - Karakter berisiko di awal string (`=`, `+`, `-`, `@`, `\t`, `\r`) wajib diprefiks tanda petik tunggal (`'`).

3. **Disiplin Tema & Warna**:
   - Komponen visual wajib mematuhi `docs/TEMA_DAN_DESAIN.md`.
   - **Zero-Pill Border** berarti: dilarang membuat border putih mencolok atau pill putih terang pada elemen navigasi, item menu, dan avatar profil di tema gelap. Gunakan `dark:border-slate-800/60` atau `dark:border-slate-700`. Aturan ini **tidak** melarang bentuk pill (`rounded-full`) pada tab, tombol, badge, dan input, yang memang dipakai sejak restyle.
   - Latar halaman tema gelap memakai `bg-slate-900` / `bg-slate-950`. Kartu gelap memakai `--color-surface-card` (`slate-800`/`slate-900`) agar kontras dengan latar. Teks memakai `text-slate-100` / `text-slate-200` (utama) dan `text-slate-300` / `text-slate-400` (sekunder).
   - Warna status semantik: Aman = emerald, Menipis = amber, Habis/Rusak = rose.

4. **Isolasi Lingkungan & Token Notifikasi**:
   - Dilarang hardcode API Key, Token WhatsApp Gateway (Fonnte), kredensial MariaDB, atau secret key di `frontend/*` maupun `backend/*`.
   - Seluruh variabel sensitif wajib dimuat dari `process.env`.

5. **Transaksi Mutasi Atomik**:
   - Pencatatan mutasi stok (`stockIn`, `stockOut`) WAJIB dieksekusi atomik dalam satu transaksi MariaDB (`backend/src/routes/transactions.ts` / `backend/src/db/database.ts`) untuk menjamin konsistensi sisa stok.

6. **Model Data Produk-Only**:
   - Struktur inventori adalah **`jenis` → `produk` → `item` / `stok_jumlah`**. Lapisan `Tipe Varian` (`tipe`, `tipe_nilai`) dan fitur `Request` sudah dihapus permanen sejak v1.4.0. Dilarang memunculkannya kembali di kode, skema, maupun teks UI.
   - `mode_stok` (`per_id` / `jumlah` / `roll_meter`), aturan ID, dan ambang WA menempel langsung pada **Produk**.
   - Aritmetika kabel `roll_meter` memakai integer-sentimeter (bebas galat desimal). Jangan ganti ke float.

7. **Waktu & Zona**:
   - Simpan UTC di MariaDB, tampilkan WIB (`Asia/Jakarta`). Laporan mingguan Senin sampai Minggu WIB.

8. **Animasi Memakai `motion`, Bukan GSAP**:
   - Lihat bagian 4. GSAP dilarang.

---

## 🛠️ 2. Standar Arsitektur & Struktur File

- **Frontend**: React 19 SPA berbasis Vite (`frontend/src/App.tsx` sebagai entri utama), Tailwind CSS v4, TypeScript.
- **Backend API**: Express 5 + MariaDB 11 (`backend/src/server.ts` dan `backend/src/routes/`).
- **State Management**:
  - `InventoryContext` (`frontend/src/context/InventoryContext.tsx`): state stok, mutasi, dan checklist; menyegarkan data senyap tiap 5 menit.
  - `AuthContext` (`frontend/src/context/AuthContext.tsx`): sesi otentikasi server-authoritative (cookie HTTP-only).
  - `ThemeContext` (`frontend/src/context/ThemeContext.tsx`): mode Terang / Gelap / Sistem.
- **Komponen bersama** (`frontend/src/components/common/`): `CardKit` (`PageHeroCard`, `BentoKpiTile`, `CardHeader`, `IconCircle`, `StatusPill`, `SegmentBar`), `CountUp`, `Skeleton`, `PageEnter`, `ConfirmDeleteModal`. Pakai ulang sebelum membuat komponen baru.
- **Hook & util**: `hooks/useStaggerIn.ts`, `utils/pageTransition.ts`.
- **Peran kanonis**: `developer`, `admin`, `technician`. Izin fitur per akun diatur lewat saklar ON/OFF (hanya `developer`).
- **Pesan galat jaringan/server** terpusat di `src/services/httpClient.ts` dan `src/utils/errorUtils.ts`. Ubah di sana, bukan per layar.
- **Dialog**: dilarang memakai `alert`/`confirm`/`prompt` native. Pakai `ToastContext` dan modal in-app.

---

## 🎨 3. Aturan UI & Teks (Ringkasan)

Detail ada di dokumen otoritas pada bagian 0. Ringkasan yang paling sering dilanggar:

**Tampilan**
- Kartu utama memakai kelas `.glass` (kartu putih solid, `--radius-card: 2rem`, tanpa blur). Jangan kembali ke frosted glass.
- Terapkan **sudut konsentris**: `r_inner = max(0, r_outer - padding)`. Gunakan `.ui-inset`, `.ui-concentric`, `.ui-skeleton-nested`, dan `--radius-inner`; jangan menebak nilai radius.
- Modal, bottom sheet, dan dropdown utama memakai `rounded-3xl` (2rem).
- Tab, tombol aksi, badge, input/select satu baris, dan segmen filter memakai `rounded-full`.
- Cetak A4: lembar `.print-sheet` berukuran `210mm × 296mm`, kartu label `190 × 89 mm`; elemen interaktif diberi `.no-print`.

**Teks UI** (`UX_WRITING.md`)
- Sapaan "Anda". Kalimat aktif dan pendek. Hindari tanda seru.
- Nama menu dan sub-tab berbahasa Inggris ringkas; keterangan, label, tombol, toast, galat, dan empty state berbahasa Indonesia.
- Istilah baku: Produk (bukan Tipe/Varian), Storage Box, Barang Masuk / Barang Keluar, Nomor seri (SN), Kata sandi, Tautan, Cadangan, Keranjang Keluar.
- Tombol diawali kata kerja dan menyebut hasilnya ("Simpan Barang Masuk"). Hindari "OK", "Submit", "Ya".
- Pesan galat = apa yang terjadi + langkah berikutnya. Empty state = apa ini + mengapa kosong + cara memulai.

---

## 🎬 4. Aturan Animasi

Detail dan daftar per layar ada di `docs/UI_ANIMASI.md`.

1. **Pakai `motion`** (`animate`, `stagger`, `motion.div`, `useSpring`). Dilarang GSAP.
2. **Hormati `prefers-reduced-motion`**: pakai `useReducedMotion()` atau `matchMedia`. Hook `useStaggerIn`, `CountUp`, dan `PageEnter` sudah menanganinya. Hanya spinner kecil `animate-spin` yang boleh tetap berputar.
3. **Penanda elemen**: `data-anim-card` (kartu utama), `data-anim-item` (baris/item daftar), `data-anim-seg` (segmen `SegmentBar`). Total sebaran stagger maksimal 0,5 detik.
4. **Angka berhitung** pakai `<CountUp value={n} />`.
5. **Loading halaman/kartu** pakai `Skeleton`, bukan spinner penuh halaman. Spinner kecil hanya untuk tombol dan aksi.
6. **Jangan beri `transform` pada elemen induk modal `position: fixed`**. Hapus properti inline setelah animasi selesai (lihat `useStaggerIn`).
7. **Hindari konflik dengan `transition-all`**: elemen yang dianimasikan Motion memakai atribut `data-anim-*` agar kelas `anim-busy` mematikan transisi CSS sementara.
8. **Pindah halaman dan ganti tema** memakai View Transitions API (lingkaran melebar), dengan fallback langsung ganti.
9. Animasi bawaan Recharts dimatikan (agar tidak berebut dengan animasi kartu).
10. Saat menambah komponen, catat juga perbedaan **Desktop (768px ke atas)** dan **Mobile (di bawah 768px)** di `docs/UI_ANIMASI.md`. Breakpoint: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

---

## 🔍 5. Prosedur Verifikasi Sebelum Commit / Push

Jalankan berurutan dan pastikan lolos:

1. **Build & kompilasi**: `npm run build` (tanpa galat TypeScript atau kegagalan bundling Vite).
2. **Linting**: `npm run lint` (tanpa kesalahan sintaksis atau impor terputus).
3. **Keamanan dependensi**: `npm audit`.
4. **Cek manual untuk perubahan UI**: periksa tema Terang dan Gelap, lebar mobile (di bawah 768px) dan desktop, serta mode kurangi gerakan. Nilai durasi di dokumentasi berasal dari kode; tampilan nyata tetap diverifikasi di perangkat.

Bila salah satu langkah tidak bisa dijalankan (mis. tanpa akses jaringan), tulis itu di catatan perubahan (bagian 6.4). Jangan menyatakan "lolos" tanpa menjalankannya.

---

## 📝 6. Pelacakan Perubahan Agen AI (Wajib)

Tujuan: setiap perubahan oleh agen AI dapat ditelusuri, ditinjau, dan dibatalkan.

### 6.1 Aturan kerja

1. **Satu tugas, satu cakupan.** Jangan mencampur refaktor, perbaikan bug, dan fitur dalam satu perubahan. Jangan mengubah file di luar cakupan tugas tanpa menyebutkannya.
2. **Baca sebelum mengubah.** Buka file dan dokumen terkait (bagian 0). Jangan berasumsi nama fungsi, endpoint, atau kolom tabel; cek di kode.
3. **Commit kecil dan bermakna.** Gunakan format pesan: `tipe(cakupan): ringkasan` dengan tipe `feat`, `fix`, `refactor`, `style`, `docs`, `chore`, `perf`, `test`. Contoh: `fix(katalog): perbaiki hitungan roll aktif pada kartu stok`.
4. **Jangan menimpa pekerjaan yang ada.** Bila menemukan perubahan yang belum di-commit atau konflik, berhenti dan laporkan, jangan menghapus atau me-reset.
5. **Jangan melonggarkan invarian** (bagian 1) demi menyelesaikan tugas. Bila tugas mengharuskannya, berhenti dan minta keputusan pemilik proyek.
6. **Catat ketidakpastian.** Bila ada bagian yang diasumsikan atau tidak diuji, tulis di catatan perubahan.

### 6.2 Dokumen yang wajib ikut diperbarui

| Bila Anda mengubah... | Perbarui... |
|---|---|
| Fitur apa pun (baru atau diubah) | `CHANGELOG.md` (dan `docs/CHANGELOG.md`, keduanya harus tersinkron) |
| Komponen UI, animasi, tata letak per perangkat | `docs/UI_ANIMASI.md` |
| Token warna, radius, kartu, pill, cetak | `docs/TEMA_DAN_DESAIN.md` |
| Teks UI, nama menu, istilah | `docs/UX_WRITING.md` (bila menambah pola atau istilah baru) |
| Skema tabel MariaDB | `docs/DATA.md` **dan** file baru di `backend/src/db/migrations/` (jangan edit migrasi lama) |
| Endpoint API di `backend/src/routes/` | `docs/DEPLOY.md` (dan `docs/INTEGRASI_TIKET.md` bila menyangkut tiket) |
| Peran atau izin fitur | `docs/PERAN_DAN_AKSES.md` |
| Skrip NPM | `docs/SKRIP_CLI.md` |
| Rilis versi baru | `README.md` (badge dan bagian Fitur Utama), `docs/STATUS.md`, `docs/PROGRESS.md` |

### 6.3 Aturan `CHANGELOG.md`

- Tambahkan entri di bagian paling atas, di bawah versi yang sedang berjalan. Jangan menulis ulang entri lama.
- Format entri:

```md
## [vX.Y.Z] - YYYY-MM-DD
### Ditambahkan / Diubah / Diperbaiki / Dihapus / Keamanan
- Ringkasan perubahan (file atau modul utama yang terdampak).
```

- Versi: `patch` untuk perbaikan, `minor` untuk fitur, `major` untuk perubahan yang merusak kompatibilitas (skema, API).
- Tanggal memakai zona WIB.

### 6.4 Catatan perubahan per tugas

Akhiri setiap tugas dengan ringkasan memakai templat ini (tempel di deskripsi PR atau pesan penutup):

```md
### Catatan Perubahan Agen
- **Tugas**: (satu kalimat)
- **File diubah**: (daftar path)
- **Dokumen diperbarui**: (daftar, atau "tidak ada" beserta alasannya)
- **Migrasi/skema**: (nama file migrasi, atau "tidak ada")
- **Verifikasi**: build [lolos/gagal/tidak dijalankan], lint [...], audit [...], cek manual UI [...]
- **Risiko & asumsi**: (hal yang belum diuji atau diasumsikan)
- **Cara membatalkan**: (commit yang di-revert, atau langkah manual)
```

---

## ⚠️ 7. Ketidakkonsistenan Dokumen yang Diketahui

Selesaikan saat menyentuh area terkait, lalu hapus butir ini dari daftar.

1. **Nama menu utama**: `UX_WRITING.md` menetapkan `Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`, dan melarang "Dashboard". `UI_ANIMASI.md`, `TEMA_DAN_DESAIN.md`, dan `README.md` masih memakai Dashboard, Katalog, Checklist Tas, Laporan & Aktifitas, Setting. Rujukan nama menu final adalah `UX_WRITING.md`; konfirmasi dengan pemilik proyek sebelum mengubah semua dokumen.
2. **Versi dokumen**: `TEMA_DAN_DESAIN.md` masih berlabel v1.3.5, sedangkan rilis berjalan v1.4.x.
3. **Bagian lama di `TEMA_DAN_DESAIN.md`**: bagian 1.A masih menyebut `.glass` sebagai frosted glass dan bagian 2 menyebut logo `rounded-xl`; keduanya digantikan bagian 0 dokumen yang sama.
4. **Jumlah slot bar bawah mobile**: `TEMA_DAN_DESAIN.md` menyebut 5 slot (Dashboard, Katalog, Input, Cek Tas, Laporan); `UI_ANIMASI.md` menyebut 4 tab halaman plus slot tengah Input & Scan. Keduanya konsisten (5 slot), hanya cara menyebutnya berbeda.
5. **Lokasi dokumen**: `AGENTS.md` merujuk `docs/TEMA_DAN_DESAIN.md`; pastikan seluruh dokumen desain berada di `docs/` agar tautan tidak putus.
