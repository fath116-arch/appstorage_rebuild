# Laporan Fase 2E-1 — Token & Kelas Pola Warna Bersama

Tanggal: `2026-12-20`
Status: **Selesai** (tanpa commit, tanpa perubahan tata letak/DOM/radius/animasi/logika/area cetak, tanpa mengubah `vite.config.ts` atau `package.json`).

---

## 1. Baseline P0 & Temuan Lingkungan

- **Repositori Git**: Tidak tersedia (`git status` → `fatal: not a git repository`). Baseline sebelum perubahan diukur langsung dari isi berkas.
- **`NODE_ENV`**: `"development"` di shell lokal.
- **Emisi `PalettePreview` pada Build**:
  - `npm run build` di shell lokal (`NODE_ENV="development"`) **mengeluarkan** chunk `PalettePreview`:
    - Sebelum edit: `frontend/dist/assets/PalettePreview-DHajqks-.js` (`25.91 kB │ gzip: 5.57 kB`).
    - Sesudah edit: `frontend/dist/assets/PalettePreview-BIhHztEI.js` (`28.58 kB │ gzip: 6.03 kB`; kenaikan `+2.67 kB` berasal dari kartu pratinjau "Pola Warna Bersama (Fase 2E-1)" dan tone `accent`/`neutral`).
  - `compile_applet` (lingkungan build terkelola) **tidak mengeluarkan** file `PalettePreview` di `frontend/dist/assets/` (`assets: []`).
  - Sesuai aturan tugas, `vite.config.ts` dan `package.json` tidak diubah.
- **Berkas Terhapus (dari sesi lain)**: `DownloadModal.tsx`, `DataRestoreModal.tsx`, dan `projectDownloader.ts` sudah tidak ada di workspace pada saat Fase 2E-1 dijalankan.
- **Baseline Build & Lint Awal**:
  - `npm run lint` (`tsc --noEmit && npm run lint:colors`) lolos: `0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.`
  - `npm run build` lolos dalam `1.31s` (PWA precache `73 entries`).

---

## 2. Role Token Baru (`frontend/src/theme/palette.ts`)

14 role baru ditambahkan ke `roles.light` dan `roles.dark` dengan nilai OKLCH persis mengikuti kelas Tailwind yang digantikan:

| Role | Light | Dark | Asal Kelas |
|---|---|---|---|
| `surface-nested` | `oklch(1 0 0)` (`WHITE`) | `oklch(0.299 0.028 259.112)` (`#252e3c`) | `bg-card dark:bg-inset` |
| `modal-header-bg` | `ln[900]` (`oklch(0.208 0.042 265.755)`) | `oklch(0.299 0.028 259.112)` (`#252e3c`) | `bg-slate-900 dark:bg-inset` |
| `modal-header-border` | `ln[800]` (`oklch(0.279 0.041 260.031)`) | `color-mix(in oklch, oklch(0.711 0.035 256.788) 14%, transparent)` | `border-slate-800 dark:border-line-subtle` |
| `on-modal-header` | `oklch(1 0 0)` (`WHITE`) | `oklch(1 0 0)` (`WHITE`) | `text-white` (tanpa `dark:text-white`) |
| `header-chip-bg` | `oklch(1 0 0 / 0.1)` | `dn[800]` (`oklch(0.308 0.029 262.819)`) | `bg-white/10 dark:bg-elevated` |
| `header-chip-border` | `oklch(1 0 0 / 0.2)` | `color-mix(in oklch, oklch(0.711 0.035 256.788) 22%, transparent)` | `border-white/20 dark:border-line` |
| `header-chip-fg` | `ln[200]` (`oklch(0.929 0.013 255.508)`) | `dn[300]` (`oklch(0.857 0.021 254.928)`) | `text-slate-200 dark:text-fg-sub` |
| `header-icon-border` | `oklch(1 0 0 / 0.15)` | `color-mix(in oklch, oklch(0.711 0.035 256.788) 22%, transparent)` | `border-white/15 dark:border-line` |
| `header-icon-fg` | `ln[200]` (`oklch(0.929 0.013 255.508)`) | `oklch(0.766 0.03 256.507)` (`#a7b4c6`) | `text-slate-200 dark:text-fg-muted` |
| `code-bg` | `ln[950]` (`oklch(0.129 0.042 264.695)`) | `dn[950]` (`oklch(0.23 0.019 262.111)`) | `bg-slate-950 dark:bg-page` |
| `code-fg` | `la[400]` (`oklch(0.704 0.082 164.116)`) | `da[400]` (`oklch(0.76 0.077 163.721)`) | `text-emerald-400 dark:text-emerald-400` |
| `code-border` | `ln[800]` (`oklch(0.279 0.041 260.031)`) | `color-mix(in oklch, oklch(0.711 0.035 256.788) 14%, transparent)` | `border-slate-800 dark:border-line-subtle` |
| `logo-tile-bg` | `oklch(1 0 0)` (`WHITE`) | `dn[100]` (`oklch(0.932 0.011 256.697)`) | `bg-white dark:bg-slate-100` |
| `logo-tile-border` | `color-mix(in oklch, oklch(0.916 0.016 257.199) 90%, transparent)` | `color-mix(in oklch, oklch(0.857 0.021 254.928) 50%, transparent)` | `border-line/90 dark:border-slate-300/50` |

### Alias `@theme inline` Pelengkap (`frontend/src/index.css`)

Selain 14 alias untuk role baru di atas, ditambahkan 12 alias untuk role yang sudah ada di `palette.ts` agar utilitas `[var(--color-...)]` dapat dihapus sepenuhnya dari berkas yang sudah dimigrasikan:

`dropdown`, `input`, `success-hover`, `warning-hover`, `danger-hover`, `info-hover`, `btn-secondary-bg`, `btn-secondary-hover`, `btn-secondary-fg`, `btn-outline-bg`, `btn-outline-hover`, `btn-ghost-hover`.

---

## 3. Kelas Pola Warna Bersama & `StatusPill`

### Kelas CSS (`frontend/src/index.css`)

| Kelas | Properti | Token yang Dipakai |
|---|---|---|
| `.ui-modal-header` | `background-color`, `border-bottom-color`, `color` | `--modal-header-bg`, `--modal-header-border`, `--on-modal-header` |
| `.ui-header-chip` | `background-color`, `border-color`, `color` | `--header-chip-bg`, `--header-chip-border`, `--header-chip-fg` |
| `.ui-header-icon` | `background-color`, `border-color`, `color` | `--header-chip-bg`, `--header-icon-border`, `--header-icon-fg` |
| `.ui-code-block` | `background-color`, `color`, `border-color` | `--code-bg`, `--code-fg`, `--code-border` |
| `.ui-logo-tile` | `background-color`, `border-color` | `--logo-tile-bg`, `--logo-tile-border` |
| `bg-surface-nested` | utilitas Tailwind via `@theme inline` | `--surface-nested` |

### `StatusPill` (`frontend/src/components/common/CardKit.tsx`)

- Ditambahkan `tone="accent"` (`bg-accent-soft text-accent-text`, border `border-success-line`) dan `tone="neutral"` (`bg-inset text-fg-muted`, border `border-line`).
- Tone `emerald` dan `slate` **tidak diubah**.
- Pemanggil di `UserRoleSwitcher.tsx` (baris 307–323) diperbarui ke `accent`/`neutral` tanpa override `!bg-*/!text-*/!border-*`.
- `frontend/src/dev/PalettePreview.tsx` diperbarui untuk menampilkan tone `accent` dan `neutral` serta kartu pratinjau "Pola Warna Bersama (Fase 2E-1)".

---

## 4. Ringkasan Penerapan Pola Bersama

| Pola / Kelas | Total | Lokasi (`berkas:baris`) |
|---|---|---|
| `.ui-modal-header` | **3** | `GoLiveModal.tsx:95`, `SecurityReportModal.tsx:218`, `StockInOutModal.tsx:558` |
| `.ui-header-icon` | **4** | `GoLiveModal.tsx:97`, `MobileAccessModal.tsx:116`, `StockInOutModal.tsx:560`, `BatchLabelPrintModal.tsx:416` |
| `.ui-header-chip` | **4** | `GoLiveModal.tsx:105`, `MobileAccessModal.tsx:124`, `SecurityReportModal.tsx:228, 492` |
| `.ui-code-block` | **3** | `GoLiveModal.tsx:399, 406, 474` |
| `.ui-logo-tile` | **3** | `Navbar.tsx:402`, `AppSidebar.tsx:520, 575` |
| `bg-surface-nested` | **5** | `StockInOutModal.tsx:671, 968`, `stock/BoxContentModal.tsx:639`, `catalog/CableRollsModal.tsx:643`, `catalog/CatalogImportModal.tsx:409` |
| `StatusPill` `accent`/`neutral` | **1** berkas pemanggil | `UserRoleSwitcher.tsx:307–323` |

Total penerapan kelas pola bersama: **22** titik penggantian pada 10 berkas (ditambah `StatusPill` pada `UserRoleSwitcher.tsx`).

---

## 5. Lokasi yang Sengaja Dilewati (Bukan Kecocokan Persis)

| Berkas | Baris | Alasan |
|---|---|---|
| `MobileAccessModal.tsx` | 114 | Menggunakan `dark:border-line` (alpha 22%), bukan `dark:border-line-subtle` (alpha 14%) seperti `.ui-modal-header`. |
| `BatchLabelPrintModal.tsx` | 414 | Menggunakan `dark:border-line` (bukan `dark:border-line-subtle`) dan judul memakai `text-white dark:text-fg`. |
| `BatchLabelPrintModal.tsx` | 424 | Menggunakan `border-white/15`, bukan `border-white/20` seperti `.ui-header-chip`. |
| `GoLiveModal.tsx` | 387, 469 | Kotak wadah terminal dengan border 4 sisi `border-slate-800 dark:border-line`, bukan header modal. |
| `SecurityReportModal.tsx` | 486 | Kotak wadah terminal dengan border 4 sisi `border-slate-800 dark:border-line`, bukan header modal. |
| `SecurityReportModal.tsx` | 438 | Menggunakan `bg-card/70 dark:bg-inset` (opasitas 70% di mode terang), berbeda dari `bg-surface-nested` (100% solid). |
| `SecurityReportModal.tsx` | 470 | Menggunakan `bg-slate-900 dark:bg-code` tanpa border, bukan `.ui-code-block` (`bg-slate-950 dark:bg-page` + border). `dark:bg-[var(--color-surface-code)]` tetap dirapikan menjadi `dark:bg-code`. |
| `users/RoleMatrixTab.tsx` | 128, 133 | `AlertBanner` memakai `!bg-code dark:!bg-inset` dan `<code>` inline memakai `bg-slate-800 dark:bg-elevated text-slate-100`, bukan `.ui-code-block`. |
| `UserRoleSwitcher.tsx` | 220 | Menggunakan `border border-line` (tanpa `dark:border-slate-300/50`), berbeda dari `.ui-logo-tile`. |
| `App.tsx` | 384 | Menggunakan `border border-line` (tanpa `dark:border-slate-300/50`), berbeda dari `.ui-logo-tile`. |
| `LoginScreen.tsx` | 141 | Menggunakan `border border-line` (tanpa `dark:border-slate-300/50`), berbeda dari `.ui-logo-tile`. |
| `AppSidebar.tsx` | 813 | Menggunakan `bg-white border border-line/80` (tanpa `dark:bg-slate-100`), berbeda dari `.ui-logo-tile`. |
| `GoLiveModal.tsx` | 193, 291, 326, 361 | Override `!text-accent-text` berada pada `<Button variant="link">`, bukan `<StatusPill>`. |

---

## 6. Perbandingan Jumlah Kelas Warna (Sebelum → Sesudah)

Keterangan: `fam` = utilitas keluarga warna Tailwind (`slate/neutral/gray/zinc/stone/emerald/amber/rose/blue/teal/cyan/indigo/sky/purple/red`), `wb` = `white/black`, `dark` = pasangan `dark:`, `var` = `[var(--color-`.

| Berkas | Sebelum (`fam / wb / dark / var`) | Sesudah (`fam / wb / dark / var`) |
|---|---|---|
| `GoLiveModal.tsx` | `26 / 9 / 20 / 13` | `13 / 4 / 6 / 0` |
| `MobileAccessModal.tsx` | `7 / 10 / 27 / 12` | `5 / 6 / 21 / 0` |
| `SecurityReportModal.tsx` | `21 / 9 / 20 / 15` | `17 / 4 / 12 / 0` |
| `StockInOutModal.tsx` | `5 / 6 / 7 / 0` | `2 / 3 / 0 / 0` |
| `BatchLabelPrintModal.tsx` | `31 / 11 / 19 / 0` | `30 / 9 / 16 / 0` |
| `stock/BoxContentModal.tsx` | `0 / 0 / 1 / 0` | `0 / 0 / 0 / 0` |
| `catalog/CableRollsModal.tsx` | `6 / 0 / 1 / 0` | `6 / 0 / 0 / 0` |
| `catalog/CatalogImportModal.tsx` | `0 / 0 / 1 / 0` | `0 / 0 / 0 / 0` |
| `users/RoleMatrixTab.tsx` | `8 / 0 / 10 / 0` | `8 / 0 / 10 / 0` |
| `Navbar.tsx` | `6 / 1 / 20 / 9` | `4 / 0 / 18 / 0` |
| `AppSidebar.tsx` | `12 / 5 / 14 / 27` | `8 / 3 / 10 / 0` |
| `UserRoleSwitcher.tsx` | `1 / 1 / 2 / 6` | `1 / 1 / 2 / 0` |
| `App.tsx` | `3 / 1 / 3 / 0` | `3 / 1 / 3 / 0` |
| `LoginScreen.tsx` | `1 / 1 / 1 / 0` | `1 / 1 / 1 / 0` |
| `MobileInputScanSheet.tsx` | `7 / 3 / 7 / 6` | `7 / 3 / 7 / 0` |
| `common/Tabs.tsx` | `2 / 4 / 12 / 5` | `2 / 4 / 12 / 0` |
| `common/CardKit.tsx` | `42 / 3 / 29 / 12` | `42 / 3 / 29 / 0` |
| `ThemeSelector.tsx` | `— / — / — / 4` | `3 / 1 / 5 / 0` |
| `ToastContainer.tsx` | `— / — / — / 4` | `9 / 6 / 7 / 0` |
| `common/Button.tsx` | `— / — / — / 19` | `3 / 1 / 2 / 0` |
| `common/Checkbox.tsx` | `— / — / — / 3` | `0 / 0 / 1 / 0` |
| `common/ConfirmDeleteModal.tsx` | `— / — / — / 4` | `4 / 0 / 1 / 0` |
| `common/DataSyncStatus.tsx` | `— / — / — / 1` | `13 / 0 / 3 / 0` |
| `common/FormControls.tsx` | `— / — / — / 4` | `2 / 0 / 2 / 0` |
| `common/Radio.tsx` | `— / — / — / 3` | `0 / 1 / 1 / 0` |
| `common/Switch.tsx` | `— / — / — / 2` | `1 / 1 / 2 / 0` |
| `common/Table.tsx` | `— / — / — / 6` | `0 / 0 / 0 / 0` |

*Catatan: untuk 10 berkas terbawah, metrik baseline awal `fam / wb / dark` tidak direkam sebelum penyuntingan sehingga ditulis `—`; kolom `var` diverifikasi bersih dari sebelum edit ke `0` sesudah edit. Seluruh 27 berkas di atas kini memiliki `var = 0`.*

---

## 7. Aturan Lint `[var(--color-` & Allowlist Sementara

- `scripts/lint-colors.mjs` diperbarui untuk memindai pola `/\[var\(--color-/g` (`arbitrary-color-var`) secara terpisah dari aturan inti (`hex`, `func`, `banned-class`, `accent-strong-text`).
- `scripts/lint-colors.allowlist.json` tetap **kosong (`[]`)**.
- Pengecualian hex cetak/QR pada `MobileAccessModal.tsx` dan `BatchLabelPrintModal.tsx` **tidak diubah**.
- `scripts/lint-colors-arbitrary.allowlist.json` dibuat berisi **19 berkas** belum dimigrasikan (`132` temuan setelah pengabaian komentar oleh `scripts/lint-colors.mjs`):

```json
[
  "frontend/src/components/Dashboard.tsx",
  "frontend/src/components/SNPatternSettingsModal.tsx",
  "frontend/src/components/TicketIntegrationHub.tsx",
  "frontend/src/components/TrashModal.tsx",
  "frontend/src/components/WhatsAppConfigModal.tsx",
  "frontend/src/components/catalog/CatalogBoxesTab.tsx",
  "frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx",
  "frontend/src/components/catalog/CatalogManageTab.tsx",
  "frontend/src/components/catalog/CatalogV2Manager.tsx",
  "frontend/src/components/catalog/ProductSummaryTable.tsx",
  "frontend/src/components/common/AlertBanner.tsx",
  "frontend/src/components/common/Card.tsx",
  "frontend/src/components/common/Modal.tsx",
  "frontend/src/components/common/Pagination.tsx",
  "frontend/src/components/dashboard/CategoryDonutChart.tsx",
  "frontend/src/components/dashboard/TopMovingBarChart.tsx",
  "frontend/src/components/stock/BoxManagerModal.tsx",
  "frontend/src/components/stock/StockInputModal.tsx",
  "frontend/src/components/users/UserApprovalsTab.tsx"
]
```

---

## 8. Pemeriksaan Paritas Visual (Mode Terang & Gelap)

Pemeriksaan dilakukan secara statis dari pemetaan CSS variable dan definisi OKLCH di `palette.ts` + `index.css` (pengecekan tangkapan layar browser tidak dilakukan di lingkungan CLI headless ini):

- **Header modal (`.ui-modal-header`)**:
  - Terang: `bg-slate-900` → `--modal-header-bg` (`ln[900]`), `border-slate-800` → `--modal-header-border` (`ln[800]`), `text-white` → `--on-modal-header` (`WHITE`).
  - Gelap: `dark:bg-inset` → `oklch(0.299 0.028 259.112)`, `dark:border-line-subtle` → `14%` `DARK_BORDER_BASE`, `text-white` polos (tidak terpengaruh aturan `.dark\:text-white` di `index.css:349`) → `WHITE`.
- **Chip & ikon header (`.ui-header-chip`, `.ui-header-icon`)**: nilai terang/gelap identik (`white/10`, `white/20`, `white/15`, `slate-200` ↔ `elevated`, `line`, `fg-sub`, `fg-muted`).
- **Blok kode (`.ui-code-block`)**: identik (`slate-950` / `emerald-400` / `slate-800` terang; `page` / `emerald-400` / `line-subtle` gelap).
- **Kotak logo (`.ui-logo-tile`)**: identik (`WHITE` / `border-line/90` terang; `slate-100` / `slate-300/50` gelap).
- **Kartu modal bersarang (`bg-surface-nested`)**: identik (`WHITE` terang; `oklch(0.299 0.028 259.112)` gelap).
- **Penggantian `[var(--color-...)]` → `@theme inline`**: seluruh kelas pengganti merujuk ke variabel CSS yang sama persis (mis. `bg-input` → `--input` ← `--color-surface-input`).
- **Area cetak**: `.print-sheet`, label QR A4, isi cetak `PrintReportModal`, `PrintDocumentModal`, dan `WeeklyReport` tidak disentuh.

---

## 9. Hasil Verifikasi & Sinkronisasi Dokumen

- **Dokumen diperbarui**:
  - `docs/TEMA_DAN_DESAIN.md` (daftar 14 role baru, 12 alias pelengkap, 5 kelas bersama, `StatusPill` `accent`/`neutral`, dan aturan lint `[var(--color-`).
  - `CHANGELOG.md` dan `docs/CHANGELOG.md` (entri `v1.4.2-theme-phase-2e1` bertanggal `2026-12-20`).
- **Verifikasi yang dijalankan**:
  - `compile_applet`: **lolos** (`Build succeeded - the applet is compiled`).
  - `lint_applet`: **lolos** (`tsc --noEmit && bun run lint:colors`).
  - `npm run build`: **lolos** (`✓ built in 1.32s`, PWA precache `73 entries`).
  - `npm run lint` (`tsc --noEmit && npm run lint:colors`): **lolos**
    - Aturan inti: `0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.`
    - Aturan `[var(--color-`: `0 berkas gagal (0 temuan), 19 berkas peringatan (132 temuan), 19 berkas di allowlist.`
- **Verifikasi tidak dijalankan**: uji regresi backend (tidak relevan karena perubahan hanya token CSS/UI frontend), `npm audit` (dependensi tidak berubah), serta cek tangkapan layar visual browser manual.
