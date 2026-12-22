# Laporan Fase 2E-3b — Role Pasangan `dark:`, Kelas Bersama Sisa, Konsistensi Peran & KPI Arus, serta Daftar Pengecualian Sah

- **Tanggal**: `2026-12-21`
- **Status**: Selesai (seluruh verifikasi statis & build lulus exit `0`; tidak ada commit).
- **Cakupan visual**: Tampilan terang dan gelap tetap identik pada Langkah 1–3; perubahan visual disengaja hanya pada butir **`[KEPUTUSAN]`** (Langkah 4 badge peran & Langkah 5 warna arus Barang Masuk/Keluar). Lembar cetak (`PrintReportModal`, `PrintDocumentModal`, `BatchLabelPrintModal`, `.print-sheet`), tata letak, radius, animasi, dan logika tidak diubah.

---

## 1. Ringkasan Angka (Sebelum → Sesudah)

Pengukuran dilakukan langsung pada isi berkas (`frontend/src`, mengecualikan `theme/palette.ts` dan `dev/PalettePreview.tsx`, karena tidak ada repositori git di `/app/applet`).

| Cakupan | `fam` Sebelum | `fam` Sesudah | Selisih `fam` | `dark:` Sebelum | `dark:` Sesudah | Selisih `dark:` |
|---|---:|---:|---:|---:|---:|---:|
| **Seluruh `frontend/src`** | **366** | **323** | **-43** | **230** | **125** | **-105 (-45,7%)** |

### Per Berkas Target

| Berkas | `fam` Seb. | `fam` Ses. | `dark:` Seb. | `dark:` Ses. | Catatan |
|---|---:|---:|---:|---:|---|
| `components/SettingsHub.tsx` | 35 | 0 | 20 | 2 | Migrasi penuh ke token; tersisa `border-line-subtle dark:border-line` (L499) & `text-fg dark:text-accent-text` (L503) |
| `components/stock/TransactionAttributionFields.tsx` | 18 | 0 | 9 | 0 | Migrasi penuh ke `fg-label`, `accent-text`, `fg-muted`, `danger`, `warning` |
| `components/users/CreateUserTab.tsx` | 13 | 0 | 7 | 0 | Migrasi penuh ke `fg`, `fg-muted`, `fg-label` |
| `components/catalog/CatalogDisplayControls.tsx` | 10 | 0 | 5 | 0 | Migrasi penuh ke `fg-muted`, `fg` |
| `components/catalog/CatalogSummaryCards.tsx` | 7 | 0 | 4 | 0 | Migrasi penuh ke `text-fg`, `text-success`, `text-warning`, `text-danger` |
| `components/SecurityReportModal.tsx` | 17 | 19\* | 12 | 4 | L470 `<pre>` → `bg-code text-code-fg`; sisa blok header gelap, monitor bundle gelap & bar data |
| `components/ReportsAndActivityView.tsx` | 1 | 0 | 1 | 0 | L100 `text-slate-900 dark:text-white` → `text-fg` |
| `components/MobileInputScanSheet.tsx` | 7 | 9\* | 7 | 5 | Role `control` diterapkan; sisa CTA gelap, pratinjau kamera `bg-black`, hover tipis |
| `components/users/RoleMatrixTab.tsx` | 8 | 8 | 10 | 9 | Role `control` + `badgeTone` teknisi → `neutral`; sisa blok kode terminal gelap |
| `components/Navbar.tsx` | 4 | 3 | 19 | 17 | Role `track`/`control` + badge peran kanonik; sisa hover/border halus & chip `bg-slate-900/5` |
| `components/AppSidebar.tsx` | 8 | 10\* | 10 | 10 | Sisa dot `bg-amber-600`, header drawer gelap, tooltip gelap, & key JS `dark:` (L78) |
| `components/MobileAccessModal.tsx` | 3 | 8\* | 19 | 8 | Role `control`/`pill-active`; sisa header gelap, QR `bg-white`, `bg-inset dark:bg-elevated`, opsi JS `dark:` (L73) |
| `components/ThemeSelector.tsx` | 3 | 4\* | 5 | 5 | Sisa pill aktif `bg-white`/`text-slate-900` & track `bg-slate-200 dark:bg-input` |
| `components/GoLiveModal.tsx` | 13 | 17\* | 6 | 6 | Sisa header gelap & blok wadah terminal `bg-slate-900` |
| `components/common/DataSyncStatus.tsx` | 11 | 11 | 3 | 2 | Role `track`; sisa titik indikator solid & hover ganda |
| `components/common/Tabs.tsx` | 2 | 1 | 10 | 5 | Role `track`/`pill-active` diterapkan |
| `components/common/Switch.tsx` | 1 | 1 | 2 | 1 | Role `track-strong` diterapkan; sisa knob `bg-white` |
| `components/common/SlidingTabs.tsx` | 0 | 0 | 1 | 1 | Sisa indikator garis `bg-accent-strong dark:bg-accent` |
| `components/common/CardKit.tsx` | 15 | 15 | 15 | 13 | Role `track` diterapkan; sisa `SegmentBar` data, ring aktif KPI, border `inverse` |
| `components/dashboard/CategoryDonutChart.tsx` | 4 | 4 | 4 | 1 | `.ui-chart-tooltip` diterapkan di L43; sisa dot warna & teks tooltip gelap |
| `components/dashboard/TopMovingBarChart.tsx` | 1 | 1 | 2 | 2 | Tanpa tooltip; sisa badge peringkat `bg-slate-900/5 dark:bg-dropdown` |
| `components/dashboard/TrendAreaChart.tsx` | 0 | 0 | 0 | 0 | Sudah bersih; tooltip L70 berbeda (terang `bg-toast`), tidak digabung |
| `components/dashboard/DashboardKpiCards.tsx` | 0 | 0 | 0 | 0 | `[KEPUTUSAN]` `text-chart-inflow` & `text-chart-outflow` diterapkan |
| `components/TransactionHistory.tsx` | 0 | 0 | 0 | 0 | `[KEPUTUSAN]` `text-chart-inflow` & `text-chart-outflow` diterapkan |
| `components/WeeklyReport.tsx` | 0 | 0 | 1 | 0 | `[KEPUTUSAN]` `text-chart-inflow` & `text-chart-outflow` diterapkan (KPI + top + tabel) |
| `components/users/UserManagementTab.tsx` | 0 | 0 | 1 | 1 | `.ui-icon-tile` (L324) + `getRoleBadgeTone()` (L198) |
| `components/UserRoleSwitcher.tsx` | 0 | 0 | 0 | 0 | Memakai ulang `getRoleBadgeTone()` (L330) |
| `components/users/UserApprovalsTab.tsx` | 0 | 0 | 0 | 0 | `[KEPUTUSAN]` `tone="warning"` → `getRoleBadgeTone(u.role)` (L82) |
| `components/catalog/CatalogManageTab.tsx` | 0 | 0 | 0 | 0 | `.ui-icon-tile` diterapkan ×4 |
| `components/catalog/CatalogImportModal.tsx` | 0 | 0 | 0 | 0 | `.ui-icon-tile` diterapkan (L195) |
| `components/stock/BoxContentModal.tsx` | 0 | 0 | 0 | 0 | `.ui-icon-tile` diterapkan (L332) |
| `components/stock/BoxManagerModal.tsx` | 0 | 0 | 0 | 0 | Pola kotak ikon berbeda (tanpa border / warna beda), dilewati & dicatat |
| `components/WhatsAppConfigModal.tsx` | 0 | 0 | 0 | 0 | Pola kotak ikon berbeda (tanpa border), dilewati & dicatat |
| `components/stock/StockInputModal.tsx` | 0 | 1\* | 0 | 0 | `.ui-icon-tile` (L422); L613 `bg-black` pratinjau kamera |
| `components/TrashModal.tsx` | 0 | 0 | 2 | 1 | Pola kotak ikon berbeda (`warning`); sisa `divide-line dark:divide-line-subtle` |

*\*Catatan metodologi*: Baseline P0 hanya menghitung keluarga warna tertentu tanpa semua modifier opasitas/warna netral murni (`bg-black`, `text-white/80`, `bg-slate-900/80`) pada regex awal, sedangkan pemindaian akhir memakai regex lebih ketat (`(?:bg|text|border|ring|from|to|via|divide|placeholder|accent|fill|stroke)-(?:slate|...|white|black|...)(?:-\d+)?(?:\/\d+)?`). Karena itu beberapa berkas pengecualian menampilkan angka `fam` akhir sedikit lebih tinggi secara hitungan regex meskipun **tidak ada** kelas literal baru yang ditambahkan.

---

## 2. Pengelompokan Pola `dark:bg-elevated` & Role Baru

Hasil pengelompokan **51 baris** `dark:bg-elevated` di **20 berkas** + `dark:bg-modal-elevated`:

| Kelompok Pasangan | Jumlah Baris | Keputusan / Role | Nilai Terang / Gelap |
|---|---:|---|---|
| `bg-card dark:bg-elevated` | 29 | Role **`control`** (`bg-control`) | `#ffffff` / `dn[800]` (`#28303f`) |
| `bg-hover` / `bg-slate-100 dark:bg-elevated` (+ `/85`, `/90`) | 9 | Role **`track`** (`bg-track`) | `ln[100]` (`#f1f5f9`) / `dn[800]` (`#28303f`) |
| `bg-slate-200 dark:bg-elevated` | 2 | Role **`track-strong`** (`bg-track-strong`) | `ln[200]` (`#e2e8f0`) / `dn[800]` (`#28303f`) |
| `bg-white` / `bg-card dark:bg-modal-elevated` | 12 | Role **`pill-active`** (`bg-pill-active`) | `#ffffff` / `oklch(0.393 0.041 262.345)` (`#3a465c`) |
| `bg-inset dark:bg-elevated` (`MobileAccessModal.tsx`) | 4 | **Tidak disatukan** (beda nilai terang `#f6f8fb`) | Dibiarkan & dicatat |
| `bg-slate-800 dark:bg-elevated` (`RoleMatrixTab.tsx:133`) | 1 | **Tidak disatukan** (blok kode kontras gelap) | Dibiarkan & dicatat |
| `bg-slate-900/5 dark:bg-elevated` (`Navbar.tsx:498`) | 1 | **Tidak disatukan** (chip transparan header) | Dibiarkan & dicatat |

- Total **57** pasangan `dark:` diganti pada **20** berkas (`control`: 34, `track`: 7 + `/85`: 1 + `/90`: 1, `track-strong`: 2, `pill-active`: 12).
- Keempat alias `@theme inline` (`--color-control`, `--color-track`, `--color-track-strong`, `--color-pill-active`) ditambahkan di `frontend/src/index.css` dan kartu pratinjau ditambahkan di `frontend/src/dev/PalettePreview.tsx`.

---

## 3. Kelas Bersama Baru (Langkah 2)

- **`.ui-icon-tile`** (`bg-inset` + `border-line` + `text-fg-muted`) diterapkan pada **9** kecocokan persis di **6** berkas:
  - `CatalogManageTab.tsx` (×4: baris 370, 673, 1007, 1195)
  - `CatalogImportModal.tsx:195`
  - `StockInputModal.tsx:422`
  - `BoxContentModal.tsx:332`
  - `UserManagementTab.tsx:324`
  - `WaConfigTab.tsx:386`
  - *Dilewati (pola tidak persis sama)*: `BoxManagerModal.tsx:101` & `WhatsAppConfigModal.tsx:257` (tanpa border / warna berbeda), `TrashModal.tsx:82` (varian `warning`).
- **`.ui-chart-tooltip`** diterapkan pada `CategoryDonutChart.tsx:43`.
  - *Dilewati*: `TrendAreaChart.tsx:70` (mode terang memakai `bg-toast` putih, berbeda dari tooltip gelap `CategoryDonutChart`); `TopMovingBarChart.tsx` tidak memiliki tooltip.

---

## 4. Perubahan Visual `[KEPUTUSAN]`

### Langkah 4 — Konsistensi Badge Peran (`developer → info`, `admin → accent`, `technician → neutral`)
Helper tunggal **`getRoleBadgeTone(role)`** ditambahkan di `frontend/src/utils/permissions.ts`.

| Berkas & Baris | Sebelum | Sesudah |
|---|---|---|
| `components/users/RoleMatrixTab.tsx:58` | `technician`: `badgeTone: 'info'` | `badgeTone: 'neutral'` |
| `components/users/UserManagementTab.tsx:198-199` | `technician`: `tone="info"`, `bordered={normRole !== 'technician'}` | `tone={getRoleBadgeTone(u.role)}`, `bordered` |
| `components/users/UserApprovalsTab.tsx:82` | `tone="warning" bordered` (semua peran) | `tone={getRoleBadgeTone(u.role)} bordered` |
| `components/Navbar.tsx:540` | `tone="neutral" size="xs" mono` (semua peran) | `tone={getRoleBadgeTone(user.role)} size="xs" mono bordered` |
| `components/UserRoleSwitcher.tsx:330` | Ternary inline `info`/`accent`/`neutral` + `bordered` | `getRoleBadgeTone(user.role)` + `bordered` (visual tetap sama) |
| `components/SettingsHub.tsx:467` | `card.developerOnly ? 'neutral' : 'accent'` | `card.developerOnly ? 'info' : 'accent'` |

*Catatan*: Avatar `Navbar.tsx:508-516` dan `UserRoleSwitcher.tsx:314-320` sudah sesuai pemetaan kanonik (`developer→info`, `admin→accent`, `technician→neutral`). Teks biasa peran di `UserActivityLogsTab.tsx:381`, `WhatsAppConfigModal.tsx:279`, dan `CreateUserTab.tsx:57` bukan badge sehingga dibiarkan.

### Langkah 5 — Warna Arus Barang (`text-chart-inflow` / `text-chart-outflow`)

| Berkas & Baris | Elemen | Sebelum | Sesudah |
|---|---|---|---|
| `components/dashboard/DashboardKpiCards.tsx:41` | KPI **Barang Masuk** | Default `text-fg` | `valueClass="text-chart-inflow"` |
| `components/dashboard/DashboardKpiCards.tsx:51` | KPI **Barang Keluar** | Default `text-fg` | `valueClass="text-chart-outflow"` |
| `components/TransactionHistory.tsx:328` | KPI **Barang Keluar** | Default `text-fg` | `valueClass="text-chart-outflow"` |
| `components/TransactionHistory.tsx:336` | KPI **Barang Masuk (Restock / Retur)** | `valueClass="text-fg"` | `valueClass="text-chart-inflow"` |
| `components/WeeklyReport.tsx:444` | KPI **Barang Keluar (Periode)** | Default `text-fg` | `valueClass="text-chart-outflow"` |
| `components/WeeklyReport.tsx:452` | KPI **Barang Masuk (Periode)** | `valueClass="text-fg"` | `valueClass="text-chart-inflow"` |
| `components/WeeklyReport.tsx:550` | Angka top barang keluar | `text-fg` | `text-chart-outflow` |
| `components/WeeklyReport.tsx:658` | Kolom tabel **Masuk** | `text-success` | `text-chart-inflow` |
| `components/WeeklyReport.tsx:661` | Kolom tabel **Keluar** | `text-fg` | `text-chart-outflow` |

*Catatan*: **Total Mutasi Barang** (`DashboardKpiCards`) dan **Total Catatan Transaksi** (`TransactionHistory`) tetap netral (`text-fg`). Observasi kontras: di mode terang, `chart-outflow` (`#4c8fb8`) di atas putih ~3,6:1 (lulus AA teks besar KPI ≥ 3:1; teks kecil 12 px pada tabel dapat dievaluasi ulang pada iterasi aksesibilitas berikutnya bila diperlukan).

---

## 5. Daftar Pengecualian Sah (Seluruh Sisa Ramp & `dark:` di `frontend/src`)

Total di luar `theme/palette.ts` dan `dev/PalettePreview.tsx`: **`fam = 323`, `dark: = 125`** pada **38 berkas**.

### A. Lembar Cetak (163 `fam`, 8 `dark:`) — *tidak boleh disentuh*
| Berkas | `fam` | `dark:` | Alasan |
|---|---:|---:|---|
| `components/reports/PrintReportModal.tsx` | 85 | 2 | Lembar cetak A4 laporan (wajib terang/kontras cetak) |
| `components/PrintDocumentModal.tsx` | 44 | 1 | Lembar cetak dokumen berita acara/transaksi |
| `components/BatchLabelPrintModal.tsx` | 34 | 5 | Lembar cetak label QR `210mm × 296mm` + header modal cetak |

### B. Titik Indikator (Solid Status Dots)
| Berkas & Baris | Kelas Tersisa | Alasan |
|---|---|---|
| `components/AppSidebar.tsx:416` | `bg-amber-600` | Titik notifikasi badge menu |
| `components/MobileBottomNav.tsx:115, 164` | `bg-amber-500` | Titik indikator peringatan navigasi bawah mobile |
| `components/common/DataSyncStatus.tsx:94-99, 132-137, 177-180` | `bg-amber-500`, `bg-rose-500`, `bg-emerald-500`, `bg-slate-400` | Titik status sinkronisasi live |
| `components/catalog/CableRollsModal.tsx:524-527, 544-547` | `bg-emerald-500`, `bg-amber-500`, `bg-slate-400` | Titik status roll kabel (Utuh/Terbuka/Habis) |
| `components/catalog/ProductStockDetailScreen.tsx:73-77` | `bg-amber-500`, `bg-rose-500`, `bg-emerald-500` | Titik status stok per kondisi |
| `components/dashboard/CategoryDonutChart.tsx:46` | `ring-white/30` | Cincin tipis pemisah titik legenda warna kategori |

### C. Bar Data
| Berkas & Baris | Kelas Tersisa | Alasan |
|---|---|---|
| `components/common/CardKit.tsx:74, 76, 77` | `bg-amber-500`, `bg-rose-500`, `bg-slate-400` | `SEG_TONE` pada bar progres bersegmen `SegmentBar` |
| `components/SecurityReportModal.tsx:509-510` | `bg-emerald-500`, `bg-amber-500` | Segmen batang ukuran bundle (ideal vs berlebih) |

### D. Blok Kontras Gelap (Sengaja Selalu Gelap)
| Berkas & Baris | Kelas Tersisa | Alasan |
|---|---|---|
| `components/AppSidebar.tsx:736, 748, 782, 796, 804` | `bg-slate-900`, `text-white`, `text-slate-200/300`, `border-slate-700/60`, `dark:bg-dropdown`, `dark:bg-hover` | Tooltip rail desktop & header drawer mobile gelap |
| `components/ChecklistView.tsx:1110-1112` | `text-slate-300`, `bg-slate-900 dark:bg-modal-elevated`, `text-white` | Segmen tab aktif gelap kontras tinggi |
| `components/GoLiveModal.tsx:109, 118, 387-405, 469-470` | `bg-slate-900 dark:bg-inset`, `border-slate-800`, `text-white`, `text-slate-200/300` | Header modal gelap & wadah terminal instruksi CLI Cloudflare |
| `components/MobileAccessModal.tsx:128, 138, 163-164` | `text-slate-300`, `!text-white/80`, `bg-slate-950/10`, `bg-slate-900/80 text-white` | Header modal gelap & overlay hover gelap di atas QR |
| `components/MobileInputScanSheet.tsx:216-225, 296` | `bg-slate-900 dark:bg-modal-elevated`, `text-emerald-400`, `text-white`, `bg-black` | Kartu CTA Scan gelap & viewport kamera |
| `components/SecurityReportModal.tsx:220-256, 486-508` | `bg-amber-500/20`, `text-amber-400`, `bg-slate-900 dark:bg-inset`, `bg-slate-800 dark:bg-code` | Header modal audit gelap & kartu monitor bundle gelap |
| `components/StockInOutModal.tsx:565, 575, 629` | `text-slate-300`, `!text-white`, `bg-black` | Header modal gelap & viewport kamera barcode |
| `components/stock/StockInputModal.tsx:613` | `bg-black` | Viewport kamera barcode |
| `components/ToastContainer.tsx:32-56` | `bg-slate-900 dark:bg-toast`, `bg-rose-900 dark:bg-rose-950`, `text-emerald-400`, `text-rose-300` | Permukaan toast selalu gelap untuk kontras mengambang |
| `components/dashboard/CategoryDonutChart.tsx:49-52` | `text-slate-100`, `border-slate-700 dark:border-line-subtle`, `text-slate-300` | Teks & pemisah di dalam `.ui-chart-tooltip` gelap |
| `components/users/RoleMatrixTab.tsx:122-133` | `!bg-code dark:!bg-inset`, `bg-slate-800 dark:bg-elevated`, `text-slate-100/200/300` | Banner blok kode perintah CLI gelap |

### E. Lainnya (Transparansi, Kompatibilitas CSS, Override Lokal, & False Positive Regex)
| Berkas & Baris | Kelas / Pola | Alasan |
|---|---|---|
| `src/index.css:172, 263, 355-361` | `--color-accent-emerald`, `.dark\:text-white`, `.dark\:text-slate-500`, `.dark\:placeholder-slate-500` | Alias kompatibilitas & aturan penyeimbang kontras global CSS |
| `src/App.tsx:318, 389` | `bg-slate-950/35 dark:bg-slate-950/55`, `border-line/60 dark:border-line/40` | Scrim drawer mobile & opacity footer gelap |
| `components/AppSidebar.tsx:78` | `dark: 'Gelap (Dark)'` | *False positive* regex (kunci objek JS, bukan kelas CSS) |
| `components/AppSidebar.tsx:579, 830` | `bg-inset dark:bg-hover/70` | Permukaan sub-blok footer sidebar (opasitas berbeda) |
| `components/Dashboard.tsx:523, 538, 542` | `text-fg-sub dark:text-fg-muted`, `divide-line/70 dark:divide-line-subtle`, `bg-inset/70 dark:bg-inset` | Fine-tuning opasitas & kontras gelap kartu daftar |
| `components/GoLiveModal.tsx:515` | `<code>dark:divide-slate-700</code>` | *False positive* teks dokumentasi UI literal |
| `components/MobileAccessModal.tsx:73` | `dark: '#0f172a'` | *False positive* regex (opsi pustaka QRCode, bukan kelas CSS) |
| `components/MobileAccessModal.tsx:151, 159, 188, 204, 221, 252, 285, 312` | `bg-white` (bingkai QR), `bg-inset dark:bg-elevated`, `dark:hover:bg-modal-elevated/60` | Kanvas putih wajib agar QR mudah dipindai & permukaan beda nilai terang |
| `components/MobileBottomNav.tsx:89` | `border-line/80 dark:border-line/45` | Penipisan border bar bawah di mode gelap |
| `components/MobileInputScanSheet.tsx:244, 273` | `hover:bg-slate-100/80 dark:hover:bg-btn-secondary-hover/60`, `hover:bg-inset dark:hover:bg-btn-secondary-hover` | Hover beda nilai terang/gelap |
| `components/Navbar.tsx:235, 266, 301, 332, 371, 404, 445, 499, 538, 577, 593, 641` | `bg-inset dark:bg-hover/70..80`, `bg-slate-900/5 dark:bg-elevated`, `dark:border-line/50`, `dark:focus:border-accent` | Chip transparan header & hover/focus berbeda terang vs gelap |
| `components/SettingsHub.tsx:499, 503` | `border-line-subtle dark:border-line`, `text-fg dark:text-accent-text` | Garis pemisah mobile & warna link *"Buka"* (`slate-900` terang / `emerald-400` gelap) |
| `components/ThemeSelector.tsx:18-19, 42-43, 53, 64` | `bg-white`, `text-slate-900`, `bg-inset dark:bg-hover/65..75`, `bg-slate-200 dark:bg-input` | Highlight pill pemilih tema terang & track `dark:bg-input` |
| `components/TrashModal.tsx:139` | `divide-line dark:divide-line-subtle` | Pembatas daftar lebih halus di gelap |
| `components/common/AlertBanner.tsx:93` | Hover opasitas tombol tutup dengan `dark:` | Opasitas hover kontekstual alert |
| `components/common/CardKit.tsx:55, 81-87, 161, 300` | Border `inverse`, `ACTIVE_KPI_RING`, `border-line dark:border-line/50` | Cincin fokus aktif kartu KPI & penipisan border gelap |
| `components/common/Checkbox.tsx:71` | `border-line-strong dark:border-line` | Kontras border checkbox gelap |
| `components/common/ConfirmDeleteModal.tsx:213` | `!border-amber-300 dark:!border-amber-700 focus:!border-amber-600` | Override `!important` input re-auth |
| `components/common/DataSyncStatus.tsx:89` | `hover:bg-btn-secondary-bg/80 dark:hover:bg-hover`, `dark:border-line/40` | Hover & border transparan pill sinkronisasi |
| `components/common/FormControls.tsx:37, 40` | `focus:border-accent-strong dark:focus:border-accent`, `focus:border-rose-700 dark:focus:border-rose-300` | Kontras border fokus valid/error |
| `components/common/Radio.tsx:56, 94` | `border-line-strong dark:border-line`, `bg-white` | Border gelap & titik dalam putih radio aktif |
| `components/common/SlidingTabs.tsx:37` | `bg-accent-strong dark:bg-accent` | Garis bawah tab aktif (marker grafis) |
| `components/common/Switch.tsx:93, 97` | `border-line dark:border-line-subtle`, `bg-white` | Border track gelap & knob putih switch |
| `components/common/Tabs.tsx:45, 55, 62, 69, 124` | `bg-accent-strong dark:bg-accent`, `bg-track`, `bg-cta`, `text-white`, `dark:border-line-subtle` | Marker & label tab aktif |
| `components/dashboard/TopMovingBarChart.tsx:66` | `bg-slate-900/5 dark:bg-dropdown text-fg-sub dark:text-fg-label` | Lencana nomor urut transparan |
| `components/settings/SystemCheckPanel.tsx:549` | `bg-card dark:bg-inset hover:bg-hover dark:hover:bg-hover/60` | Baris diagnostik dengan hover beda opasitas |
| `components/users/UserActivityLogsTab.tsx:295, 302` | `bg-card dark:bg-inset`, `bg-inset dark:bg-hover` | Bingkai & tulang skeleton log aktivitas |
| `components/users/UserManagementTab.tsx:186` | `bg-card dark:bg-inset` | Baris daftar pengguna di dalam kartu modal/tab |

---

## 6. Hasil Verifikasi

Perintah dijalankan: `npm run lint && npm run build && npm run lint:colors` (exit code **`0`**):

```text
> fieldops-it-inventory@1.4.1 lint
> tsc --noEmit && npm run lint:colors

> fieldops-it-inventory@1.4.1 lint:colors
> node scripts/lint-colors.mjs

=== lint:colors ===
Ringkasan: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
Ringkasan [var(--color-: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.

> fieldops-it-inventory@1.4.1 build
> npm run build:frontend

> fieldops-it-inventory@1.4.1 build:frontend
> vite build --outDir dist frontend

vite v8.4.4 building client environment for production...
✓ 3049 modules transformed.
✓ built in 1.76s
PWA v2.0.0
mode      generateSW
precache  73 entries (3850.17 KiB)
files generated
  dist/sw.js
  dist/workbox-afac4cd2.js

> fieldops-it-inventory@1.4.1 lint:colors
> node scripts/lint-colors.mjs

=== lint:colors ===
Ringkasan: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
Ringkasan [var(--color-: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
```

*(Peringatan bawaan Vite terkait `__dirname` dan ekstensi `.ts` di `vite.config.ts` tidak berubah dan tidak disentuh.)*

### Pemeriksaan yang Dilewati
- **Uji visual manual di browser (Terang/Gelap/Mobile/Desktop/`prefers-reduced-motion`)**: dilewati karena tidak ada sesi browser interaktif otomatis pada putaran ini; disarankan pemeriksaan cepat pada badge peran (Langkah 4) dan angka KPI Barang Masuk/Keluar (Langkah 5) di kedua tema.
- **Uji regresi backend (`backend/src/tests/*.test.ts`)**: tidak dijalankan karena perubahan hanya menyentuh `frontend/` dan dokumentasi.
- **`npm audit`**: dilewati karena tidak ada perubahan dependensi (`package.json` tidak disentuh).

---

## 7. Berkas yang Diperbarui
- Token & CSS: `frontend/src/theme/palette.ts`, `frontend/src/index.css`, `frontend/src/dev/PalettePreview.tsx`
- Role pasangan `dark:` (20 berkas) & kelas bersama (`.ui-icon-tile`, `.ui-chart-tooltip`)
- Sapuan akhir: `SettingsHub.tsx`, `TransactionAttributionFields.tsx`, `CreateUserTab.tsx`, `CatalogDisplayControls.tsx`, `CatalogSummaryCards.tsx`, `SecurityReportModal.tsx`, `ReportsAndActivityView.tsx`
- Badge peran: `frontend/src/utils/permissions.ts`, `RoleMatrixTab.tsx`, `UserManagementTab.tsx`, `UserApprovalsTab.tsx`, `UserRoleSwitcher.tsx`, `Navbar.tsx`, `SettingsHub.tsx`
- KPI & angka arus barang: `DashboardKpiCards.tsx`, `TransactionHistory.tsx`, `WeeklyReport.tsx`
- Dokumentasi & laporan: `docs/TEMA_DAN_DESAIN.md`, `CHANGELOG.md`, `docs/CHANGELOG.md`, `laporan_fase2E3b_progress.md`, `laporan_fase2E3b.md`
