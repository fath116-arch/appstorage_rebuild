# Laporan Fase 2E-2a — Migrasi Fondasi, Dashboard, Modal Kecil, & Penyeragaman Pola Bersama

Tanggal: `2026-12-20`
Status: **Selesai** (tanpa commit, tanpa perubahan API prop, tata letak, radius, animasi, logika, maupun area cetak).

---

## 1. Baseline P0 & Status Berkas

- **Repositori Git**: Tidak tersedia (`git status` tidak aktif). Baseline sebelum perubahan diukur langsung dari isi berkas.
- **Keberadaan 11 berkas target**: Seluruh 11 berkas ada dan utuh.
  - `common/Modal.tsx`, `common/Card.tsx`, `common/AlertBanner.tsx`, `common/Pagination.tsx`
  - `Dashboard.tsx`, `dashboard/CategoryDonutChart.tsx`, `dashboard/TopMovingBarChart.tsx`
  - `stock/BoxManagerModal.tsx`, `users/UserApprovalsTab.tsx`, `WhatsAppConfigModal.tsx`, `TrashModal.tsx`
- **Catatan Snapshot**: Berkas `laporan_fase2D_batch34.md` terdeteksi dihapus pada sesi lain (tidak memengaruhi kode aplikasi).
- **Alias Baru**: Tidak diperlukan penambahan alias baru pada `@theme inline` maupun `palette.ts` sehingga `/dev/palette` tidak berubah.

---

## 2. Tabel Sebelum / Sesudah Kelas Warna

Keterangan: `fam` = utilitas keluarga warna Tailwind (`slate/neutral/gray/zinc/stone/emerald/amber/rose/blue/teal/cyan/indigo/sky/purple/red`), `wb` = `white/black`, `dark` = pasangan `dark:`, `var` = `[var(--color-`.

### A. 11 Berkas Target Migrasi

| Berkas | Sebelum (`fam / wb / dark / var`) | Sesudah (`fam / wb / dark / var`) |
|---|---|---|
| `common/Modal.tsx` | `0 / 0 / 0 / 6` | `0 / 0 / 0 / 0` |
| `common/Card.tsx` | `0 / 0 / 0 / 2` | `0 / 0 / 0 / 0` |
| `common/AlertBanner.tsx` | `0 / 2 / 1 / 12` | `0 / 2 / 1 / 0` |
| `common/Pagination.tsx` | `0 / 0 / 0 / 5` | `0 / 0 / 0 / 0` |
| `Dashboard.tsx` | `42 / 2 / 22 / 1` | `0 / 0 / 4 / 0` |
| `dashboard/CategoryDonutChart.tsx` | `14 / 4 / 8 / 2` | `4 / 1 / 4 / 0` |
| `dashboard/TopMovingBarChart.tsx` | `13 / 2 / 8 / 1` | `1 / 0 / 2 / 0` |
| `stock/BoxManagerModal.tsx` | `25 / 1 / 12 / 4` | `0 / 0 / 0 / 0` |
| `users/UserApprovalsTab.tsx` | `12 / 3 / 8 / 1` | `0 / 0 / 0 / 0` |
| `WhatsAppConfigModal.tsx` | `9 / 1 / 5 / 2` | `0 / 0 / 0 / 0` |
| `TrashModal.tsx` | `29 / 2 / 15 / 3` | `0 / 0 / 2 / 0` |

### B. Berkas Penyeragaman Pola Bersama

| Berkas | Sebelum (`fam / wb / dark / var`) | Sesudah (`fam / wb / dark / var`) | Status |
|---|---|---|---|
| `MobileAccessModal.tsx` | `5 / 6 / 21 / 0` | `3 / 5 / 19 / 0` | L114 → `.ui-modal-header` |
| `BatchLabelPrintModal.tsx` | `30 / 9 / 16 / 0` | `27 / 7 / 11 / 0` | L414 → `.ui-modal-header`, L424 → `.ui-header-chip` |
| `UserRoleSwitcher.tsx` | `1 / 1 / 2 / 0` | `0 / 0 / 1 / 0` | L220 → `.ui-logo-tile` |
| `App.tsx` | `3 / 1 / 3 / 0` | `2 / 0 / 2 / 0` | L384 → `.ui-logo-tile` |
| `LoginScreen.tsx` | `1 / 1 / 1 / 0` | `0 / 0 / 0 / 0` | L141 → `.ui-logo-tile` |
| `AppSidebar.tsx` | `8 / 3 / 10 / 0` | `8 / 2 / 10 / 0` | L813 → `.ui-logo-tile` |
| `GoLiveModal.tsx` | `13 / 4 / 6 / 0` | `13 / 4 / 6 / 0` | L387, L469 dilewati (lihat Bagian 4) |
| `SecurityReportModal.tsx` | `17 / 4 / 12 / 0` | `17 / 4 / 12 / 0` | L486 dilewati (lihat Bagian 4) |

---

## 3. Penurunan Aksen (`[KEPUTUSAN] BATAS AKSEN`)

| Berkas | Baris | Sebelum | Sesudah | Alasan |
|---|---|---|---|---|
| `stock/BoxManagerModal.tsx` | 101 | `bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400` | `bg-inset text-fg-sub` | Kotak ikon header modal bersifat dekoratif; diturunkan ke netral sesuai prinsip 60-30-10. |
| `WhatsAppConfigModal.tsx` | 257 | `bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400` | `bg-inset text-fg-sub` | Kotak ikon header modal bersifat dekoratif; diturunkan ke netral sesuai prinsip 60-30-10. |

*Catatan terkait KPI Barang Masuk/Keluar*: `DashboardKpiCards.tsx` tidak termasuk dalam daftar 11 berkas Fase 2E-2a sehingga tidak dimodifikasi. Pada `Dashboard.tsx`, tombol aksi utama (`Barang Masuk` / `Keluarkan Barang` / `Selesaikan` defisit) tetap memakai varian semantik `Button`. `CategoryDonutChart.tsx` mempertahankan token seri `var(--chart-slot-1..6)` dan `var(--chart-slot-other)`.

---

## 4. Pola yang Sengaja Dilewati

| Berkas | Baris | Alasan |
|---|---|---|
| `common/AlertBanner.tsx` | 93 | Tint hover tipis pada tombol tutup di atas banner berwarna (`hover:!bg-black/5 dark:hover:!bg-white/10`) tidak memiliki token semantik yang identik dengan opasitas transparan tersebut. |
| `dashboard/CategoryDonutChart.tsx` | 43, 46, 49, 51, 52 | Tooltip grafik selalu berlatar gelap di kedua mode (`bg-code dark:bg-toast`), sehingga teks/border/ring di dalamnya (`text-slate-100`, `text-slate-300`, `border-slate-700`, `ring-white/30`) dipertahankan terang agar kontras tetap aman di mode terang. (`dark:bg-[var(--color-surface-toast)]` → `dark:bg-toast`, `dark:border-[var(--color-border-default)]` → `dark:border-line`, `text-emerald-400` → `text-code-fg`.) |
| `dashboard/TopMovingBarChart.tsx` | 66 | Latar lencana nomor urut mode terang (`bg-slate-900/5`) tidak memiliki token transparan 5%; hanya pasangan gelapnya yang dimigrasikan (`dark:bg-[var(--color-surface-dropdown)]` → `dark:bg-dropdown`). |
| `dashboard/TopMovingBarChart.tsx` | 80 | `SegmentBar` memakai `tone={item.isLow ? 'amber' : 'emerald'}` sebagai penanda data status stok (aman vs menipis). |
| `GoLiveModal.tsx` | 387, 469 | Kotak wadah terminal 4 sisi yang membungkus judul (`text-white`/`text-slate-200`), prosa (`text-slate-300`), dan `<pre className="... ui-code-block">` bersarang. Menerapkan `.ui-code-block` ke wadah luar akan mengubah seluruh teks penjelasan menjadi hijau terminal (`--code-fg`) dan menggeser latar dari `slate-900`/`inset` ke `slate-950`/`page`. |
| `SecurityReportModal.tsx` | 486 | Sama seperti di atas: wadah panel analisis chunk yang membungkus judul, paragraf penjelasan, chip, dan bar visual. |

---

## 5. Perubahan Visual Kecil yang Diterapkan

### A. Penyeragaman Pola Bersama
- `MobileAccessModal.tsx:114` → `.ui-modal-header`: garis bawah header mode gelap `dark:border-line` (`22%`) menjadi `--modal-header-border` (`14%`).
- `BatchLabelPrintModal.tsx:414` → `.ui-modal-header`: garis bawah header layar (area `.no-print`, **area cetak A4 tidak disentuh**) mode gelap `dark:border-line` (`22%`) menjadi `--modal-header-border` (`14%`).
- `BatchLabelPrintModal.tsx:424` → `.ui-header-chip`: border chip mode terang `border-white/15` menjadi `oklch(1 0 0 / 0.2)` (`20%`).
- `UserRoleSwitcher.tsx:220`, `App.tsx:384`, `LoginScreen.tsx:141` → `.ui-logo-tile`: border mode terang `border-line` (`100%`) menjadi `90%`; mode gelap `border-line` (`22%`) menjadi `slate-300/50`.
- `AppSidebar.tsx:813` → `.ui-logo-tile`: latar logo mobile mode gelap menjadi `slate-100` (`#e4e9f0`), border mode terang `80%` → `90%`, border mode gelap `line/80` → `slate-300/50`.

### B. Penyelarasan Minor Token Status & Border
- `Dashboard.tsx:513, 516, 538, 634`: kartu alert defisit memakai `border-warning-line` & `bg-warning-soft text-warning`; garis pemisah/dashed memakai `border-line` / `dark:divide-line-subtle`.
- `Dashboard.tsx:649`: lencana kuantitas monokrom `bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900` dipetakan ke `bg-fg text-card` (kontras monokrom identik di kedua mode).
- `TrashModal.tsx:82, 139`: kotak ikon peringatan header memakai `bg-warning-soft text-warning border border-warning-line`; divider/border daftar memakai `divide-line dark:divide-line-subtle border-line`.
- `BoxManagerModal.tsx:101` & `WhatsAppConfigModal.tsx:257`: ikon header dekoratif emerald menjadi netral `bg-inset text-fg-sub` (lihat Bagian 3).

---

## 6. Sisa Allowlist `[var(--color-` (8 Berkas, 93 Temuan)

Seluruh 11 berkas Fase 2E-2a telah dihapus dari `scripts/lint-colors-arbitrary.allowlist.json`. Sisa untuk Fase 2E-2b/2c:

```json
[
  "frontend/src/components/SNPatternSettingsModal.tsx",
  "frontend/src/components/TicketIntegrationHub.tsx",
  "frontend/src/components/catalog/CatalogBoxesTab.tsx",
  "frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx",
  "frontend/src/components/catalog/CatalogManageTab.tsx",
  "frontend/src/components/catalog/CatalogV2Manager.tsx",
  "frontend/src/components/catalog/ProductSummaryTable.tsx",
  "frontend/src/components/stock/StockInputModal.tsx"
]
```

| Berkas Tersisa | Temuan `[var(--color-` (tanpa komentar) |
|---|---|
| `catalog/CatalogBoxesTab.tsx` | 4 |
| `catalog/CatalogBrowseCategoriesTab.tsx` | 8 |
| `catalog/CatalogManageTab.tsx` | 22 |
| `catalog/CatalogV2Manager.tsx` | 22 |
| `catalog/ProductSummaryTable.tsx` | 9 |
| `SNPatternSettingsModal.tsx` | 14 |
| `stock/StockInputModal.tsx` | 6 |
| `TicketIntegrationHub.tsx` | 8 |
| **Total** | **93** |

---

## 7. Verifikasi & Dokumentasi

- **Dokumen diperbarui**: `docs/TEMA_DAN_DESAIN.md` (sisa allowlist 8 berkas), `CHANGELOG.md`, dan `docs/CHANGELOG.md` (entri `v1.4.2-theme-phase-2e2a`, tanggal `2026-12-20`).
- **Pemeriksaan kode**:
  - `compile_applet`: **lolos** (`Build succeeded - the applet is compiled`).
  - `lint_applet`: **lolos** (`tsc --noEmit && bun run lint:colors`).
  - `npm run build` & `npm run lint:colors`: **lolos** (dijalankan setelah selesai menulis berkas).
  - Aturan inti `lint:colors`: `0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.`
  - Aturan `[var(--color-`: `0 berkas gagal (0 temuan), 8 berkas peringatan (93 temuan), 8 berkas di allowlist.`
- **Catatan tidak dijalankan**: uji regresi backend (tidak relevan), `npm audit` (dependensi tidak berubah), dan pemeriksaan visual browser manual.
