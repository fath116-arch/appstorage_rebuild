# Rancangan Animasi Login - FieldOps IT

Instruksi untuk agent AI. Terapkan animasi login di bawah ini pada aplikasi.

## 0. Batasan

- Baca dulu `AGENTS.md`, `docs/TEMA_DAN_DESAIN.md`, `docs/UI_ANIMASI.md`, dan `docs/UX_WRITING.md`.
- Jangan mengubah skema warna, tata letak, atau desain lain di luar animasi ini.
- Pakai pustaka `motion`. Jangan menambah dependensi baru.
- Jangan mengubah alur otentikasi di backend. Hanya waktu pergantian tampilan di frontend yang berubah.

## 1. Langkah pertama: audit (sebelum mengubah kode)

Cari dan laporkan:
1. Komponen layar Login dan komponen `Button` yang dipakai tombol Masuk.
2. Bagaimana `AuthContext` dan `App.tsx` mengganti Login dengan aplikasi.
3. Komponen logo di Login dan di header (`Navbar.tsx`), termasuk ukuran dan bentuknya.
4. Cara `utils/pageTransition.ts`, `data-page-reveal`, dan `PageEnter` mengoordinasikan animasi.

## 2. State

```
idle -> loading -> error -> idle
                -> success -> collapse -> fly -> reveal -> done
```

- Selama state bukan `idle`, abaikan submit berikutnya (klik maupun Enter).
- State animasi terpisah dari state sesi. Sesi boleh tersimpan segera, tetapi layar Login **tidak boleh dilepas** sampai `done`.
- Animasi ini hanya untuk login lewat form. Pemulihan sesi saat muat ulang tetap memakai `AppShellSkeleton`.

## 3. Urutan dan waktu

Easing utama: `cubic-bezier(0.65, 0, 0.35, 1)`.

| Tahap | Perilaku | Waktu |
|---|---|---|
| `loading` | Tombol menyusut dari lebar penuh menjadi lingkaran 48x48px, label diganti spinner | menyusut 350 ms; spinner 800 ms/putaran; tampil minimal 600 ms |
| `error` | Lingkaran melebar lagi, latar warna bahaya, teks "Gagal masuk" | 1800 ms, lalu `idle` |
| `success` | Latar emerald, garis centang tergambar, sparkle memancar | centang 400 ms (jeda 150 ms); tahan total 1300 ms |
| `collapse` | Komponen Login mengecil ke pusat logo sambil memudar, urutan dari bawah ke atas; latar kartu paling akhir | 450 ms per elemen, jeda antar elemen 60 ms, kartu mulai di 250 ms |
| `fly` | Logo membesar ke 1,15, lalu bergerak dan mengecil ke posisi logo header | 180 ms + 650 ms |
| `reveal` | Aplikasi terbuka dengan lingkaran dari pusat logo header | 750 ms |

## 4. Rincian

### 4.1 Tombol
- Semua isi tombol (label, spinner, centang, teks gagal) ditumpuk tepat di tengah. Pakai `position: absolute; inset: 0; display: grid; place-items: center` pada tiap isi.
- **Jangan** menumpuk isi dalam satu sel grid tanpa mengunci lebar kolom. Teks "Gagal masuk" akan melebarkan kolom dan menggeser spinner serta centang ke kanan.
- Perbarui `aria-label`: "Masuk", "Memproses", "Berhasil masuk", "Gagal masuk".

### 4.2 Sparkle metalik
- 12 bintang empat ujung: `clip-path: polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%)`.
- Sudut tiap 30 derajat, mulai dari atas. Ukuran selang-seling 15px dan 9px, jarak pancar 62px dan 44px.
- Bintang ke-0, 3, 6, 9 emas; sisanya krom perak:
  - Perak: `linear-gradient(135deg,#475569 0%,#e2e8f0 28%,#fff 40%,#64748b 55%,#f8fafc 72%,#334155 100%)`
  - Emas: `linear-gradient(135deg,#854d0e 0%,#facc15 28%,#fffbe0 42%,#b7791f 58%,#fde68a 75%,#713f12 100%)`
- Durasi 900 ms, `ease-out`, jeda 150 ms (bintang genap) dan 240 ms (bintang ganjil).

| Progres | Jarak | Skala | Rotasi | Opasitas |
|---|---|---|---|---|
| 0% | 30% | 0 | 27 derajat | 1 |
| 55% | 80% | 1,2 | 72 derajat | 1 |
| 100% | 100% | 0 | 90 derajat | 0 |

- Kilatan: `filter: brightness()` berurutan 1, 1.8, 0.9, 1.6, 1 selama durasi yang sama.
- Sparkle diletakkan di pembungkus tombol, bukan di dalam tombol (tombol memakai `overflow: hidden`). Beri `pointer-events: none` dan `aria-hidden`, lalu hapus setelah selesai.
- Definisikan kedua gradasi sebagai token di `index.css` agar `npm run lint:colors` tetap lolos.

### 4.3 Logo terbang
- Pakai **satu** elemen logo lapisan `position: fixed` di atas Login dan aplikasi, dengan logo asli aplikasi.
- Ukur posisi asal dan tujuan dengan `getBoundingClientRect()` saat animasi berjalan. Jangan menulis koordinat tetap.
- Jika bentuk atau latar logo Login dan header berbeda, ubah bertahap selama tahap `fly` agar tidak meloncat di akhir.
- Sembunyikan logo header (`visibility: hidden`) sampai logo lapisan selesai, lalu tukar.

### 4.4 Circle reveal
- Render aplikasi di belakang dengan `clip-path: circle(0 at x y)`, lalu besarkan ke `circle(150vmax at x y)`. `x y` adalah pusat logo header.
- Selama tertutup, aplikasi tidak bisa diklik atau difokus (`inert`).
- Hapus `clip-path` inline setelah selesai agar elemen `position: fixed` tidak terpengaruh.
- Selama `reveal`, lewati `PageEnter` dan tahan animasi kartu/`CountUp` lewat mekanisme `data-page-reveal` yang sudah ada.

## 5. Galat

| Kondisi | Tombol | Banner |
|---|---|---|
| Nama pengguna atau kata sandi salah | "Gagal masuk" | "Nama pengguna atau kata sandi salah. Coba lagi." |
| Server tidak terjangkau, akun dikunci, batas percobaan, galat lain | "Gagal masuk" | Pesan dari `httpClient.ts` / `errorUtils.ts` atau server, apa adanya |

Jika server sudah mengirim pesan sendiri untuk kredensial salah, pakai pesan server. Isian nama pengguna dan kata sandi tidak dikosongkan.

## 6. Kurangi gerakan

Jika `prefers-reduced-motion: reduce`: tanpa sparkle, collapse, perpindahan logo, dan reveal. Spinner tetap berputar, centang tampil singkat (±400 ms), lalu aplikasi langsung tampil.

## 7. Ketahanan

- Batalkan animasi dan timer saat komponen dilepas.
- Jika logo tujuan tidak ditemukan atau animasi gagal, langsung ke `done`. Pengguna tidak boleh tertahan di layar Login.

## 8. Verifikasi

Jalankan `npm run build`, `npm run lint`, `npm run lint:colors`, dan `npm run check:contrast`. Lampirkan keluarannya.

Cek manual (laporkan mana yang belum bisa dicek):
- [ ] Spinner dan centang tepat di tengah lingkaran
- [ ] Centang dan sparkle terlihat jelas
- [ ] Logo mendarat pas di logo header pada lebar 375px, 768px, dan 1440px
- [ ] Tema terang dan gelap
- [ ] Gagal masuk lalu coba lagi berjalan normal
- [ ] Login dengan tombol Enter dan klik ganda
- [ ] Kurangi gerakan aktif
- [ ] Modal dan bar navigasi bawah normal sesudah reveal
- [ ] Logout lalu login lagi

## 9. Dokumentasi

Perbarui `docs/UI_ANIMASI.md` (bagian A.2 dan B.2) dan `CHANGELOG.md`.
