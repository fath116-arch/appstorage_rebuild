# Soft UI Tahap 2 - Perluasan ke Layar Lain

Untuk agent AI. Uji coba di Catalog sudah diterima pemilik. Terapkan efek yang sama ke layar lain.

## Aturan
- Pakai token `shadow-soft` dan `shadow-soft-pressed` **yang sudah ada di kode saat ini**. Jangan ubah nilainya.
- Hanya `box-shadow` dan transisinya yang berubah. Jangan ubah warna, radius, ukuran, jarak, tata letak, teks, atau animasi.
- Cincin fokus dan status aktif tetap ada.

## Sasaran

| Jenis elemen | Kelas |
|---|---|
| Kartu tingkat pertama (hero, KPI, ringkasan, panel grafik, toolbar, empty state) | `shadow-soft` |
| Kartu yang bisa diklik (termasuk kartu modul Settings) | `shadow-soft active:shadow-soft-pressed transition` |
| Kartu atau filter yang sedang terpilih | `shadow-soft-pressed` |
| Tombol aksi utama | `shadow-soft active:shadow-soft-pressed transition` |

## Urutan pengerjaan
1. Home (Dashboard)
2. Catalog: sub-tab lain dan kartu yang belum kena
3. Bag Check
4. Reports & Activity
5. Settings

## Jangan disentuh
- Kartu di dalam kartu (`.ui-inset`), baris tabel, dan item daftar: bayangan bertumpuk membuat tampilan ramai.
- Header, sidebar, navigasi bawah mobile, dropdown, modal, sheet, toast.
- Input, select, pill tab, badge, grafik di dalam kartu.
- Halaman Login dan lembar cetak.

## Waspadai bayangan terpotong
Masalah di Catalog berasal dari `overflow-x: clip` pada `TabSlideView`. Periksa setiap layar untuk induk ber-`overflow-hidden`, `overflow-x-auto`, atau `overflow-x-clip`. Pakai pola perbaikan yang sama seperti di Catalog, tanpa menggeser posisi kartu dan tanpa memunculkan gulir horizontal.

## Kriteria selesai
- [ ] Tema terang dan gelap, lebar mobile dan desktop.
- [ ] Tidak ada bayangan terpotong menjadi kotak.
- [ ] `npm run build`, `npm run lint`, `npm run lint:colors`, `npm run check:contrast` lolos.
- [ ] `CHANGELOG.md`, `docs/TEMA_DAN_DESAIN.md`, dan `docs/UI_ANIMASI.md` diperbarui.
- [ ] Laporkan berkas yang diubah dan yang belum bisa diperiksa secara visual.
