# Laporan Fase 2E-2b — Migrasi Layar Katalog ke Token Semantik

Tanggal: `2026-12-20`
Status: **Selesai & terverifikasi** (tanpa perubahan tata letak, radius, animasi, logika, maupun area cetak)

## 1. Ringkasan Sebelum / Sesudah

Baseline P0 diukur langsung dari isi berkas (repositori tanpa `.git`). Hitungan mengecualikan komentar (`//` dan `/* ... */`).

| Berkas | `fam` | `wb` | `dark:` | `var` | `em` |
|---|---:|---:|---:|---:|---:|
| `CatalogBoxesTab.tsx` | 25 → **0** | 0 → **0** | 12 → **0** | 4 → **0** | 3 → **0** |
| `ProductSummaryTable.tsx` | 49 → **0** | 0 → **0** | 24 → **0** | 9 → **0** | 14 → **0** |
| `CatalogBrowseCategoriesTab.tsx` | 69 → **0** | 4 → **0** | 36 → **0** | 8 → **0** | 13 → **0** |
| `CatalogManageTab.tsx` | 147 → **0** | 6 → **0** | 73 → **0** | 22 → **0** | 27 → **0** |
| `CatalogV2Manager.tsx` | 227 → **0** | 12 → **0** | 121 → **0** | 22 → **0** | 51 → **0** |
| **Total** | **517 → 0** | **22 → 0** | **266 → 0** | **65 → 0** | **108 → 0** |

Keterangan metrik:
- `fam`: kelas utilitas keluarga warna Tailwind (`slate`, `emerald`, `rose`, `amber`, dll.).
- `wb`: kelas `bg/text/border-white` atau `black`.
- `dark:`: prefiks `dark:` yang dapat diganti token semantik.
- `var`: utilitas arbitrer `[var(--color-...)]`.
- `em`: kemunculan kelas `emerald-*` (prop komponen seperti `variant="emerald"` / `"emerald-soft"` tidak termasuk kelas utilitas Tailwind).

## 2. Daftar Lengkap Penurunan Aksen (`[KEPUTUSAN]`)

| Berkas | Baris | Sebelum → Sesudah | Konteks |
|---|---:|---|---|
| `CatalogBoxesTab.tsx` | 198 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka jumlah item aktif box |
| `CatalogBrowseCategoriesTab.tsx` | 175 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka stok produk non-kabel |
| `CatalogBrowseCategoriesTab.tsx` | 323 | `text-emerald-700 dark:text-emerald-400` → `text-fg-muted` | Angka stok kategori (mobile) |
| `CatalogBrowseCategoriesTab.tsx` | 329 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka total stok kategori (desktop) |
| `CatalogBrowseCategoriesTab.tsx` | 401 | `text-emerald-500` → `text-fg-muted` | Ikon `Folder` dekoratif pada header kategori terpilih |
| `CatalogManageTab.tsx` | 318 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka stok produk non-kabel |
| `CatalogManageTab.tsx` | 343 | `text-emerald-600 dark:text-emerald-400` → `text-fg-muted` | Eyebrow pengantar & ikon `Sliders` |
| `CatalogManageTab.tsx` | 370, 673, 1007, 1195 | `bg-slate-100 dark:bg-[var(--color-surface-elevated)] text-emerald-600 dark:text-emerald-400` → `bg-inset border border-line text-fg-muted` | Kotak ikon header Kartu 01–04 (pola ikon header netral tunggal) |
| `CatalogManageTab.tsx` | 1142 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka item aktif Storage Box |
| `CatalogV2Manager.tsx` | 820, 832 | `text-emerald-700 dark:text-emerald-400` → `text-fg` | Angka stok utama (`renderProductStockMain`) |
| `CatalogV2Manager.tsx` | 948 | `text-emerald-700 dark:text-emerald-400` → `text-fg-label` | Kode pola validasi ID (`prod.pola_id`) |
| `CatalogV2Manager.tsx` | 2228 | `text-emerald-500 dark:text-emerald-400` → `text-fg-muted` | Ikon `Pencil` dekoratif header modal `Ubah Kategori` |
| `CatalogV2Manager.tsx` | 2311 | `text-emerald-500 dark:text-emerald-400` → `text-fg-muted` | Ikon `ArrowRightLeft` dekoratif header modal `Pindah Produk` |

## 3. Pemetaan Semantik Utama yang Diterapkan

- **Status & kondisi**: `aman` / `Normal` / `Cocok` → `text-success`, `menipis` / `Lock` / peringatan → `text-warning`, `habis` / `Rusak (>0)` / error / hapus / re-auth → `text-danger` (dan `hover:enabled:!bg-danger-soft`, `!border-danger-line`). Nilai Rusak `0` dan `Unlock` → `text-fg-muted`.
- **State aktif / terpilih**: chip satuan aktif → `bg-accent-solid text-on-solid`; baris terpilih/fokus/tercentang → `bg-accent-soft`; kartu opsi mode stok / aturan ID / pindah kategori terpilih → `border-accent bg-accent-soft text-accent-text` (dan `labelClassName="font-semibold text-fg"` pada opsi radio pindah kategori); ikon pilih-semua aktif → `text-accent-text`.
- **Focus ring**: seluruh `focus-visible:ring-emerald-*` → `focus-visible:ring-accent`.
- **Spinner loading**: `CatalogBoxesTab.tsx:124` `text-emerald-500` → `text-accent`.
- **Permukaan & border**: `bg-white dark:bg-[var(--color-surface-elevated)]` pada kartu dropdown 3-kondisi → `bg-elevated`; kartu opsi tidak aktif (`bg-card dark:bg-inset`) → `bg-surface-nested`; header tabel / panel inset → `bg-inset`; pemisah → `border-line-subtle` / `divide-line-subtle`; hover → `hover:bg-hover`.
- **Tanpa `bg-fg` / `text-card` / `text-accent-strong` / keluarga warna terlarang**.

## 4. Pola yang Dilewati

- **Kelas utilitas warna**: tidak ada pola yang dilewati di kelima berkas.
- **Catatan prop komponen (bukan kelas utilitas Tailwind)**: `<Button variant="emerald">` (`CatalogBrowseCategoriesTab.tsx:547`), `<Button variant="emerald-soft">` (`CatalogManageTab.tsx:1149`, `CatalogV2Manager.tsx:1070`), dan `<Radio tone="rose">` (`CatalogV2Manager.tsx:2436`) dibiarkan sesuai kontrak API komponen bersama.

## 5. Perubahan Visual yang Disengaja

1. Angka stok, total stok kategori, dan jumlah item aktif box beralih dari emerald menjadi teks utama/sekunder (`text-fg` / `text-fg-muted`) agar aksen emerald hanya tersisa pada aksi utama, state aktif/terpilih, dan status sukses.
2. Kotak ikon header Kartu 01–04 pada `CatalogManageTab.tsx` diseragamkan ke pola netral tunggal `bg-inset border border-line text-fg-muted`.
3. Eyebrow pengantar `CatalogManageTab.tsx`, ikon `Folder` pada header kategori terpilih (`CatalogBrowseCategoriesTab.tsx`), kode pola ID (`CatalogV2Manager.tsx`), serta ikon modal `Pencil` & `ArrowRightLeft` (`CatalogV2Manager.tsx`) dinetralkan dari emerald.
4. Kartu hover Baru/Normal dan Rusak pada panel dropdown 3-kartu `CatalogV2Manager.tsx` memakai `hover:border-success-line` / `hover:border-danger-line`.

## 6. Sisa Allowlist (`scripts/lint-colors-arbitrary.allowlist.json`)

Allowlist inti `scripts/lint-colors.allowlist.json`: **kosong (`[]`)**.
Allowlist sementara `[var(--color-` berkurang dari **8** menjadi **3 berkas (28 temuan)**:
- `frontend/src/components/SNPatternSettingsModal.tsx` (14 temuan)
- `frontend/src/components/stock/StockInputModal.tsx` (6 temuan)
- `frontend/src/components/TicketIntegrationHub.tsx` (8 temuan)

## 7. Verifikasi

- `compile_applet`: **lolos** (`Build succeeded - the applet is compiled`).
- `lint_applet`: **lolos** (`tsc --noEmit && bun run lint:colors`, inti 0 temuan).
- `npm run build`: **lolos** (`dist/` terbangun, `3048` modul, `1.33s`; catatan: `PalettePreview-*.js` ikut ter-emit karena `NODE_ENV=development` di shell lokal, `vite.config.ts` tidak disentuh).
- `npm run lint`: **lolos** (`tsc --noEmit && npm run lint:colors`).
- `npm run lint:colors`: **lolos** (inti `0` berkas gagal / `0` peringatan / `0` allowlist; `[var(--color-` `0` gagal / `3` berkas peringatan / `28` temuan di allowlist sementara).
- **Dokumen disinkronkan**: `docs/TEMA_DAN_DESAIN.md` (sisa allowlist `8` → `3`), `CHANGELOG.md`, dan `docs/CHANGELOG.md` (`v1.4.2-theme-phase-2e2b`, tanggal `2026-12-20`). `/dev/palette` tidak diubah karena tidak ada alias token baru.

## 8. Pemeriksaan yang Dilewati & Alasannya

- **Backend unit/integration tests**: dilewati karena tidak ada berkas backend, skema DB, atau logika bisnis yang diubah.
- **`npm audit`**: dilewati karena tidak ada perubahan `package.json` atau lockfile.
- **Cek visual manual browser (Terang/Gelap, Mobile/Desktop)**: tidak dapat dijalankan langsung di lingkungan CLI headless; seluruh kelas diganti 1:1 terhadap token `palette.ts`/`@theme inline` selain penurunan aksen yang didokumentasikan pada Bagian 2 & 5.
