# Rancangan Penerapan Efek Soft UI - FieldOps IT

Panduan untuk agent AI. Sumber: video "Soft UI in 3 lines" (neumorphism).

## 1. Tujuan

Menambahkan kesan "timbul" (dua bayangan) dan "tertekan" (bayangan inset) pada sedikit elemen terpilih.

Isi video:

| Prinsip | Penjelasan |
|---|---|
| Timbul | Bayangan gelap di kanan bawah, bayangan terang di kiri atas |
| Tertekan | Bayangan yang sama, ditambah `inset` |
| Warna latar | Di video, warna kartu sama dengan warna halaman |
| Peringatan | Kontras rendah: teks tetap gelap, fokus terlihat, jangan hanya mengandalkan bayangan untuk tombol penting |

## 2. Batasan mutlak

**Yang boleh berubah hanya `box-shadow` pada elemen di bagian 4, beserta transisinya.**

Dilarang mengubah:
- Token warna, `palette.ts`, `themeService.ts`, latar halaman, latar kartu, warna teks, warna border.
- Radius, ukuran, padding, jarak, tipografi, ikon, tata letak, teks.
- Animasi Motion dan View Transitions yang sudah ada.
- Nilai `--shadow-card` dan gaya `.glass` secara global.

**Konsekuensi yang disengaja:** aturan "warna kartu = warna halaman" dari video **tidak diterapkan**, karena itu mengubah skema warna. Akibatnya efek akan lebih halus daripada di video, terutama sorotan putih di tema terang. Jangan "memperbaikinya" dengan mengganti warna latar.

## 3. Periksa kode dahulu

Rancangan ini disusun dari dokumentasi, bukan dari kode terbaru. Sebelum mengubah, catat:
1. Lokasi definisi token bayangan di `frontend/src/index.css`, dan cara `.glass` menerapkan bayangan (di dalam `@layer` atau tidak).
2. Komponen yang merender kartu KPI Dashboard (`BentoKpiTile` / `DashboardKpiCards`), kartu ringkasan stok Katalog, dan tombol aksi hero.
3. Kelas `shadow-*`, `ring-*`, dan `transition-*` yang sudah ada pada elemen tersebut.

Bila kode berbeda dari rancangan ini, ikuti kode dan laporkan perbedaannya.

## 4. Elemen sasaran

| Elemen | Timbul | Tertekan |
|---|---|---|
| Kartu ringkasan stok Katalog (Semua, Aman, Menipis, Habis) | Ya | Saat ditekan dan saat filter aktif |
| Tombol hero Dashboard (Keluarkan Barang, Cek Tas Lapangan) | Ya | Saat ditekan |
| Kartu KPI Dashboard | Ya | Tidak, karena tidak bisa diklik |

Di luar daftar ini jangan disentuh: modal, header, bar navigasi mobile, tabel, input, grafik, halaman cetak, dan Login.

## 5. Token bayangan

Tambahkan di `index.css`. Nilai ini hanya untuk bayangan, bukan warna permukaan.

```css
:root {
  --soft-shade: rgb(15 23 42 / 0.10);
  --soft-shine: rgb(255 255 255 / 0.90);
}

.dark {
  --soft-shade: rgb(0 0 0 / 0.45);
  --soft-shine: rgb(255 255 255 / 0.04);
}

@theme inline {
  --shadow-soft:
    6px 6px 14px var(--soft-shade),
    -6px -6px 14px var(--soft-shine);
  --shadow-soft-pressed:
    inset 4px 4px 10px var(--soft-shade),
    inset -4px -4px 10px var(--soft-shine);
}
```

Hasilnya utilitas `shadow-soft` dan `shadow-soft-pressed`. Utilitas Tailwind dipakai agar `ring-*` (fokus dan status aktif) tetap tergabung, tidak tertimpa.

## 6. Penerapan per elemen

Tambahkan kelas lewat `className` atau prop opsional `soft` (default `false`). Jangan mengubah tampilan default komponen bersama (`Button`, `BentoKpiTile`, `Card`).

**Tombol hero Dashboard**
```
shadow-soft active:shadow-soft-pressed transition
```

**Kartu ringkasan Katalog**
```tsx
aria-pressed={isActive}
className={`... transition active:shadow-soft-pressed ${
  isActive ? 'shadow-soft-pressed' : 'shadow-soft'
}`}
```
Cincin status aktif yang sudah ada **tetap dipertahankan**.

**Kartu KPI Dashboard**
```
shadow-soft
```

Catatan teknis:
- Ganti `shadow-*` lama pada elemen sasaran saja, jangan menumpuk dua kelas bayangan.
- Bila bayangan `.glass` mengalahkan utilitas, pindahkan aturan `.glass` ke `@layer components` hanya jika tampilan elemen lain terbukti tidak berubah. Jangan memakai `!important`.
- `transition` menggantikan `transition-colors` atau `transition-transform` agar hover naik 2px tetap halus. Jangan memakai `transition-all`.
- Pastikan bayangan tidak terpotong oleh induk ber-`overflow-hidden` atau `overflow-x-auto`. Bila terpotong, laporkan dulu, jangan mengubah padding.

## 7. Kriteria selesai

- [ ] Tidak ada perubahan warna, radius, ukuran, atau tata letak (periksa `git diff`).
- [ ] Tema terang dan gelap sudah dicek pada lebar mobile dan desktop.
- [ ] Efek tertekan muncul saat klik mouse, sentuhan di HP, dan tombol spasi.
- [ ] Fokus keyboard tetap terlihat.
- [ ] Filter aktif tetap bisa dikenali dari cincin, bukan hanya dari bayangan.
- [ ] Animasi masuk kartu dan hitungan angka tetap normal.
- [ ] `npm run build`, `npm run lint`, `npm run lint:colors`, dan `npm run check:contrast` lolos; sertakan keluarannya di laporan.

## 8. Dokumentasi dan laporan

- Tambahkan entri di `CHANGELOG.md`.
- Catat `shadow-soft` di `docs/TEMA_DAN_DESAIN.md` dan `docs/UI_ANIMASI.md`.
- Laporkan berkas yang diubah, penyimpangan dari rancangan, dan hal yang belum bisa diverifikasi (termasuk pemeriksaan visual bila tidak ada browser).
- Kerjakan bagian Katalog lebih dulu sebagai uji coba, lalu tunggu persetujuan pemilik sebelum lanjut ke Dashboard.
