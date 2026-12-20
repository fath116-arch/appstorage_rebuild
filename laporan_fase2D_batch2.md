# Laporan Fase 2D — Batch 2 (`catalog-stock`)

## 1. Ringkasan
Kelima berkas katalog dan mutasi stok pada batch 2 (`CableRollsModal.tsx`, `CatalogImportModal.tsx`, `BoxContentModal.tsx`, `StockInOutModal.tsx`, `ProductStockDetailScreen.tsx`) telah dimigrasikan ke token semantik (`docs/TEMA_DAN_DESAIN.md` bagian 1.C) tanpa mengubah tata letak, radius, animasi, maupun logika. Seluruh pelanggaran `lint:colors` (33 temuan) bersih menjadi `0`, dan kelima berkas telah dihapus dari `scripts/lint-colors.allowlist.json` serta dikunci di `MIGRATED_FILES` pada `scripts/lint-colors.mjs`.

**Berkas yang diubah:**
- `frontend/src/index.css`: penambahan 8 alias `@theme inline` yang memetakan variabel yang sudah ada di `roles.light`/`roles.dark` pada `palette.ts` (tanpa menambah nilai literal).
- `frontend/src/components/catalog/CableRollsModal.tsx`
- `frontend/src/components/catalog/CatalogImportModal.tsx`
- `frontend/src/components/stock/BoxContentModal.tsx`
- `frontend/src/components/StockInOutModal.tsx`
- `frontend/src/components/catalog/ProductStockDetailScreen.tsx`
- `scripts/lint-colors.mjs`: penambahan 5 berkas batch 2 ke `MIGRATED_FILES`.
- `scripts/lint-colors.allowlist.json`: penghapusan 5 berkas batch 2 (`17 → 12` berkas tersisa).
- `frontend/src/dev/PalettePreview.tsx`: penambahan kartu **"Alias Permukaan & Garis (Batch 2)"** di `ThemeColumn` untuk menampilkan 8 alias baru (`bg-modal-elevated`, `border-line-subtle`, `bg-hover`, `border-line`, `bg-code`, `border-success-line`, `border-info-line`, `border-warning-line`, `border-danger-line`).

## 2. Alias Token Baru di `frontend/src/index.css` (`@theme inline`)
Seluruh alias baru merujuk langsung ke variabel CSS yang sudah tersedia pada `roles.light` / `roles.dark` di `palette.ts`:

| Alias Tailwind | Sumber Variabel |
|---|---|
| `--color-line-subtle` | `var(--border-subtle)` |
| `--color-hover` | `var(--hover)` |
| `--color-code` | `var(--code)` |
| `--color-modal-elevated` | `var(--modal-elevated)` |
| `--color-success-line` | `var(--success-border)` |
| `--color-warning-line` | `var(--warning-border)` |
| `--color-danger-line` | `var(--danger-border)` |
| `--color-info-line` | `var(--info-border)` |

## 3. Tabel Sebelum vs Sesudah per Berkas

| Berkas | `fam` (sebelum → sesudah) | `fam+wb` (sebelum → sesudah) | `ban` (sebelum → sesudah) | `lit` (sebelum → sesudah) | Temuan `lint:colors` (sebelum → sesudah) | `text-accent-strong` | `bg-fg-*` | `[var(--color-*` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `CableRollsModal.tsx` | 106 → 6 | 106 → 6 | 14 → 0 | 0 → 0 | 14 → 0 | 0 | 0 | 0 |
| `CatalogImportModal.tsx` | 99 → 0 | 106 → 0 | 10 → 0 | 0 → 0 | 10 → 0 | 0 | 0 | 0 |
| `BoxContentModal.tsx` | 105 → 0 | 111 → 0 | 6 → 0 | 0 → 0 | 6 → 0 | 0 | 0 | 0 |
| `StockInOutModal.tsx` | 74 → 5 | 81 → 11 | 2 → 0 | 0 → 0 | 2 → 0 | 0 | 0 | 0 |
| `ProductStockDetailScreen.tsx` | 118 → 3 | 122 → 3 | 1 → 0 | 0 → 0 | 1 → 0 | 0 | 0 | 0 |
| **Total** | **502 → 14 (-97,2%)** | **526 → 20 (-96,2%)** | **33 → 0 (-100%)** | **0 → 0** | **33 → 0 (-100%)** | **0** | **0** | **0** |

*(Catatan: jumlah kemunculan `dark:` yang tersisa di kelima berkas adalah `10` — seluruhnya pasangan permukaan modal/header yang memang disengaja, dirinci di Bagian 5.)*

## 4. Daftar Penurunan Emerald / Cyan / Sky Dekoratif (Batas 60-30-10)

### `CableRollsModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 344 | Ikon header `Ruler` | `text-cyan-600 dark:text-cyan-400` | `text-fg-muted` |
| 400 | Prop `Tabs` | `tone="cyan"` | `tone="emerald"` |
| 488 | Baris roll terpilih | `bg-cyan-50/70 dark:bg-cyan-950/35` | `bg-accent-soft` |
| 496 | Hover ikon pilih roll | `hover:enabled:!text-cyan-600 dark:hover:enabled:!text-cyan-400` | `hover:enabled:!text-accent-text` |
| 501 | Ikon `CheckSquare` terpilih | `text-cyan-600 dark:text-cyan-400` | `text-accent-text` |
| 702 | Tombol roll terpilih (tab koreksi) | `bg-cyan-50/70 dark:bg-cyan-950/35` | `bg-accent-soft` |
| 708 | Ikon `CheckSquare` roll terpilih | `text-cyan-600 dark:text-cyan-400` | `text-accent-text` |
| 820 | Kode konfirmasi `approve` | `text-cyan-700 dark:text-cyan-400` | `text-accent-text` |

*(Nilai semantik tetap memakai token status: baris 379 `roll_utuh` → `text-success`, baris 385 `roll_terbuka` → `text-warning`, baris 391 `roll_habis` → `text-fg-muted`, baris 656 penambahan → `text-success`, baris 657 pengurangan → `text-danger`.)*

### `CatalogImportModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 195 | Kotak ikon header | `bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400` | `bg-inset border border-line text-fg-muted` |
| 214 | Badge langkah `1` | `bg-emerald-700 text-white` | `bg-inset border border-line text-fg-label` |
| 225 | Tombol `Unduh Template Excel (.xlsx)` | `variant="emerald"` | `variant="outline"` |
| 240 | Badge langkah `2` | `bg-slate-900 dark:bg-emerald-700 text-white` | `bg-inset border border-line text-fg-label` |
| 322 | Ikon `Info` | `text-emerald-500` | `text-info` |
| 391–393 | Ringkasan `Tambah Stok` (`sky`) | `sky-*` | `bg-info-soft border border-info-line`, `text-info` |
| 429 | Status teks `Tambah Stok` (`sky`) | `text-sky-*` | `text-info` |
| 470 | Metadata `Pola ID` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| 481 | Label jumlah `SN` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |

*(Ringkasan & status semantik lain memakai token penuh: `Item Baru` → `success-*`, `Error Baris` & baris error L446 → `danger-*`, `Total Unit Stok` → `warning-*`.)*

### `BoxContentModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 332 | Kotak ikon header | `bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400` | `bg-inset border border-line text-fg-muted` |
| 351 | `Spinner` pemuatan | `text-emerald-500` | `text-fg-muted` |
| 360 | Tombol `Muat Ulang Isi Box` | `variant="emerald"` | `variant="outline"` |
| 594 | Ikon grup `Tag` | `text-emerald-500` | `text-fg-muted` |
| 600 | Angka jumlah roll kabel aktif | `text-emerald-700 dark:text-emerald-400` | `text-fg` |
| 626 | Badge kondisi `Baru` (`sky`) | `sky-*` | `bg-info-soft text-info border-info-line` |
| 656 | Keterangan sisa meter roll | `text-emerald-700 dark:text-emerald-300` | `text-fg-sub` |
| 726 | Baris Non-SN tidak dipilih | `bg-emerald-50/50 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900/40` | `bg-inset border-line` |
| 743 | Label Non-SN | `text-emerald-900 dark:text-emerald-300` | `text-fg-label` |
| 804, 806–807, 815 | Sub-dialog pindah barang (latar, border, judul, ikon, tutup) | `bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-900/700` | `bg-inset border border-line text-fg / text-fg-muted` |
| 978 | Ikon `Tag` dialog ubah kondisi | `text-emerald-500` | `text-fg-muted` |

*(State terpilih dan interaksi aksi tetap memakai aksen: baris 431/523 `CheckSquare` → `text-accent-text`, baris 638 & 725 terpilih → `bg-accent-soft border-accent`, baris 679 hover pindah → `hover:enabled:!text-accent-text`, baris 708/916/918/927 hapus → `danger-*`.)*

### `StockInOutModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 560 | Kotak ikon header | `bg-emerald-600/20 border-emerald-500/30 text-emerald-400` | `bg-white/10 border border-white/15 text-slate-200 dark:bg-elevated dark:border-line dark:text-fg-muted` |
| 587 | Ikon `QrCode` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| 753 | Ikon `Package` (`sky`) | `text-sky-600 dark:text-sky-400` | `text-fg-muted` |
| 827 | Ikon `Ruler` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| 833 | Sorotan total meter | `text-emerald-700 dark:text-emerald-400` | `text-fg` |
| 911 | Tombol `+ Keranjang` kabel | `variant="emerald"` | `variant="primary"` |
| 945 | Ikon `ShoppingCart` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |

*(Aksi utama & validasi tetap memakai token: baris 591 tombol label `Scan Foto` → `bg-accent-solid hover:bg-accent-solid-hover text-on-solid`, baris 714 dapat dipilih → `text-success`, baris 715/725 tidak dapat dipilih → `text-danger`, baris 868 `Segmented` → `!bg-inset`, baris 954/987 hapus keranjang → `!text-danger`.)*

### `ProductStockDetailScreen.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 71 | Titik kondisi `Baru` (`sky`) | `bg-sky-500` | `bg-info-solid` |
| 691, 694–695 | Panel pindah barang (latar, border, judul, ikon) | `bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800` | `bg-inset border border-line`, `text-fg`, `text-fg-muted` |
| 898 | `Spinner` pemuatan | `text-emerald-500` | `text-fg-muted` |
| 932 | Ikon `BoxIcon` | `text-emerald-500` | `text-fg-muted` |

*(Nilai semantik & kode tetap memakai token: baris 475 `Pola` → `text-accent-text`, baris 482 `Lock` / baris 944 / baris 1099 → `text-warning`, baris 503 / baris 941 / baris 1100 → `text-success`, baris 834/837/840 panel hapus → `danger-*`, baris 1154 hover pindah → `hover:enabled:!text-accent-text`, baris 1167 hapus → `!text-danger` + `hover:bg-danger-soft`.)*

## 5. Pola yang Dilewati (Tidak Dipaksa)

| Berkas | Baris | Kelas / Nilai | Alasan |
|---|---:|---|---|
| `CableRollsModal.tsx` | 524, 526, 527 | `bg-emerald-500`, `bg-amber-500`, `bg-slate-400` | Titik indikator status roll (`UTUH` / `TERBUKA` / `HABIS`), diizinkan memakai kelas ramp |
| `CableRollsModal.tsx` | 544, 546, 547 | `bg-emerald-500`, `bg-amber-500`, `bg-slate-400` | Bar progres visual sisa panjang roll kabel, diizinkan memakai kelas ramp |
| `CableRollsModal.tsx` | 643 | `bg-card dark:bg-inset` | Kartu riwayat berada di dalam permukaan modal sub (`ui-surface-modal-sub`); mode terang tetap putih `bg-card`, mode gelap turun satu lapis ke `bg-inset` |
| `CatalogImportModal.tsx` | 409 | `bg-card dark:bg-inset` | Pembungkus tabel pratinjau di dalam modal; mode terang putih `bg-card`, mode gelap memakai `bg-inset` agar kontras dengan wadah modal |
| `BoxContentModal.tsx` | 639 | `bg-card dark:bg-inset` | Chip item tidak terpilih di dalam `ui-surface-modal-sub`; mode terang putih `bg-card`, mode gelap memakai `bg-inset` |
| `StockInOutModal.tsx` | 558, 560, 565, 575 | `bg-slate-900 dark:bg-inset`, `border-slate-800 dark:border-line-subtle`, `text-white`, `text-slate-200`, `text-slate-300`, `bg-white/10`, `border-white/15`, `hover:bg-white/10` | Pola header modal gelap khusus mode terang yang konsisten dengan batch 1 (`dark:` sudah memakai token) |
| `StockInOutModal.tsx` | 629 | `bg-black` | Latar kanvas pratinjau `<video>` pemindai kamera wajib hitam |
| `StockInOutModal.tsx` | 671, 968 | `bg-card dark:bg-inset` | Wadah daftar hasil pencarian dan daftar keranjang di dalam modal; mode terang putih `bg-card`, mode gelap `bg-inset` |
| `ProductStockDetailScreen.tsx` | 73, 75, 77 | `bg-amber-500`, `bg-rose-500`, `bg-emerald-500` | Titik indikator kondisi di `getConditionDotClass` (`Perlu Perbaikan` / `Rusak` / `Baik`), diizinkan memakai kelas ramp (`Baru` dipindah ke `bg-info-solid`) |

## 6. Perubahan Visual yang Disengaja
- **Penurunan elemen dekoratif ke netral** agar aksen emerald hanya tersisa pada aksi utama, state aktif/terpilih, dan status sukses (`success-*`):
  - Ikon header, `Spinner`, ikon bagian (`QrCode`, `Package`, `Ruler`, `ShoppingCart`, `Tag`, `BoxIcon`), dan metadata (`Pola ID`, jumlah `SN`, sisa meter) kini netral.
  - **`CatalogImportModal.tsx`**: badge langkah `1` dan `2` diseragamkan ke netral (`bg-inset border border-line text-fg-label`); tombol **`Unduh Template Excel (.xlsx)`** diturunkan dari `emerald` ke `outline`.
  - **`BoxContentModal.tsx`**: tombol **`Muat Ulang Isi Box`** diturunkan dari `emerald` ke `outline`; sub-dialog pindah barang dinetralkan (`bg-inset border border-line`).
  - **`StockInOutModal.tsx`**: header gelap diseragamkan dengan pola batch 1 (tanpa kotak ikon hijau); tombol **`+ Keranjang`** kabel disamakan ke `variant="primary"` agar konsisten dengan tombol `+ Keranjang` Non-SN.
  - **`ProductStockDetailScreen.tsx`**: panel pindah barang dinetralkan (`bg-inset border border-line`).
- **Penyatuan keluarga warna di luar palet**: seluruh `cyan` (`CableRollsModal`) → `accent`, seluruh `sky` (`CatalogImportModal`, `BoxContentModal`, `StockInOutModal`, `ProductStockDetailScreen`) → `info` atau netral.

## 7. Sisa Allowlist `scripts/lint-colors.allowlist.json` (12 Berkas, 39 Temuan)
1. `frontend/src/components/BatchLabelPrintModal.tsx` — 6 temuan
2. `frontend/src/components/ChecklistView.tsx` — 2 temuan
3. `frontend/src/components/dashboard/TrendAreaChart.tsx` — 2 temuan
4. `frontend/src/components/settings/SystemCheckPanel.tsx` — 2 temuan
5. `frontend/src/components/TransactionHistory.tsx` — 7 temuan
6. `frontend/src/components/users/RoleMatrixTab.tsx` — 2 temuan
7. `frontend/src/components/users/UserActivityLogsTab.tsx` — 4 temuan
8. `frontend/src/components/users/UserManagementTab.tsx` — 4 temuan
9. `frontend/src/components/WeeklyReport.tsx` — 2 temuan
10. `frontend/src/components/whatsapp/WaConfigTab.tsx` — 4 temuan
11. `frontend/src/components/whatsapp/WaLogsTab.tsx` — 2 temuan
12. `frontend/src/components/whatsapp/WaThresholdsTab.tsx` — 2 temuan

## 8. Hasil Verifikasi
- **`npm run build` (`compile_applet`)**: **LOLOS** (`Build succeeded - the applet is compiled`)
- **`npm run lint` (`tsc --noEmit && bun run lint:colors`)**: **LOLOS** (`0 berkas gagal (0 temuan), 12 berkas peringatan (39 temuan), 12 berkas di allowlist`)
- **Kelima berkas batch 2 di `lint:colors`**: **0 temuan**, sudah keluar dari allowlist dan masuk `MIGRATED_FILES`
- **Cek pola terlarang di 5 berkas batch 2**: `ban = 0`, `lit = 0`, `text-accent-strong = 0`, `bg-fg-* = 0`, `[var(--color-* = 0`
- **Cek kebocoran `/dev/palette` di `frontend/dist`**: **BERSIH** (tidak ada referensi `dev/palette`, `PalettePreview`, atau `Pratinjau Palet`, dan tidak ada chunk pratinjau di `frontend/dist/assets`)
- **Pengecekan visual langsung di browser**: tidak dijalankan karena browser headless tidak tersedia di lingkungan ini; mohon periksa tampilan kelima layar/modal tersebut pada mode terang dan gelap sebelum melakukan commit manual.
