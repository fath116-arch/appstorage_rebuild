# Rencana Soft Press untuk Tombol - FieldOps IT

Untuk agent AI. **Kerjakan setelah Soft UI tahap 2 selesai dan disetujui pemilik.**

## Tujuan
Sebagian besar tombol tampak "tertekan ke dalam" saat diklik atau disentuh. Yang ditambah hanya efek tekan, **bukan** membuat semua tombol timbul. Warna, ukuran, radius, tata letak, dan teks tidak berubah.

## Tahap 1 - Audit (baca saja)
Daftarkan semua pemakaian komponen `Button` dan semua `<button>` mentah: berkas, jenis (solid, outline, ghost, ikon), serta kelas `active:*`, `shadow-*`, dan `transition-*` yang sudah ada. Laporkan, lalu tunggu persetujuan.

## Tahap 2 - Komponen `Button`
Pasang efek di satu tempat agar semua pemakaiannya ikut.

| Varian | Saat ditekan |
|---|---|
| Solid (latar gelap atau emerald) | `enabled:active:shadow-press-solid` |
| Outline, soft, netral | `enabled:active:shadow-soft-pressed` |
| Ghost dan tombol ikon | `enabled:active:shadow-soft-pressed` |

Token baru untuk tombol solid, tanpa sorotan putih agar tidak tampak berkabut:

```css
@theme inline {
  --shadow-press-solid: inset 3px 3px 8px rgb(0 0 0 / 0.35);
}
```

- Pakai `transition` dengan durasi 150 ms, jangan `transition-all`.
- Tombol nonaktif dan sedang memuat tidak boleh bereaksi.
- Cincin fokus tetap terlihat.

## Tahap 3 - Tombol mentah
Migrasikan ke `Button` hanya bila tampilannya tetap sama persis. Bila tidak, tambahkan kelas efek tekan saja. Kerjakan per layar.

## Pengecualian
- Tab dengan highlight bergeser, `ThemeSelector`, dan segmen filter.
- Tautan teks, checkbox, radio, saklar.
- Baris tabel dan item daftar yang bisa diklik.
- Tombol tengah Input & Scan: pertahankan `active:scale-95` yang sudah ada.

## Kriteria selesai
- [ ] Efek muncul dengan mouse, sentuhan di HP asli, dan tombol spasi.
- [ ] Tema terang dan gelap sudah dicek untuk tiap varian.
- [ ] `npm run build`, `npm run lint`, `npm run lint:colors`, `npm run check:contrast` lolos.
- [ ] `CHANGELOG.md` dan `docs/UI_ANIMASI.md` diperbarui.
- [ ] Laporkan tombol yang sengaja dilewati beserta alasannya.
