# Laporan Fase 2E-2c — Migrasi Token Semantik (3 Berkas Akhir Allowlist)

Tanggal: 2026-12-20  
Cakupan: `stock/StockInputModal.tsx`, `SNPatternSettingsModal.tsx`, `TicketIntegrationHub.tsx`  
Urutan pengerjaan: `StockInputModal` → `SNPatternSettingsModal` → `TicketIntegrationHub`

---

## 1. Ringkasan Sebelum → Sesudah

Baseline diukur dari isi berkas pada Langkah P0 (tidak ada repositori git di workspace).

| Berkas | `fam` | `wb` | `dark:` | `var` (`[var(--color-`) | `emerald` |
|---|---:|---:|---:|---:|---:|
| `frontend/src/components/stock/StockInputModal.tsx` | 70 → 0 | 4 → 1 | 31 → 0 | 13 → 0 | 20 → 0 |
| `frontend/src/components/SNPatternSettingsModal.tsx` | 80 → 0 | 13 → 0 | 46 → 0 | 14 → 0 | 19 → 0 |
| `frontend/src/components/TicketIntegrationHub.tsx` | 244 → 0 | 7 → 0 | 114 → 0 | 15 → 0 | 32 → 0 |
| **Total** | **394 → 0** | **24 → 1** | **191 → 0** | **42 → 0** | **71 → 0** |

Status penjaga lint (`scripts/lint-colors.mjs`):
- `scripts/lint-colors.allowlist.json`: `[]` (**0 gagal, 0 peringatan, 0 allowlist**)
- `scripts/lint-colors-arbitrary.allowlist.json`: `[]` (**0 gagal, 0 peringatan, 0 allowlist**)
- Tidak ada alias baru yang perlu ditambahkan di `frontend/src/index.css` maupun `frontend/src/dev/PalettePreview.tsx`.

---

## 2. Daftar Penurunan Aksen (`[KEPUTUSAN] BATAS AKSEN`)

### `StockInputModal.tsx`
- Baris 422: `bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400` → `bg-inset border border-line text-fg-muted` *(kotak ikon header dekoratif → netral)*
- Baris 439: `text-emerald-500` → `text-fg-muted` *(spinner indikator muat → netral)*
- Baris 509: `text-emerald-600 dark:text-emerald-400` → `text-fg-sub` *(metadata aturan ID produk → netral)*
- Baris 560: `text-emerald-400` → `text-on-modal-header` *(judul panel pemindai barcode di latar gelap → netral kontras tinggi)*
- Baris 802: `bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60` → `bg-inset border border-line` *(panel estimasi stok kabel masuk → netral)*
- Baris 813: `text-emerald-700 dark:text-emerald-400` → `text-chart-inflow` *(angka estimasi arus masuk `+N roll` → token data inflow)*

### `SNPatternSettingsModal.tsx`
- Baris 242: `bg-emerald-500/20 border-emerald-500/30 text-emerald-400` → `ui-header-icon border` *(kotak ikon header dekoratif di dalam `.ui-modal-header` → netral bersama)*
- Baris 316: `text-emerald-600 dark:text-emerald-400` → `text-fg-sub` *(kode format sederhana di tabel → netral)*
- Baris 389, 392, 395, 398: `text-emerald-600 dark:text-emerald-400` → `text-fg` *(simbol legenda `#`, `A`, `?`, `*` → netral di atas chip `bg-inset border-line`)*
- Baris 408: `text-emerald-500 dark:text-emerald-400` → `text-fg-muted` *(ikon `Sparkles` dekoratif judul form → netral)*
- Baris 483: `!text-emerald-600 dark:!text-emerald-400` → `!text-fg` *(teks nilai input format sederhana → netral)*

### `TicketIntegrationHub.tsx`
- Baris 1085: `text-emerald-700 dark:text-emerald-400` → `text-fg-sub` *(teks versi `v{APP_VERSION}` di eyebrow hero → netral)*
- Baris 1461: `text-emerald-400` → `text-header-chip-fg` *(ikon `Terminal` dekoratif di header Live Response Inspector → netral)*
- Baris 1984: `text-emerald-700 dark:text-emerald-400` → `text-fg` *(URL dasar metadata dokumentasi → netral)*
- Baris 1988: `text-emerald-600 dark:text-emerald-400` → `text-fg-muted` *(ikon `ShieldCheck` dekoratif di header docs → netral)*
- Baris 1996: `StatusPill tone="emerald"` → `tone="info"` *(metode HTTP `GET` → `info` sesuai pemetaan domain)*
- Baris 2061, 2069: `text-emerald-700 dark:text-emerald-400` → `text-info` *(label endpoint `GET` → `info`)*
- Baris 2367: `text-emerald-700 dark:text-emerald-400` → `text-fg-sub` *(ID aktivitas referensi `AKT-...` di tabel log → netral)*

*(Catatan: `TicketIntegrationHub.tsx:2125` ikon `Check` setelah salin kode diubah dari `text-emerald-600` menjadi `text-success` karena merupakan status keberhasilan.)*

---

## 3. Pola Dilewati & Alasan

- `StockInputModal.tsx:613`: `bg-black` — latar bingkai viewfinder `<video>` kamera live; dipertahankan karena permukaan media video tidak memakai token tema kartu/inset.
- `StockInputModal.tsx:420`: tetap memakai `<ModalHeader>` bersama (bukan `.ui-modal-header` gelap) karena markup asal memang memakai `<ModalHeader>`, berbeda dari header gelap kustom pada `StockInOutModal.tsx`.
- `StockInputModal.tsx`: tidak memiliki daftar kondisi barang (`Baru/Normal`, `Rusak`, `Perlu Perbaikan`) maupun baris keranjang keluar.
- `SNPatternSettingsModal.tsx:324` (`Button variant="emerald-soft"`), `SNPatternSettingsModal.tsx:453` (`Button variant="emerald"`), `TicketIntegrationHub.tsx:1435` (`Button variant="amber"`), `TicketIntegrationHub.tsx:1587` (`Button variant="emerald"`), `TicketIntegrationHub.tsx:1826` (`Button variant="emerald-soft"`): prop komponen lama dipertahankan agar tidak mengubah API/prop; seluruhnya didaftarkan di bagian `Bahan 2E-3`.
- `SNPatternSettingsModal.tsx:210`: `catch (err: any)` tidak disentuh karena berada di luar cakupan migrasi token warna.

---

## 4. Perubahan Visual Terarah (Tanpa Ubah Tata Letak/Radius/Animasi)

- **`StockInputModal.tsx`**: kotak ikon header, spinner muat, kode aturan ID, judul panel pemindai, dan panel estimasi kabel masuk kini bernuansa netral; angka estimasi inflow memakai `text-chart-inflow`; panel pemindai memakai token `bg-modal-header-bg border-modal-header-border text-on-modal-header` yang seragam di mode terang/gelap; override gelap kustom `!bg-rose-950/90` pada `AlertBanner` dihapus agar memakai kontras `variant="danger"` standar; antrean SN memakai `bg-surface-nested border-line`.
- **`SNPatternSettingsModal.tsx`**: header gelap memakai kelas bersama `.ui-modal-header` dan `.ui-header-icon`; chip legenda simbol memakai `bg-inset border border-line text-fg`; kolom mode lanjutan regex memakai token `warning` (`!border-warning-line !text-warning`).
- **`TicketIntegrationHub.tsx`**:
  - Live Response Inspector memakai `bg-modal-header-bg border-modal-header-border text-on-modal-header`; blok `<pre>` JSON & contoh kode curl/JS/Python/PHP memakai kelas bersama `.ui-code-block`.
  - Pemetaan metode HTTP diseragamkan: `GET` → `info`, `POST` → `success`, `DELETE` → `danger` (sebelumnya `GET` memakai `emerald`, `POST /consume` `blue`, `POST /refund` `amber`).
  - Pemetaan status HTTP diseragamkan: `2xx` → `success`, `4xx` → `warning`, `5xx` → `danger` (di Live Response Inspector, tabel dokumentasi HTTP `401/403` dan `404`, serta kolom status log integrasi).
  - Kunci API tersamarkan untuk kunci aktif (dan belum kedaluwarsa) memakai `bg-accent-soft text-accent-text`; kunci nonaktif/kedaluwarsa memakai `bg-inset text-fg-muted`.
  - Tombol tab bahasa kode aktif memakai `bg-cta text-on-cta`; tab nonaktif memakai `bg-inset text-fg-sub`.

---

## 5. Bahan 2E-3 (Pemindaian Seluruh `frontend/src`)

Total berkas dipindai: **114** berkas `.ts/.tsx/.js/.jsx`  
Berkas dengan sisa kelas ramp (`fam`) atau `dark:`: **50** berkas (`fam`: **417**, `dark:`: **260**)

### (a) Berkas dengan Sisa Kelas Ramp (`fam`) & `dark:` Terbanyak

| Berkas | `fam` | `dark:` |
|---|---:|---:|
| `frontend/src/components/reports/PrintReportModal.tsx` | 84 | 2 |
| `frontend/src/components/PrintDocumentModal.tsx` | 43 | 1 |
| `frontend/src/components/common/CardKit.tsx` | 42 | 24 |
| `frontend/src/components/SettingsHub.tsx` | 35 | 20 |
| `frontend/src/components/BatchLabelPrintModal.tsx` | 27 | 11 |
| `frontend/src/components/stock/TransactionAttributionFields.tsx` | 18 | 9 |
| `frontend/src/components/SecurityReportModal.tsx` | 17 | 12 |
| `frontend/src/components/users/CreateUserTab.tsx` | 13 | 7 |
| `frontend/src/components/GoLiveModal.tsx` | 13 | 6 |
| `frontend/src/components/common/DataSyncStatus.tsx` | 13 | 3 |
| `frontend/src/dev/PalettePreview.tsx` | 10 | 7 |
| `frontend/src/components/catalog/CatalogDisplayControls.tsx` | 10 | 5 |
| `frontend/src/components/ToastContainer.tsx` | 9 | 7 |
| `frontend/src/theme/palette.ts` *(sumber palet/komentar)* | 8 | 14 |
| `frontend/src/components/users/RoleMatrixTab.tsx` | 8 | 10 |
| `frontend/src/components/AppSidebar.tsx` | 8 | 9 |
| `frontend/src/components/MobileInputScanSheet.tsx` | 7 | 7 |
| `frontend/src/components/catalog/CatalogSummaryCards.tsx` | 7 | 4 |
| `frontend/src/components/catalog/CableRollsModal.tsx` | 6 | 0 |
| `frontend/src/components/Navbar.tsx` | 4 | 19 |
| `frontend/src/components/dashboard/CategoryDonutChart.tsx` | 4 | 4 |
| `frontend/src/components/common/ConfirmDeleteModal.tsx` | 4 | 1 |
| `frontend/src/components/MobileAccessModal.tsx` | 3 | 18 |
| `frontend/src/components/ThemeSelector.tsx` | 3 | 5 |
| `frontend/src/components/common/Button.tsx` | 3 | 2 |

### (b) Pola `dark:` Berulang Terbanyak

| Pola `dark:` | Jumlah | Jumlah Berkas |
|---|---:|---:|
| `dark:bg-elevated` | 54 | 21 |
| `dark:bg-modal-elevated` | 14 | 4 |
| `dark:text-slate-400` | 13 | 4 |
| `dark:border-line` | 12 | 9 |
| `dark:bg-inset` | 10 | 7 |
| `dark:hover:bg-hover` | 9 | 3 |
| `dark:text-slate-300` | 8 | 2 |
| `dark:border-line-subtle` | 7 | 6 |
| `dark:text-white` | 7 | 4 |
| `dark:text-fg-muted` | 6 | 5 |
| `dark:text-slate-100` | 6 | 4 |
| `dark:text-emerald-400` | 6 | 5 |
| `dark:text-fg` | 5 | 4 |
| `dark:bg-slate-100` | 5 | 3 |
| `dark:border-line/50` | 4 | 2 |
| `dark:bg-accent` | 4 | 2 |
| `dark:border-line/40` | 3 | 3 |
| `dark:bg-hover/70` | 3 | 2 |
| `dark:hover:bg-btn-secondary-hover` | 3 | 2 |
| `dark:focus:border-accent` | 3 | 2 |
| `dark:text-slate-200` | 3 | 3 |
| `dark:bg-toast` | 3 | 2 |
| `dark:text-slate-900` | 3 | 2 |
| `dark:border-emerald-500` | 3 | 1 |
| `dark:ring-emerald-500/30` | 3 | 1 |

### (c) Pemakaian Prop Komponen Warna Lama

- **`Button` / `IconButton` `variant="emerald"` (29 pemakaian)**:
  - `ChecklistView.tsx:831, 1241, 1295`
  - `Dashboard.tsx:561`
  - `LoginScreen.tsx:325`
  - `MobileAccessModal.tsx:228, 237`
  - `SNPatternSettingsModal.tsx:453`
  - `SecurityReportModal.tsx:422`
  - `TicketIntegrationHub.tsx:1587`
  - `catalog/CatalogBoxesTab.tsx:140`
  - `catalog/CatalogBrowseCategoriesTab.tsx:546`
  - `catalog/CatalogImportModal.tsx:515`
  - `catalog/CatalogManageTab.tsx:456, 930, 1210`
  - `catalog/ProductStockDetailScreen.tsx:429, 675, 788`
  - `stock/BoxContentModal.tsx:444, 901`
  - `stock/BoxManagerModal.tsx:184`
  - `users/CreateUserTab.tsx:159`
  - `users/UserApprovalsTab.tsx:101`
  - `users/UserManagementTab.tsx:157, 252, 406`
  - `whatsapp/WaThresholdsTab.tsx:98`
  - `dev/PalettePreview.tsx:266`
- **`Button` / `IconButton` `variant="emerald-soft"` (15 pemakaian)**:
  - `Dashboard.tsx:490`
  - `Navbar.tsx:467` (`IconButton`)
  - `ReportsAndActivityView.tsx:189, 234`
  - `SNPatternSettingsModal.tsx:324`
  - `StockInOutModal.tsx:731`
  - `TicketIntegrationHub.tsx:1826`
  - `catalog/CatalogBoxesTab.tsx:204`
  - `catalog/CatalogManageTab.tsx:1148`
  - `catalog/CatalogV2Manager.tsx:1069`
  - `catalog/ProductStockDetailScreen.tsx:579`
  - `stock/BoxContentModal.tsx:755`
  - `stock/BoxManagerModal.tsx:230`
  - `users/UserManagementTab.tsx:260`
  - `whatsapp/WaConfigTab.tsx:550`
- **`Radio` `tone` (2 pemakaian)**:
  - `catalog/CatalogV2Manager.tsx:2434` (`"rose"`)
  - `dev/PalettePreview.tsx:311` (`"rose"`)
- **`SegmentBar` `tone` (2 pemakaian)**:
  - `dashboard/TopMovingBarChart.tsx:77` (`{item.isLow ? 'amber' : 'emerald'}`)
  - `dev/PalettePreview.tsx:380` (`{tone}`)
- **`StatusPill` `tone="emerald"|"slate"` (21 pemakaian)**:
  - `App.tsx:397` (`"emerald"`)
  - `ChecklistView.tsx:596` (`"emerald"`), `1001` (`'emerald' : 'amber'`)
  - `GoLiveModal.tsx:497, 502, 554` (`"slate"`)
  - `Navbar.tsx:531` (`"emerald"`), `540` (`"slate"`), `546` (`'emerald' | 'amber' | 'slate'`)
  - `SettingsHub.tsx:467` (`'slate' : 'emerald'`)
  - `TrashModal.tsx:90, 147` (`"slate"`)
  - `UserRoleSwitcher.tsx:326` (`"slate"`)
  - `dashboard/TopMovingBarChart.tsx:51` (`"slate"`)
  - `dashboard/TrendAreaChart.tsx:135` (`"emerald"`)
  - `users/UserApprovalsTab.tsx:79` (`"slate"`)
  - `users/UserManagementTab.tsx:189, 193, 204` (`"slate"`), `197` (`'info' | 'emerald' | 'blue'`), `217` (`'emerald' | 'amber' | 'rose' | 'slate'`)

### (d) Kemunculan Eksak `bg-fg` / `text-card`

| Berkas | Baris | Token | Cuplikan |
|---|---:|---|---|
| `frontend/src/components/Dashboard.tsx` | 649 | `bg-fg`, `text-card` | `<div className="min-w-10 h-10 px-2 rounded-full bg-fg text-card flex items-center justify-center fon` |
| `frontend/src/components/common/Tabs.tsx` | 48 | `bg-fg` | `slate: 'bg-fg',` |

---

## 6. Verifikasi & Pemeriksaan Dilewati

- `npm run lint`: **lolos** (`tsc --noEmit` & `npm run lint:colors`, exit 0)
- `npm run lint:colors`: **lolos** (0 temuan inti, 0 temuan `[var(--color-`, kedua allowlist `[]`)
- `npm run build`: **lolos** (`vite build` selesai dalam `1.56s`, exit 0)
- `compile_applet` + `lint_applet`: **lolos** (0 temuan `tsc` maupun `lint:colors`)
- `npm audit`: **dilewati** (tidak ada perubahan dependensi `package.json`).
- **Uji regresi backend**: **tidak terkait** (tidak ada perubahan pada `backend/`).
- **Cek visual browser manual (Terang/Gelap/Mobile/Desktop)**: **dilewati** (tidak ada alat otomatisasi browser dalam sesi ini; disarankan peninjauan visual singkat pada panel pemindai `StockInputModal`, header/chip `SNPatternSettingsModal`, dan Live Response Inspector + tabel HTTP docs `TicketIntegrationHub`).
