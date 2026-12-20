# Laporan Fase 2D — Batch 3+4 (`reports-dashboard` + `users-wa-settings`) & Penutup Fase 2D

## 1. Ringkasan
Seluruh **12 berkas** laporan, dasbor, pengguna, WhatsApp, dan pemeriksaan sistem pada batch 3+4 telah dimigrasikan ke token semantik (`docs/TEMA_DAN_DESAIN.md` bagian 1.C + alias batch 2) tanpa mengubah tata letak, radius, animasi, logika, maupun area cetak A4 (`BatchLabelPrintModal.tsx`). Seluruh **39 temuan `lint:colors`** bersih menjadi **`0`**, dan **Penutup Fase 2D** telah dilaksanakan: `scripts/lint-colors.allowlist.json` dikosongkan (`[]`), `MIGRATED_FILES` disederhanakan agar seluruh `frontend/src` diawasi ketat, pengecualian cetak/QR terarah ditambahkan untuk `BatchLabelPrintModal.tsx`, serta `AGENTS.md`, `docs/TEMA_DAN_DESAIN.md`, `CHANGELOG.md`, dan `docs/CHANGELOG.md` telah diperbarui. **Tidak ada commit git yang dibuat** sesuai instruksi.

**Berkas target yang dimigrasikan (12):**
- `frontend/src/components/TransactionHistory.tsx`
- `frontend/src/components/BatchLabelPrintModal.tsx` *(chrome layar saja; area cetak A4 & QR dipertahankan)*
- `frontend/src/components/ChecklistView.tsx`
- `frontend/src/components/WeeklyReport.tsx`
- `frontend/src/components/dashboard/TrendAreaChart.tsx`
- `frontend/src/components/users/UserActivityLogsTab.tsx`
- `frontend/src/components/users/UserManagementTab.tsx`
- `frontend/src/components/users/RoleMatrixTab.tsx`
- `frontend/src/components/whatsapp/WaConfigTab.tsx`
- `frontend/src/components/whatsapp/WaLogsTab.tsx`
- `frontend/src/components/whatsapp/WaThresholdsTab.tsx`
- `frontend/src/components/settings/SystemCheckPanel.tsx`

**Berkas pendukung & Penutup Fase 2D:**
- `frontend/src/index.css`: penambahan 3 alias `@theme inline` (`--color-toast`, `--color-chart-inflow`, `--color-chart-outflow`).
- `frontend/src/dev/PalettePreview.tsx`: penambahan 3 ubin pratinjau alias baru (`toast`, `chart-inflow`, `chart-outflow`).
- `scripts/lint-colors.allowlist.json`: dikosongkan menjadi `[]` (`12 → 0` berkas tersisa).
- `scripts/lint-colors.mjs`: penyederhanaan `MIGRATED_FILES` dan penambahan `FILE_HEX_EXCEPTIONS` terarah untuk `BatchLabelPrintModal.tsx`.
- `AGENTS.md`: pembaruan Invarian #3 (sumber warna `frontend/src/theme/palette.ts`, token semantik wajib, `bg-slate-900/950` bukan lagi aturan).
- `docs/TEMA_DAN_DESAIN.md`: dokumentasi alias Batch 2 + Batch 3+4 dan catatan Penutup Fase 2D.
- `CHANGELOG.md` & `docs/CHANGELOG.md`: pencatatan entri `[v1.4.2-theme-phase-2d-complete]` (`2026-12-19`).

---

## 2. Status Pelanggaran Awal Saat Dilanjutkan (Langkah P0)
- **Kondisi Git**: direktori `.git` tidak tersedia di lingkungan container (`fatal: not a git repository`), sehingga `git status`, `git diff --stat`, `git log -3`, dan `git show HEAD:<berkas>` tidak dapat dijalankan. Angka **"sebelum"** seluruhnya diukur langsung dari isi berkas pada disk sebelum pengeditan batch 3+4 dimulai (cocok persis dengan target perintah tugas: `7/6/2/2/2/4/4/2/4/2/2/2` = **39 temuan `lint:colors`**).
- **Status 12 berkas saat dilanjutkan**: seluruh **12 berkas berstatus `BELUM`** (belum ada migrasi parsial), dan seluruhnya masih tercatat di `scripts/lint-colors.allowlist.json`.
- **Status Penutup Fase 2D saat dilanjutkan**: seluruhnya belum dikerjakan (`allowlist` berisi 12 berkas, `MIGRATED_FILES` masih berisi 32 berkas dari Fase 2B/2C/2D batch 1–2, Invarian #3 `AGENTS.md` masih menyebut `bg-slate-900/950` / kode hex lama). `package.json` sudah memiliki `"lint": "tsc --noEmit && npm run lint:colors"` (bukan `bun`).
- **Berkas yang diselesaikan pada sesi ini**: seluruh 12 berkas target, `index.css`, `PalettePreview.tsx`, dan seluruh item Penutup Fase 2D.

---

## 3. Alias Token Baru di `frontend/src/index.css` (`@theme inline`)
Seluruh alias baru merujuk langsung ke variabel CSS yang sudah tersedia pada `roles.light` / `roles.dark` di `frontend/src/theme/palette.ts` (tanpa menambah nilai literal warna):

| Alias Tailwind | Sumber Variabel | Kegunaan |
|---|---|---|
| `--color-toast` | `var(--toast)` | Latar tooltip grafik (`TrendAreaChart.tsx`) & permukaan mengambang |
| `--color-chart-inflow` | `var(--chart-inflow)` | Warna seri & legenda **Barang Masuk** (`TrendAreaChart.tsx`) |
| `--color-chart-outflow` | `var(--chart-outflow)` | Warna seri & legenda **Barang Keluar** (`TrendAreaChart.tsx`) |

Ketiganya telah ditambahkan ke kartu pratinjau **`Alias Permukaan & Garis (Batch 2)`** di `frontend/src/dev/PalettePreview.tsx` (`/dev/palette`).

---

## 4. Tabel Sebelum vs Sesudah per Berkas

| Berkas | `fam` | `fam+wb` | `ban` | `lit` | `lint:colors` | `text-accent-strong` | `bg-fg-*` | `[var(--color-*` | `dark:` | `emerald` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `TransactionHistory.tsx` | 110 → 0 | 120 → 0 | 7 → 0 | 0 → 0 | 7 → 0 | 0 → 0 | 0 → 0 | 2 → 0 | 60 → 0 | 11 → 0 |
| `BatchLabelPrintModal.tsx` | 92 → 31 | 101 → 42 | 0 → 0 | 6 → 6* | 6 → 0* | 0 → 0 | 0 → 0 | 0 → 0 | 0 → 19 | 24 → 3 |
| `ChecklistView.tsx` | 135 → 2 | 143 → 3 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 5 → 0 | 71 → 4 | 27 → 0 |
| `WeeklyReport.tsx` | 118 → 0 | 120 → 0 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 2 → 0 | 61 → 1 | 10 → 0 |
| `dashboard/TrendAreaChart.tsx` | 23 → 0 | 25 → 0 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 2 → 0 | 9 → 0 | 4 → 0 |
| `users/UserActivityLogsTab.tsx` | 65 → 0 | 69 → 0 | 4 → 0 | 0 → 0 | 4 → 0 | 0 → 0 | 0 → 0 | 5 → 0 | 37 → 5 | 8 → 0 |
| `users/UserManagementTab.tsx` | 30 → 0 | 34 → 0 | 4 → 0 | 0 → 0 | 4 → 0 | 0 → 0 | 0 → 0 | 2 → 0 | 17 → 1 | 2 → 0 |
| `users/RoleMatrixTab.tsx` | 28 → 8 | 29 → 8 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 4 → 0 | 12 → 10 | 6 → 0 |
| `whatsapp/WaConfigTab.tsx` | 79 → 0 | 92 → 0 | 4 → 0 | 0 → 0 | 4 → 0 | 0 → 0 | 0 → 0 | 5 → 0 | 47 → 5 | 6 → 0 |
| `whatsapp/WaLogsTab.tsx` | 20 → 0 | 20 → 0 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 0 → 0 | 10 → 0 | 2 → 0 |
| `whatsapp/WaThresholdsTab.tsx` | 40 → 0 | 44 → 0 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 3 → 0 | 22 → 0 | 4 → 0 |
| `settings/SystemCheckPanel.tsx` | 117 → 0 | 123 → 0 | 2 → 0 | 0 → 0 | 2 → 0 | 0 → 0 | 0 → 0 | 2 → 0 | 61 → 2 | 15 → 0 |
| **Total** | **857 → 41 (-95,2%)** | **920 → 53 (-94,2%)** | **33 → 0 (-100%)** | **6 → 6*** | **39 → 0 (-100%)** | **0 → 0** | **0 → 0** | **32 → 0 (-100%)** | **407 → 47 (-88,5%)** | **119 → 3 (-97,5%)** |

*\*Enam literal warna di `BatchLabelPrintModal.tsx` seluruhnya berada di area cetak A4 / QR SVG (`#000` L152, `#fff` L230, `#ffffff` L368/382/395, `#111` L620) dan dicatat sebagai pengecualian terarah `FILE_HEX_EXCEPTIONS` di `scripts/lint-colors.mjs`.*  
*(Catatan tambahan: `bg-slate-900` / `dark:bg-elevated` / `dark:bg-inset` yang dipertahankan pada chrome header gelap atau permukaan bersarang dirinci di Bagian 6. Nilai `[var(--color-*` awal diukur ulang lewat inspeksi file karena bug escaping pada perintah awal.)*

---

## 5. Daftar Penurunan Emerald & Aksen Dekoratif (Batas 60-30-10)

| Berkas | Baris | Elemen | Sebelum | Sesudah |
|---|---:|---|---|---|
| `TransactionHistory.tsx` | 229 | KPI `Barang Masuk` (`valueClass`) | `text-emerald-600 dark:text-emerald-400` | `text-fg` |
| `TransactionHistory.tsx` | 378 | Hover nama item | `group-hover:text-blue-600 dark:group-hover:text-emerald-400` | `group-hover:text-accent-text` |
| `BatchLabelPrintModal.tsx` | 416 | Kotak ikon header | Aksen emerald/cerah | `bg-white/10 border border-white/15 text-slate-200 dark:bg-elevated dark:border-line dark:text-fg-muted` |
| `BatchLabelPrintModal.tsx` | 424 | Badge dimensi label | Aksen dekoratif | `bg-white/10 border border-white/15 text-slate-200 dark:bg-elevated dark:border-line dark:text-fg-sub` |
| `BatchLabelPrintModal.tsx` | — | Kotak ringkasan sidebar | Nuansa emerald dekoratif | `border-line bg-card dark:bg-elevated text-fg` (netral) |
| `ChecklistView.tsx` | 591 | KPI siap (`valueClass`) | `text-emerald-600 dark:text-emerald-400` | `text-fg` |
| `ChecklistView.tsx` | 879 | Tombol `Cek Tas Ini` | `variant="emerald"` | `variant="outline"` |
| `ChecklistView.tsx` | 942 | Jumlah barang di tas | `text-emerald-700 dark:text-emerald-400` | `text-fg-label` |
| `ChecklistView.tsx` | 1110 | Ikon fase Keberangkatan | `text-emerald-400` | `text-slate-300` |
| `ChecklistView.tsx` | 1118 | Ikon fase Kepulangan | `text-emerald-200` | `text-on-solid/85` |
| `ChecklistView.tsx` | 1213 | Ikon `Daftar Isi Tas` | `text-blue-600 dark:text-blue-400` | `text-fg-muted` |
| `WeeklyReport.tsx` | — | KPI `Barang Masuk` (`valueClass`) | `text-emerald-600 dark:text-emerald-400` | `text-fg` |
| `WeeklyReport.tsx` | 439 | Ikon jam server `Clock` | `text-blue-600 dark:text-blue-400` | `text-fg-muted` |
| `WeeklyReport.tsx` | 458 | Nilai jam WIB server | `text-emerald-700 dark:text-emerald-400` | `text-fg` |
| `users/RoleMatrixTab.tsx` | — | `badgeTone` Developer | `'cyan'` | `'info'` |
| `users/UserManagementTab.tsx` | — | `StatusPill` Developer / Fitur Kustom | `'cyan'` / `'indigo'` | `'info'` / `'slate'` |
| `users/UserManagementTab.tsx` | 311 | Kotak ikon header modal | `indigo-*` | `bg-inset border border-line text-fg-muted` |
| `users/UserActivityLogsTab.tsx` | — | `ACTION_META_MAP` (`ubah_akses_fitur`) & ringkasan Akun | `blue-*` | `text-info` |
| `whatsapp/WaConfigTab.tsx` | 308 | Jumlah slot aktif | `text-emerald-700 dark:text-emerald-400` | `text-fg-label` |
| `whatsapp/WaConfigTab.tsx` | 386 | Kotak ikon header Dual Gateway | `indigo-*` | `bg-inset border border-line text-fg-muted` |
| `settings/SystemCheckPanel.tsx` | 321 | Ikon `Layers` Mode Demo | `text-sky-600 dark:text-sky-400` | `text-fg-muted` |
| `settings/SystemCheckPanel.tsx` | 395 | Angka data terlindungi | `text-emerald-700 dark:text-emerald-400` | `text-fg` |
| `settings/SystemCheckPanel.tsx` | 419 | Ikon `ShieldCheck` diagnostik login | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| `settings/SystemCheckPanel.tsx` | — | Teks perintah `<code>` CLI | `text-slate-900 dark:text-emerald-400` | `text-fg` |

*(Pemakaian aksen emerald/success yang dipertahankan: aksi utama seperti `bg-accent-solid-hover` / `variant="emerald"` tombol simpan/cetak pada `BatchLabelPrintModal.tsx` dan `ChecklistView.tsx` L833/L1296, status aktif/terpilih seperti `border-accent bg-accent-soft` / `text-accent-text`, dan status semantik `success-*` / `StatusPill tone="emerald"` seperti L596/L1001/L1246 `ChecklistView.tsx`.)*

---

## 6. Pola yang Dilewati (Tidak Dipaksa)

| Berkas | Baris | Kelas / Nilai | Alasan |
|---|---:|---|---|
| `BatchLabelPrintModal.tsx` | 152, 230, 257–346, 368, 382, 395, 607, 614, 620 | `#000`, `#fff`, `#ffffff`, `#111`, `bg-white`, `border-slate-*`, `text-slate-*`, `text-emerald-600`, `bg-emerald-600`, `border-emerald-600` | Area cetak A4 (`.print-sheet`, `generateQrSvg`, `cubeSvg`, `renderSheetInner`, `@page`/`@media print`, dan pratinjau kertas A4) wajib kontras cetak mutlak di semua tema |
| `BatchLabelPrintModal.tsx` | 410, 414, 416, 421, 424, 428, 445 | `bg-slate-950/80`, `bg-slate-900`, `border-slate-800`, `bg-white/10`, `border-white/15`, `text-slate-200/300`, `text-white` + pasangan `dark:*` | Pola header modal gelap & scrim konsisten dari Batch 1–2 (`StockInOutModal`, `MobileAccessModal`, `GoLiveModal`) |
| `ChecklistView.tsx` | 1110–1112 | `text-slate-300`, `bg-slate-900 dark:bg-modal-elevated`, `text-white` | `Segmented surface="dark"` untuk membedakan secara visual fase **Keberangkatan** (netral gelap) vs **Kepulangan** (emerald aktif) |
| `users/RoleMatrixTab.tsx` | 122, 124, 128, 130, 133 | `text-slate-300/200/100`, `border-slate-700/60`, `bg-slate-800`, `border-slate-600/60` + pasangan `dark:*` | `AlertBanner` mode terang sengaja bertampilan terminal gelap (`!bg-code`) sehingga teks di atasnya tetap terang di mode terang dan berpindah ke token semantik di mode gelap |
| Berbagai berkas (7 berkas) | — | `dark:bg-elevated`, `dark:bg-inset`, `dark:bg-hover` | Elevasi permukaan bersarang pada mode gelap (*Slate Charcoal Layer 1.5/2*) di atas `bg-card` (`WeeklyReport` 1, `UserActivityLogsTab` 5, `UserManagementTab` 1, `WaConfigTab` 5, `SystemCheckPanel` 2, `ChecklistView` 3, plus header `BatchLabelPrintModal`) |

---

## 7. Perubahan Visual yang Disengaja
1. **Penurunan aksen dekoratif (60-30-10)**: ikon header/bagian, kotak ringkasan sidebar cetak label, angka KPI `Barang Masuk` di Riwayat & Laporan Mingguan, angka siap di Bag Check, serta perintah CLI kini tampil netral (`text-fg`, `text-fg-label`, `text-fg-muted`) agar aksen emerald terfokus pada aksi utama, state aktif/terpilih, dan status sukses.
2. **Normalisasi status & kategori di luar palet**: seluruh `blue`/`cyan`/`sky` informasional disatukan ke `info-*`, dan `indigo` dekoratif (`WaConfigTab`, `UserManagementTab`) dinetralkan ke `bg-inset border-line text-fg-muted`.
3. **Tooltip & legenda grafik (`TrendAreaChart.tsx`)**: kini memakai alias semantik `bg-toast`, `bg-chart-inflow` / `text-chart-inflow`, `bg-chart-outflow` / `text-chart-outflow`, dan `stroke-line` tanpa kelas `dark:` terpisah.
4. **Banner aturan server (`RoleMatrixTab.tsx`)**: tetap bertema terminal gelap di mode terang (`!bg-code`) dan menyesuaikan permukaan bersarang di mode gelap (`dark:!bg-inset`).

---

## 8. Penutup Fase 2D & Hasil Verifikasi

| Pemeriksaan | Status | Detail |
|---|---|---|
| `npm run lint:colors` | **LOLOS** | `0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.` |
| `package.json` `scripts.lint` | **TERVERIFIKASI** | `"tsc --noEmit && npm run lint:colors"` (tidak memakai `bun`) |
| `npm run lint` (`lint_applet`) | **LOLOS** | Dijadikan verifikasi akhir bersama `compile_applet` |
| `npm run build` (`compile_applet`) | **LOLOS** | Bundel frontend Vite selesai tanpa galat |
| Cek kebocoran `/dev/palette` di `frontend/dist` | **CATATAN** | `frontend/src/main.tsx` L14 sudah memakai guard `import.meta.env.DEV && window.location.pathname === '/dev/palette'`, tetapi pada container ini `npm run build` menghasilkan `frontend/dist/assets/PalettePreview-DtXEWe7E.js` (terlihat juga memakai `jsxDEV`, indikasi lingkungan mengaktifkan `NODE_ENV=development` saat build). Tidak diubah karena di luar cakupan batch 3+4. |
| Cek visual browser headless (Terang/Gelap, Mobile/Desktop, reduced motion) | **DILEWATI** | Alat browser visual headless tidak tersedia di sesi ini; verifikasi dilakukan melalui analisis statis token, kontras `palette.ts`, `lint:colors`, `tsc`, dan build. |
| Uji regresi backend | **TIDAK TERKAIT** | Tidak ada perubahan file backend, skema DB, maupun API. |

---

## 9. Bahan Fase 2E

Total seluruh `frontend/src` (di luar `frontend/src/theme/palette.ts` dan `frontend/src/dev/`, **114 berkas**): **`fam = 1.502`**, **`dark: = 826`**, **`emerald = 225`**.

### (a) 20 Berkas Teratas Menurut Sisa Kelas Ramp (`fam`)

| # | Berkas | `fam` | `fam+wb` | `dark:` |
|---:|---|---:|---:|---:|
| 1 | `frontend/src/components/catalog/CatalogV2Manager.tsx` | 227 | 239 | 121 |
| 2 | `frontend/src/components/TicketIntegrationHub.tsx` | 192 | 194 | 84 |
| 3 | `frontend/src/components/catalog/CatalogManageTab.tsx` | 147 | 153 | 73 |
| 4 | `frontend/src/components/reports/PrintReportModal.tsx` | 84 | 85 | 2 |
| 5 | `frontend/src/components/SNPatternSettingsModal.tsx` | 80 | 93 | 46 |
| 6 | `frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx` | 69 | 73 | 36 |
| 7 | `frontend/src/components/stock/StockInputModal.tsx` | 52 | 55 | 25 |
| 8 | `frontend/src/components/catalog/ProductSummaryTable.tsx` | 49 | 49 | 24 |
| 9 | `frontend/src/components/PrintDocumentModal.tsx` | 43 | 44 | 1 |
| 10 | `frontend/src/components/common/CardKit.tsx` | 42 | 45 | 24 |
| 11 | `frontend/src/components/Dashboard.tsx` | 42 | 44 | 22 |
| 12 | `frontend/src/components/SettingsHub.tsx` | 35 | 40 | 20 |
| 13 | `frontend/src/components/settings/DatabaseSetupPanel.tsx` | 32 | 33 | 17 |
| 14 | `frontend/src/components/BatchLabelPrintModal.tsx` | 31 | 42 | 19 |
| 15 | `frontend/src/components/TrashModal.tsx` | 29 | 31 | 15 |
| 16 | `frontend/src/components/GoLiveModal.tsx` | 26 | 35 | 20 |
| 17 | `frontend/src/components/settings/TunnelSetupPanel.tsx` | 26 | 27 | 14 |
| 18 | `frontend/src/components/catalog/CatalogBoxesTab.tsx` | 25 | 25 | 12 |
| 19 | `frontend/src/components/stock/BoxManagerModal.tsx` | 25 | 26 | 12 |
| 20 | `frontend/src/components/SecurityReportModal.tsx` | 21 | 30 | 20 |

### (b) Pola `dark:` yang Berulang (25 Teratas)

| # | Pola `dark:` | Kemunculan | Jumlah Berkas | Contoh Berkas |
|---:|---|---:|---:|---|
| 1 | `dark:text-slate-400` | 139 | 22 | `Dashboard.tsx`, `DataRestoreModal.tsx`, `SNPatternSettingsModal.tsx`, `SettingsHub.tsx` (+18 lainnya) |
| 2 | `dark:text-slate-300` | 108 | 16 | `Dashboard.tsx`, `ReportsAndActivityView.tsx`, `SNPatternSettingsModal.tsx`, `TicketIntegrationHub.tsx` (+12 lainnya) |
| 3 | `dark:bg-elevated` | 61 | 19 | `BatchLabelPrintModal.tsx`, `ChecklistView.tsx`, `DownloadModal.tsx`, `GoLiveModal.tsx` (+15 lainnya) |
| 4 | `dark:text-emerald-400` | 46 | 16 | `SNPatternSettingsModal.tsx`, `SettingsHub.tsx`, `TicketIntegrationHub.tsx`, `WhatsAppConfigModal.tsx` (+12 lainnya) |
| 5 | `dark:text-white` | 42 | 19 | `Dashboard.tsx`, `DataRestoreModal.tsx`, `ReportsAndActivityView.tsx`, `SNPatternSettingsModal.tsx` (+15 lainnya) |
| 6 | `dark:text-slate-200` | 36 | 16 | `Dashboard.tsx`, `DataRestoreModal.tsx`, `PrintDocumentModal.tsx`, `SNPatternSettingsModal.tsx` (+12 lainnya) |
| 7 | `dark:text-slate-100` | 35 | 12 | `Dashboard.tsx`, `SNPatternSettingsModal.tsx`, `SettingsHub.tsx`, `TicketIntegrationHub.tsx` (+8 lainnya) |
| 8 | `dark:border-slate-600/50` | 21 | 8 | `SNPatternSettingsModal.tsx`, `TicketIntegrationHub.tsx`, `TrashModal.tsx`, `catalog/CatalogBoxesTab.tsx` (+4 lainnya) |
| 9 | `dark:text-rose-400` | 20 | 8 | `Dashboard.tsx`, `TicketIntegrationHub.tsx`, `catalog/CatalogBrowseCategoriesTab.tsx`, `catalog/CatalogSummaryCards.tsx` (+4 lainnya) |
| 10 | `dark:bg-[var(--color-surface-elevated)]` | 20 | 7 | `SNPatternSettingsModal.tsx`, `TicketIntegrationHub.tsx`, `TrashModal.tsx`, `catalog/CatalogManageTab.tsx` (+3 lainnya) |
| 11 | `dark:border-line` | 17 | 7 | `AppSidebar.tsx`, `BatchLabelPrintModal.tsx`, `GoLiveModal.tsx`, `MobileAccessModal.tsx` (+3 lainnya) |
| 12 | `dark:bg-inset` | 15 | 11 | `BatchLabelPrintModal.tsx`, `GoLiveModal.tsx`, `MobileAccessModal.tsx`, `SecurityReportModal.tsx` (+7 lainnya) |
| 13 | `dark:bg-[var(--color-surface-modal-elevated)]` | 14 | 4 | `DownloadModal.tsx`, `MobileAccessModal.tsx`, `MobileInputScanSheet.tsx`, `common/Tabs.tsx` |
| 14 | `dark:bg-[var(--color-surface-inset)]` | 12 | 8 | `Dashboard.tsx`, `GoLiveModal.tsx`, `SNPatternSettingsModal.tsx`, `SecurityReportModal.tsx` (+4 lainnya) |
| 15 | `dark:text-amber-400` | 12 | 9 | `SettingsHub.tsx`, `TicketIntegrationHub.tsx`, `TrashModal.tsx`, `catalog/CatalogBrowseCategoriesTab.tsx` (+5 lainnya) |
| 16 | `dark:bg-slate-100` | 11 | 8 | `App.tsx`, `AppSidebar.tsx`, `Dashboard.tsx`, `LoginScreen.tsx` (+4 lainnya) |
| 17 | `dark:border-[var(--color-border-subtle)]` | 11 | 8 | `AppSidebar.tsx`, `GoLiveModal.tsx`, `SNPatternSettingsModal.tsx`, `SecurityReportModal.tsx` (+4 lainnya) |
| 18 | `dark:` *(variant modifier kosong/baris multiline atau custom selector)* | 10 | 4 | `AppSidebar.tsx`, `MobileAccessModal.tsx`, `common/CardKit.tsx`, `common/Tabs.tsx` |
| 19 | `dark:hover:bg-[var(--color-surface-hover)]` | 9 | 3 | `Navbar.tsx`, `catalog/CatalogV2Manager.tsx`, `common/DataSyncStatus.tsx` |
| 20 | `dark:text-fg-muted` | 8 | 6 | `AppSidebar.tsx`, `BatchLabelPrintModal.tsx`, `GoLiveModal.tsx`, `MobileAccessModal.tsx` (+2 lainnya) |
| 21 | `dark:border-slate-600/60` | 8 | 1 | `SNPatternSettingsModal.tsx` |
| 22 | `dark:focus-visible:ring-emerald-400` | 8 | 3 | `catalog/CatalogBrowseCategoriesTab.tsx`, `catalog/CatalogManageTab.tsx`, `catalog/ProductSummaryTable.tsx` |
| 23 | `dark:bg-emerald-950/60` | 7 | 3 | `DataRestoreModal.tsx`, `WhatsAppConfigModal.tsx`, `catalog/CatalogV2Manager.tsx` |
| 24 | `dark:text-emerald-300` | 7 | 3 | `DataRestoreModal.tsx`, `TicketIntegrationHub.tsx`, `catalog/CatalogV2Manager.tsx` |
| 25 | `dark:text-fg-sub` | 6 | 5 | `BatchLabelPrintModal.tsx`, `GoLiveModal.tsx`, `MobileAccessModal.tsx`, `SecurityReportModal.tsx` (+1 lainnya) |

### (c) 20 Pemakaian Aksen `emerald` Terbanyak per Berkas

| # | Berkas | `emerald` | `fam` | `dark:` |
|---:|---|---:|---:|---:|
| 1 | `frontend/src/components/catalog/CatalogV2Manager.tsx` | 51 | 227 | 121 |
| 2 | `frontend/src/components/catalog/CatalogManageTab.tsx` | 27 | 147 | 73 |
| 3 | `frontend/src/components/TicketIntegrationHub.tsx` | 19 | 192 | 84 |
| 4 | `frontend/src/components/SNPatternSettingsModal.tsx` | 17 | 80 | 46 |
| 5 | `frontend/src/components/stock/StockInputModal.tsx` | 17 | 52 | 25 |
| 6 | `frontend/src/components/catalog/ProductSummaryTable.tsx` | 14 | 49 | 24 |
| 7 | `frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx` | 13 | 69 | 36 |
| 8 | `frontend/src/components/common/CardKit.tsx` | 10 | 42 | 24 |
| 9 | `frontend/src/components/reports/PrintReportModal.tsx` | 8 | 84 | 2 |
| 10 | `frontend/src/components/stock/BoxManagerModal.tsx` | 6 | 25 | 12 |
| 11 | `frontend/src/components/DataRestoreModal.tsx` | 5 | 14 | 8 |
| 12 | `frontend/src/components/WhatsAppConfigModal.tsx` | 4 | 9 | 5 |
| 13 | `frontend/src/components/stock/TransactionAttributionFields.tsx` | 4 | 18 | 9 |
| 14 | `frontend/src/components/BatchLabelPrintModal.tsx` *(area cetak A4)* | 3 | 31 | 19 |
| 15 | `frontend/src/components/GoLiveModal.tsx` | 3 | 26 | 20 |
| 16 | `frontend/src/components/catalog/CatalogBoxesTab.tsx` | 3 | 25 | 12 |
| 17 | `frontend/src/components/common/DataSyncStatus.tsx` | 3 | 13 | 3 |
| 18 | `frontend/src/components/DownloadModal.tsx` | 2 | 5 | 7 |
| 19 | `frontend/src/components/SecurityReportModal.tsx` | 2 | 21 | 20 |
| 20 | `frontend/src/components/catalog/CableRollsModal.tsx` | 2 | 6 | 1 |
