# Progress Fase 2E-2b — Migrasi Layar Katalog

Tanggal: `2026-12-20`

## Baseline P0 (Sebelum)

| Berkas | fam | wb | dark | var | em |
|---|---:|---:|---:|---:|---:|
| `CatalogBoxesTab.tsx` | 25 | 0 | 12 | 4 | 3 |
| `ProductSummaryTable.tsx` | 49 | 0 | 24 | 9 | 14 |
| `CatalogBrowseCategoriesTab.tsx` | 69 | 4 | 36 | 8 | 13 |
| `CatalogManageTab.tsx` | 147 | 6 | 73 | 22 | 27 |
| `CatalogV2Manager.tsx` | 227 | 12 | 121 | 22 | 51 |

## Selesai

### 1. `CatalogBoxesTab.tsx`
- **Sebelum → Sesudah**: `fam 25→0 | wb 0→0 | dark 12→0 | var 4→0 | em 3→0`
- **Penurunan aksen**:
  - `L198`: `text-emerald-700 dark:text-emerald-400` → `text-fg` (angka jumlah item aktif tetap warna teks utama).
- **Perubahan non-penurunan**:
  - `L124`: `Spinner text-emerald-500` → `text-accent` (indikator proses memuat).
- **Pola dilewati**: tidak ada.

### 2. `ProductSummaryTable.tsx`
- **Sebelum → Sesudah**: `fam 49→0 | wb 0→0 | dark 24→0 | var 9→0 | em 14→0`
- **Penurunan / pemetaan aksen**:
  - `L179, 225, 242, 314, 329`: `focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400` → `focus-visible:ring-accent`.
  - `L225, 260`: angka kondisi **Normal** `text-emerald-700 dark:text-emerald-400` → `text-success` (pemetaan kondisi Normal → `success`).
  - `L244, 266`: angka kondisi **Rusak** (>0) → `text-danger`; nilai 0 `text-slate-400 dark:text-slate-500` → `text-fg-muted`.
  - `L344`: tombol hapus → `text-danger hover:bg-danger-soft focus-visible:ring-danger`.
- **Pola dilewati**: tidak ada.

### 3. `CatalogBrowseCategoriesTab.tsx`
- **Sebelum → Sesudah**: `fam 69→0 | wb 4→0 | dark 36→0 | var 8→0 | em 13→0`
- **Penurunan aksen**:
  - `L175` angka stok produk (non-kabel): `text-emerald-700 dark:text-emerald-400` → `text-fg`
  - `L323` angka stok kategori (mobile): `text-emerald-700 dark:text-emerald-400` → `text-fg-muted`
  - `L329` angka total stok kategori (desktop): `text-emerald-700 dark:text-emerald-400` → `text-fg`
  - `L401` ikon `Folder` dekoratif pada header kategori terpilih: `text-emerald-500` → `text-fg-muted`
- **Pemetaan lain**:
  - Status `habis` → `text-danger`, `menipis` → `text-warning`, `aman` → `text-success` (`L140, 147, 153, 501, 503`).
  - Focus ring `L298, 367` → `focus-visible:ring-accent`.
  - Tombol hapus kategori `L358` → `!text-danger` + `hover:enabled:!bg-danger-soft`.
  - Tombol aksi utama `Pakai` `L547` tetap `<Button variant="emerald">`.
- **Pola dilewati**: tidak ada.
- **Allowlist**: dihapus dari `scripts/lint-colors-arbitrary.allowlist.json`. `lint:colors`: inti 0 temuan, sisa 5 berkas (72 temuan).

### 4. `CatalogManageTab.tsx`
- **Sebelum → Sesudah**: `fam 147→0 | wb 6→0 | dark 73→0 | var 22→0 | em 27→0`
- **Penurunan aksen**:
  - `L318` angka stok produk (non-kabel): `text-emerald-700 dark:text-emerald-400` → `text-fg`
  - `L343` eyebrow label + ikon `Sliders`: `text-emerald-600 dark:text-emerald-400` → `text-fg-muted`
  - `L370, 673, 1007, 1195` kotak ikon header kartu 01–04: `bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400` → `bg-inset border border-line text-fg-muted` (diseragamkan ke pola ikon header netral tunggal)
  - `L1142` angka item aktif box: `text-emerald-700 dark:text-emerald-400` → `text-fg`
- **Pemetaan lain**:
  - Ikon centang pilih-semua aktif `L429, 693, 1027` → `text-accent-text`; tidak aktif → `text-fg-muted`.
  - Baris terpilih/fokus/tercentang `L538, 795, 981, 1114` → `bg-accent-soft`.
  - Focus ring `L793` → `focus-visible:ring-accent`.
  - Ikon `Lock` `L564, 579` → `text-warning`; `Unlock` `L566, 581` → `text-fg-muted`.
  - Tombol hapus `L642, 845, 1165` → `!text-danger` + `hover:enabled:!bg-danger-soft`.
- **Pola dilewati**: tidak ada. (Prop komponen `<Button variant="emerald">` / `"emerald-soft"` tetap karena bukan kelas utilitas Tailwind.)
- **Allowlist**: dihapus dari `scripts/lint-colors-arbitrary.allowlist.json`. `lint:colors`: inti 0 temuan, sisa 4 berkas (50 temuan).

### 5. `CatalogV2Manager.tsx`
- **Sebelum → Sesudah**: `fam 227→0 | wb 12→0 | dark 121→0 | var 22→0 | em 51→0`
- **Penurunan aksen**:
  - `L820, 832` angka stok utama (`renderProductStockMain`, roll kabel & unit): `text-emerald-700 dark:text-emerald-400` → `text-fg`
  - `L948` kode pola validasi ID (`prod.pola_id`): `text-emerald-700 dark:text-emerald-400` → `text-fg-label`
  - `L2228` ikon `Pencil` dekoratif pada header modal `Ubah Kategori`: `text-emerald-500 dark:text-emerald-400` → `text-fg-muted`
  - `L2311` ikon `ArrowRightLeft` dekoratif pada header modal `Pindah Produk`: `text-emerald-500 dark:text-emerald-400` → `text-fg-muted`
- **Pemetaan lain**:
  - Panel dropdown 3-kartu `L848`: `bg-inset border-t border-line-subtle`.
  - Kartu Jumlah Total `L855`: `bg-elevated border-line hover:border-line-strong`; Baru/Normal `L879`: `bg-elevated border-line hover:border-success-line`, teks/ikon `text-success`; Rusak `L901`: `bg-elevated border-line hover:border-danger-line`, teks/ikon `text-danger`.
  - Ikon `Lock` `L925` & `AlertTriangle` `L2378` & kode konfirmasi `L2043`: `text-warning`; `Unlock` `L927`: `text-fg-muted`.
  - Chip satuan stok aktif `L1530`: `bg-accent-solid text-on-solid`; tidak aktif `L1531`: `bg-inset text-fg-sub hover:bg-hover`.
  - Kartu pilihan mode stok / aturan ID / opsi pindah kategori aktif (`L1554, 1571, 1623, 1878, 1893, 2393`): `border-accent bg-accent-soft text-accent-text` (dan `labelClassName="font-semibold text-fg"` pada `L2404`); tidak aktif (`L1555, 1572, 1624`): `border-line bg-surface-nested text-fg-sub hover:bg-hover`; tidak aktif (`L1879, 1894`): `ui-surface-modal-sub text-fg-sub hover:bg-hover`.
  - Validasi pola ID (`L1672, 1689, 1694, 1978, 1995, 2000`): cocok → `text-success`, gagal/error → `text-danger`.
  - Verifikasi re-auth `L2058, 2069`: `text-danger`, `!border-danger-line`.
  - Opsi hapus cascade terpilih `L2430, 2442`: `border-danger bg-danger-soft`, `text-danger`.
- **Pola dilewati**: tidak ada. (Prop komponen `<Button variant="emerald-soft">` `L1070` dan `<Radio tone="rose">` `L2436` tetap karena bukan kelas utilitas Tailwind.)
- **Allowlist**: dihapus dari `scripts/lint-colors-arbitrary.allowlist.json`. `lint:colors`: inti 0 temuan, sisa **3 berkas (28 temuan)**.
