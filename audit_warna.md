# Audit Pemakaian Warna — `frontend/src` & `frontend/index.html`

> **Mode Audit:** READ-ONLY (tidak ada file kode yang diubah, tidak ada migrasi dimulai).  
> **Sumber Warna Tunggal:** `frontend/src/theme/palette.ts` (OKLCH: `neutral`, `accent`, `warning`, `danger` + `roles` + `gradients`), disuntikkan oleh `applyPalette()` (`frontend/src/theme/themeService.ts`) di `frontend/src/main.tsx`, dipetakan ke utilitas Tailwind via `@theme inline` di `frontend/src/index.css`.  
> **Target Proporsi:** **60%** netral dominan (`bg-page`, `surface-card`) · **30%** struktur (`inset`, `border`, teks, tombol primer) · **10%** aksen emerald · **status** (amber/rose, di luar skema 60-30-10).

---

## Ringkasan Angka

| Metrik Audit | Jumlah | Catatan |
|---|---:|---|
| Total berkas dipindai (`frontend/src/**` + `frontend/index.html`) | **116** | `palette.ts` dikecualikan dari hitungan pelanggaran karena merupakan sumber tunggal |
| Total warna literal di luar `palette.ts` (`hex` + `rgba`) | **282** | **203 `hex`** + **79 `rgba`** (`0` `hsl()`, `0` `oklch()` di luar `palette.ts`) |
| Berkas dengan warna literal (di luar `palette.ts`) | **4** | `index.css` (224), `index.html` (50), `BatchLabelPrintModal.tsx` (6), `MobileAccessModal.tsx` (2). *(False positive `&#039;` di `utils/security.ts:57` dikecualikan.)* |
| Total kemunculan kelas Tailwind warna | **3.942** | Tersebar di **73 berkas** |
| Total referensi `var(--color-*)` di file `.ts/.tsx` | **461** | Masih merujuk ke variabel lama di `index.css`, bukan nama token `palette.ts` |
| Keluarga warna Tailwind ditemukan | **11** | `slate`, `emerald`, `rose`, `amber`, `blue`, `teal`, `cyan`, `indigo`, `sky`, `red`, `purple` |
| Langkah warna belum ada di `palette.ts` / `@theme inline` | **1.119** | Termasuk `emerald` (136), `amber` (154), `rose` (185), `slate-750` (1), plus 7 keluarga warna lain (234) |
| Total kemunculan `blue-600` (aksen kedua) | **20 baris** (22 hit) | Tersebar di **11 berkas** (termasuk `Checkbox.tsx`, `CardKit.tsx`, `Tabs.tsx`, `AppSidebar.tsx`, `Navbar.tsx`, `DownloadModal.tsx`, dll.) |
| Variabel warna lama di `index.css` yang sudah menunjuk ke `palette.ts` | **0** | Seluruh `:root` & `.dark` di `index.css` masih memakai nilai literal `hex`/`rgba` |

### Distribusi Kelas Tailwind per Keluarga (Ringkas)

| Keluarga | Total Hit | Persentase | Peran Target | Status di `palette.ts` |
|---|---:|---:|---|---|
| `slate` | 2.519 | 63,9% | 60% / 30% (netral & struktur) | Lengkap kecuali `750` (1 hit) |
| `emerald` | 724 | 18,4% | 10% (aksen utama) | Sebagian (kurang `100, 200, 800, 900, 950`) |
| `rose` | 252 | 6,4% | status (danger) | Sebagian (kurang `100, 200, 400, 500, 600, 800, 900, 950`) |
| `amber` | 213 | 5,4% | status (warning) | Sebagian (kurang `100, 200, 400, 500, 600, 800, 900, 950`) |
| `blue` | 123 | 3,1% | ⚠️ aksen ganda / info | ❌ Belum ada |
| `teal` | 27 | 0,7% | aksen liar / kategori | ❌ Belum ada |
| `cyan` | 24 | 0,6% | info / aksen liar | ❌ Belum ada |
| `indigo` | 22 | 0,6% | aksen liar | ❌ Belum ada |
| `sky` | 21 | 0,5% | info / aksen liar | ❌ Belum ada |
| `red` | 13 | 0,3% | duplikat status danger (`rose`) | ❌ Belum ada |
| `purple` | 4 | 0,1% | aksen liar | ❌ Belum ada |

> **Temuan Kritis #1 — Konflik Dark Mode:** `frontend/src/index.css` blok `.dark` (baris 184–204) masih menimpa `--color-slate-50..950`, `--color-emerald-400/950`, `--color-amber-300/400/950`, `--color-rose-300/400/950`, dan `--color-blue-400/950` dengan hex *Slate Charcoal*. Akibatnya mode gelap masih memakai nilai hex lama alih-alih OKLCH `palette.ts`.  
> **Temuan Kritis #2 — Pemakaian Aksen Ganda & Melebihi 10%:** Rata-rata proporsi kelas `emerald` + `blue` mencapai **21,5%** dari total kelas warna (di atas target 10%), terutama pada modal utilitas (`MobileAccessModal`, `GoLiveModal`, `BoxContentModal`, `DownloadModal`, `SecurityReportModal`, `ChecklistView`, `AppSidebar`).

---

## 1. Audit Semua Warna Literal (`hex`, `rgba()`, `hsl()`, `oklch()`)

Tidak ditemukan `rgb()`, `hsl()`, atau `oklch()` literal di luar `frontend/src/theme/palette.ts`, dan tidak ditemukan kelas arbitrary Tailwind seperti `bg-[#...]` / `text-[rgb(...)]`.

| Berkas | Baris | Nilai / Pola Literal | Jumlah | Peran yang Disarankan |
|---|---|---|---:|---|
| `frontend/src/index.css` | 16–26 | `@theme`: `--color-emerald-50..950` (`#f1f7f4` … `#153027`) | 11 hex | **10%** (hapus agar seluruh langkah merujuk ke `palette.ts` via `@theme inline`) |
| `frontend/src/index.css` | 53–110 | `:root` token permukaan, teks, border, brand, status, tombol, scrollbar (`#f4f6f9`, `#ffffff`, `#0f172a`, `#4c9475`, dll.) | 45 hex | **60/30/10/status** (petakan ke variabel `palette.ts`) |
| `frontend/src/index.css` | 136–140 | `:root` `--stripe-color`, `--skeleton-base` (`#e2e8f0`), `--skeleton-shine` (`rgba(255,255,255,0.75)`) | 1 hex, 2 rgba | **30%** (struktur loading/inset) |
| `frontend/src/index.css` | 143–152 | `:root` `--chart-inflow` (`#3e8567`), `--chart-outflow` (`#4c8fb8`), `--chart-axis` (`#586577`), `--chart-slot-1..6` (`#2563eb` … `#0891b2`), `--chart-slot-other` (`#64748b`) | 10 hex | **10% / grafik** (pindahkan ke grup `chart` di `palette.ts` atau biarkan terisolasi khusus grafik) |
| `frontend/src/index.css` | 159–278 | `.dark` override lengkap permukaan, teks, border, ramp `--color-slate-*`, `--color-emerald-*`, `--color-amber-*`, `--color-rose-*`, `--color-blue-*`, status, tombol, scrollbar, skeleton, chart | 65+ hex & rgba | **60/30/10/status** (hapus override ramp hex; gunakan `roles.dark` di `palette.ts`) |
| `frontend/src/index.css` | 285–290 | `body` (terang): `#e6ebf1`, `#dce3ec`, `#cbd5e1`, `#b8c4d4`, `rgba(76, 148, 117, 0.16)` | 4 hex, 1 rgba | **60%** latar halaman (`--bg-page` + `--grad-glow`) |
| `frontend/src/index.css` | 296–301 | `.dark body`: `#181d26`, `rgba(44,54,71,0.58)`, `rgba(34,42,56,0.70)`, `rgba(24,29,38,0.92)`, `rgba(76,148,117,0.11)` | 1 hex, 4 rgba | **60%** latar halaman (`--bg-page` + `--grad-glow`) |
| `frontend/src/index.css` | 318–324 | Label / teks sekunder override (`#e6ebf2`, `#a7b4c6`, `#9fb0c4`) | 3 hex | **30%** (`--text-main` / `--text-sub` / `--text-muted`) |
| `frontend/src/index.css` | 338, 355 | `.glass` / elevated border `rgba(148, 163, 184, 0.14 / 0.22)` | 2 rgba | **30%** (`--border`) |
| `frontend/src/index.css` | 376, 379 | `.ui-modal-backdrop`: `rgba(15, 23, 42, 0.48)` / `rgba(16, 21, 30, 0.62)` | 2 rgba | **30%** (overlay scrim netral) |
| `frontend/src/index.css` | 457 | `accent-color: #33795c;` | 1 hex | **10%** (`var(--accent-strong)`) |
| `frontend/src/index.css` | 507–518 | Ring validasi form valid: `#4c9475`, `#33795c`, `#83c1a4` + `rgba(76,148,117,...)`, `rgba(51,121,92,...)`, `rgba(131,193,164,...)`, `rgba(112,179,148,...)` | 3 hex, 6 rgba | **10%** / **status** (`--accent`, `--accent-strong`) |
| `frontend/src/index.css` | 523–536 | Ring validasi form invalid: `#d85c6c`, `#c24153`, `#f29ca7` + `rgba(216,92,108,...)`, `rgba(242,156,167,...)` | 3 hex, 6 rgba | **status** (danger) |
| `frontend/src/index.css` | 573–574 | `.ui-notch-bg` CSS mask `#000` | 2 hex | **teknis** (alpha mask, boleh tetap `#000`) |
| `frontend/src/index.css` | 612, 617 | Stroke/border toast: `rgba(148, 163, 184, 0.16 / 0.24)` | 2 rgba | **30%** (`--border`) |
| `frontend/src/index.css` | 654–662 | `@media print`: `#ffffff`, `#000000`, `#333333`, `#cccccc` | 7 hex | **cetak A4** (boleh dipertahankan putih-hitam murni untuk tinta) |
| `frontend/index.html` | 12 | `<meta name="theme-color" content="#181d26" />` | 1 hex | **60%** (samakan dengan `neutral[900]`/`[950]`) |
| `frontend/index.html` | 56–60 | `#app-splash`: `#f4f6f9`, `#0f172a`, `#181d26`, `#e4e9f0` | 4 hex | **60%/30%** (layar pembuka pra-JS; perlu tetap literal tersinkron) |
| `frontend/index.html` | 66–80 | `#app-splash` kartu logo & shadow: `#ffffff`, `#dde4ee`, `#28303f`, `rgba(...)` | 3 hex, 7 rgba | **60%/30%** (sinkronkan dengan `neutral`) |
| `frontend/index.html` | 86, 96, 100, 110 | Shimmer judul & subjudul `#app-splash`: `#0f172a`, `#4c9475`, `#c7d1de`, `#e6ebf2`, `#93c3ab`, `#586577`, `#33795c`, `#a7b4c6`, `#e4e9f0`, `#83c1a4` | 23 hex | **30%/10%** (sinkronkan dengan ramp `neutral` & `accent`) |
| `frontend/index.html` | 113–134 | `.sp-slow` & fallback reduced-motion: `#586577`, `#33795c`, `#a7b4c6`, `#83c1a4`, `#0f172a`, `#e4e9f0` | 12 hex | **30%/10%** |
| `frontend/src/components/BatchLabelPrintModal.tsx` | 152, 230, 368, 382, 395, 620 | QR SVG `fill="#000"`, `stroke="#fff"`, latar cetak `#ffffff !important` (×3), teks label `#111` | 6 hex | **cetak/QR** (hitam-putih wajib untuk keterbacaan scanner & printer A4) |
| `frontend/src/components/MobileAccessModal.tsx` | 72–73 | Konfigurasi QR: `dark: '#0f172a'`, `light: '#ffffff'` | 2 hex | **30%/60%** (QR kontras tinggi; bisa dipertahankan atau diambil dari token) |

### Catatan Khusus Komponen Recharts & Gaya Cetak/Ekspor

- **`TrendAreaChart.tsx`** (L141–L190): **sudah bersih dari hex literal**; seluruh warna memakai `var(--chart-inflow)`, `var(--chart-outflow)`, `var(--chart-axis)`, dan `var(--color-surface-card)`.
- **`CategoryDonutChart.tsx`** (L47, L110): **tidak ada hex literal di file komponen**; warna slice berasal dari `Dashboard.tsx` (L241–L246, L282) yang memakai `var(--chart-slot-1..6)` dan `var(--chart-slot-other)`.
- **`PrintDocumentModal.tsx` & `PrintReportModal.tsx`**: tidak memakai hex literal di JS/TS, tetapi masih memakai kelas Tailwind `emerald`, `amber`, `red`, `slate`.
- **`index.css` `@media print`** (L654–L662) & **`BatchLabelPrintModal.tsx`** (L152–L620): memakai `#ffffff` / `#000000` / `#111` / `#333333` / `#cccccc` khusus tinta cetak (disarankan dipertahankan).

---

## 2. Rekap Kelas Tailwind Warna per Keluarga & Langkah (`50`–`950`)

| Keluarga | `50` | `100` | `200` | `300` | `400` | `500` | `600` | `700` | `750` | `800` | `900` | `950` | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`slate`** | 41 | 163 | 229 | 304 | 461 | 426 | 218 | 245 | **1** | 111 | 313 | 7 | **2.519** |
| **`emerald`** | 33 | **13** | **27** | 34 | 203 | 85 | 126 | 107 | - | **33** | **15** | **48** | **724** |
| **`rose`** | 17 | **2** | **10** | 16 | **64** | **22** | **49** | 34 | - | **11** | **6** | **21** | **252** |
| **`amber`** | 8 | **2** | **9** | 17 | **53** | **31** | **34** | 34 | - | **11** | **4** | **10** | **213** |
| `blue` | 3 | 6 | 4 | 9 | 31 | 19 | 22 | 15 | - | 6 | - | 8 | **123** |
| `teal` | 1 | - | 2 | 2 | 8 | - | 5 | 3 | - | 3 | 2 | 1 | **27** |
| `cyan` | 2 | - | - | 1 | 8 | - | 5 | 5 | - | 1 | - | 2 | **24** |
| `indigo` | 3 | - | 1 | 1 | 6 | 1 | 5 | 2 | - | - | - | 3 | **22** |
| `sky` | 1 | 1 | 1 | 3 | 4 | 1 | 2 | 4 | - | 2 | 1 | 1 | **21** |
| `red` | - | - | - | - | 4 | 3 | 1 | 4 | - | 1 | - | - | **13** |
| `purple` | - | - | - | - | 2 | - | 2 | - | - | - | - | - | **4** |

---

## 3. Langkah Warna yang Dipakai Kode tetapi BELUM Ada di `palette.ts` / `@theme inline`

### A. Keluarga yang Sudah Ada di `palette.ts` (Perlu Dilengkapi Langkahnya)

| Keluarga | Langkah Hilang | Total Hit | Prioritas Tinggi (Paling Sering Dipakai) |
|---|---|---:|---|
| **`emerald`** | `100` (13), `200` (27), `800` (33), `900` (15), `950` (48) | **136** | `950` (48), `800` (33), `200` (27) — dipakai luas di badge & dark mode |
| **`amber`** | `100` (2), `200` (9), `400` (53), `500` (31), `600` (34), `800` (11), `900` (4), `950` (10) | **154** | `400` (53), `600` (34), `500` (31) — wajib untuk status peringatan |
| **`rose`** | `100` (2), `200` (10), `400` (64), `500` (22), `600` (49), `800` (11), `900` (6), `950` (21) | **185** | `400` (64), `600` (49), `500` (22), `950` (21) — wajib untuk status bahaya/error |
| **`slate`** | `750` (1) | **1** | Bukan langkah bawaan Tailwind — ditemukan di `BatchLabelPrintModal.tsx:526` (`hover:bg-slate-750`) |

### B. Keluarga Warna yang Belum Ada Sama Sekali di `palette.ts`

| Keluarga | Langkah Dipakai | Total Hit | Rekomendasi |
|---|---|---:|---|
| `blue` | `50, 100, 200, 300, 400, 500, 600, 700, 800, 950` | **123** | Tambah ramp `info` di `palette.ts` bila tetap ingin warna info, **atau** konsolidasikan ke `slate`/`emerald` agar tidak menjadi aksen kedua |
| `teal` | `50, 200, 300, 400, 600, 700, 800, 900, 950` | **27** | Konsolidasikan ke `emerald` |
| `cyan` | `50, 300, 400, 600, 700, 800, 950` | **24** | Konsolidasikan ke `info` (`blue`) atau `slate` |
| `indigo` | `50, 200, 300, 400, 500, 600, 700, 950` | **22** | Konsolidasikan ke `slate` / `info` |
| `sky` | `50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950` | **21** | Konsolidasikan ke `info` (`blue`) atau `slate` |
| `red` | `400, 500, 600, 700, 800` | **13** | Konsolidasikan seluruhnya ke `rose` (`danger`) |
| `purple` | `400, 600` | **4** | Konsolidasikan ke `slate` / `info` |

---

## 4. Pemakaian Aksen `emerald` dan `blue` (termasuk `blue-600`) per Layar

### Layar / Komponen yang Ditandai ⚠️ (Aksen > 10% ATAU Dua Aksen Sekaligus)

| Berkas / Layar | Total TW | `emerald` | `blue` | % Aksen (`em+bl`) | Bendera | Lokasi `blue-600` |
|---|---:|---:|---:|---:|---|---|
| `frontend/src/components/MobileAccessModal.tsx` | 134 | 64 | 16 | **59,7%** | 🔴 >10% & 2 aksen | — (pakai `blue-100/300/800/950`) |
| `frontend/src/components/common/Checkbox.tsx` | 21 | 10 | 9 | **90,5%** | 🔴 2 aksen (emerald+blue) | L38 (×2), L73 (×2) |
| `frontend/src/components/GoLiveModal.tsx` | 188 | 67 | 8 | **39,9%** | 🔴 >10% & 2 aksen (+teal 19) | L193, L291, L361 |
| `frontend/src/components/AppSidebar.tsx` | 82 | 28 | 4 | **39,0%** | 🔴 >10% & 2 aksen (+teal/indigo) | L238, L320 |
| `frontend/src/components/stock/BoxContentModal.tsx` | 105 | 40 | 0 | **38,1%** | 🔴 >10% | — |
| `frontend/src/components/DownloadModal.tsx` | 63 | 6 | 16 | **34,9%** | 🔴 >10% & 2 aksen (blue dominan) | L177 |
| `frontend/src/components/SecurityReportModal.tsx` | 159 | 30 | 17 | **29,6%** | 🔴 >10% & 2 aksen | L289, L293 |
| `frontend/src/components/common/Tabs.tsx` | 31 | 5 | 4 | **29,0%** | 🔴 2 aksen (+cyan 4) | L46 |
| `frontend/src/components/stock/StockInputModal.tsx` | 70 | 20 | 0 | **28,6%** | 🔴 >10% | — |
| `frontend/src/components/catalog/ProductSummaryTable.tsx` | 49 | 14 | 0 | **28,6%** | 🔴 >10% | — |
| `frontend/src/components/MobileInputScanSheet.tsx` | 45 | 12 | 0 | **26,7%** | 🔴 >10% | — |
| `frontend/src/components/common/CardKit.tsx` | 99 | 11 | 15 | **26,3%** | 🔴 >10% & 2 aksen (+indigo 6) | L45, L99 |
| `frontend/src/components/BatchLabelPrintModal.tsx` | 92 | 24 | 0 | **26,1%** | 🔴 >10% | — |
| `frontend/src/components/dashboard/TrendAreaChart.tsx` | 23 | 4 | 2 | **26,1%** | 🟠 2 aksen (legenda grafik) | — |
| `frontend/src/components/catalog/CatalogV2Manager.tsx` | 227 | 51 | 0 | **22,5%** | 🔴 >10% | — |
| `frontend/src/components/ChecklistView.tsx` | 135 | 27 | 2 | **21,5%** | 🔴 >10% & 2 aksen | L1213 |
| `frontend/src/components/catalog/CatalogImportModal.tsx` | 99 | 21 | 0 | **21,2%** | 🔴 >10% (+sky 10) | — |
| `frontend/src/components/SNPatternSettingsModal.tsx` | 80 | 17 | 0 | **21,2%** | 🔴 >10% | — |
| `frontend/src/components/StockInOutModal.tsx` | 74 | 15 | 0 | **20,3%** | 🔴 >10% | — |
| `frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx` | 69 | 13 | 0 | **18,8%** | 🔴 >10% | — |
| `frontend/src/components/UserRoleSwitcher.tsx` | 27 | 4 | 1 | **18,5%** | 🟠 2 aksen (+cyan 1) | L293 (cek `blue` avatar role) |
| `frontend/src/components/catalog/CatalogManageTab.tsx` | 147 | 27 | 0 | **18,4%** | 🔴 >10% | — |
| `frontend/src/components/catalog/ProductStockDetailScreen.tsx` | 118 | 21 | 0 | **17,8%** | 🔴 >10% | — |
| `frontend/src/components/TransactionHistory.tsx` | 110 | 11 | 7 | **16,4%** | 🔴 >10% & 2 aksen | L378, L485 |
| `frontend/src/components/Navbar.tsx` | 132 | 15 | 4 | **14,4%** | 🔴 >10% & 2 aksen | L59, L508 |
| `frontend/src/components/TicketIntegrationHub.tsx` | 244 | 29 | 2 | **12,7%** | 🟠 >10% & 2 aksen | — |
| `frontend/src/components/WeeklyReport.tsx` | 118 | 10 | 2 | **10,2%** | 🟠 2 aksen | L439 |

*(Catatan: `PWAInstallButton.tsx` memiliki `blue: 3` tanpa `emerald`, sehingga `50%` biru; `ThemeSelector.tsx` dan `ToastContainer.tsx` memiliki proporsi kecil namun tetap mencampur `emerald` + `blue`.)*

---

## 5. Status Variabel CSS Warna Lama di `frontend/src/index.css`

**Ringkasan:** **0 dari 76 variabel warna** di `:root` / `.dark` yang sudah menunjuk ke variabel palet baru (`--neutral-*`, `--accent-*`, `--warning-*`, `--danger-*`, atau `--bg-page` / `--surface-card` dari `themeService.ts`).

| Grup Variabel Lama (`index.css`) | Baris (`:root` / `.dark`) | Nilai Saat Ini | Menunjuk ke `palette.ts`? | Peran Target |
|---|---|---|---|---|
| `--color-bg-page`, `--color-surface-card` | L53–L54 / L159–L160 | Hex literal (`#f4f6f9`, `#ffffff` / `#181d26`, `#212834`) | ❌ Tidak | **60%** (`var(--bg-page)`, `var(--surface-card)`) |
| `--color-surface-inset`, `elevated`, `dropdown`, `modal`, `modal-elevated`, `toast`, `hover`, `active`, `input`, `code` | L55–L64 / L161–L170 | Hex literal | ❌ Tidak | **30%** (`var(--surface-inset)` / ramp `neutral`) |
| `--color-text-main`, `sub`, `muted`, `inverse` | L67–L70 / L173–L176 | Hex literal | ❌ Tidak | **30%** (`var(--text-main)`, `var(--text-sub)`, `var(--text-muted)`) |
| `--color-border-subtle`, `default`, `strong` | L73–L75 / L179–L181 | Hex (terang) / `rgba` (gelap) | ❌ Tidak | **30%** (`var(--border)` / `color-mix`) |
| `--color-brand-primary`, `--color-brand-fg`, `--color-accent-emerald` | L78–L80 / L207–L209 | Hex literal (`#0f172a`, `#ffffff`, `#4c9475`) | ❌ Tidak | **30%/10%** (`var(--ink)`, `var(--on-ink)`, `var(--accent)`) |
| `--color-success-*`, `--color-warning-*`, `--color-danger-*` | L83–L98 / L212–L227 | Hex literal / `rgba` | ❌ Tidak | **status** (`var(--success-bg/fg)`, `var(--warning-bg/fg)`, `var(--danger-bg/fg)`) |
| `--color-info-*` | L91–L94 / L220–L223 | Hex literal / `rgba` (cyan) | ❌ Tidak | **status/info** (tambah di `palette.ts` atau arahkan ke `neutral`/`accent`) |
| `--color-btn-secondary-*`, `outline-*`, `ghost-hover` | L101–L106 / L230–L235 | Hex literal / `rgba` | ❌ Tidak | **30%** (ramp `neutral`) |
| `--color-scrollbar-track`, `--color-scrollbar-thumb` | L109–L110 / L238–L239 | Hex literal | ❌ Tidak | **30%** (ramp `neutral`) |
| Override `.dark`: `--color-slate-50..950`, `--color-emerald-400/950`, `--color-amber-300/400/950`, `--color-rose-300/400/950`, `--color-blue-400/950` | L184–L204 | Hex literal *Slate Charcoal* | ❌ **Konflik langsung** | Hapus override ini agar `@theme inline` & `palette.ts` berlaku konsisten |
| `--stripe-color`, `--skeleton-base`, `--skeleton-shine` | L136–L140 / L264–L267 | Hex / `rgba` literal | ❌ Tidak | **30%** |
| `--chart-inflow`, `outflow`, `axis`, `slot-1..6`, `slot-other` | L143–L152 / L269–L278 | Hex literal | ❌ Tidak | **10% / grafik** |
| `@media print`: `--color-bg-page`, `surface-card`, `text-main`, `text-sub`, `border-default` | L654–L658 | `#ffffff` / `#000000` / `#333333` / `#cccccc` `!important` | ❌ Tidak (sengaja untuk cetak) | **cetak A4** |

---

## 6. Tabel Lengkap per Berkas (73 Berkas Tailwind Warna)

| Berkas | Baris `blue-600` / Literal | Total TW | Rincian Keluarga | Langkah Hilang di `palette.ts` | Peran yang Disarankan |
|---|---:|---:|---|---|---|
| `frontend/src/components/TicketIntegrationHub.tsx` | — | 244 | `slate:179, emerald:29, rose:23, amber:11, blue:2` | `amber:[400,600,950]; blue:[400,700]; emerald:[800,900,950]; rose:[400,600,800,900,950]` | 60/30/10/status (kurangi `emerald` & `blue` -> `slate`) |
| `frontend/src/components/catalog/CatalogV2Manager.tsx` | — | 227 | `slate:141, emerald:51, rose:29, amber:6` | `amber:[400,500]; emerald:[800,950]; rose:[400,500,600,800,950]` | 60/30/10/status (trim `emerald` ke ≤10%) |
| `frontend/src/components/GoLiveModal.tsx` | `blue-600` @193,291,361 | 188 | `slate:92, emerald:67, teal:19, blue:8, indigo:2` | `blue:[400,600,700]; emerald:[200,800,900,950]; indigo:[400,600]; teal:[50..950]` | 60/30/10 (satukan `teal/blue/indigo` -> `slate`/`emerald`) |
| `frontend/src/components/SecurityReportModal.tsx` | `blue-600` @289,293 | 159 | `slate:75, emerald:30, amber:20, blue:17, rose:15, purple:2` | `amber:[200..950]; blue:[50..950]; emerald:[200,900,950]; purple:[400,600]; rose:[200..950]` | 60/30/10/status (buang `purple`, kurangi `blue`) |
| `frontend/src/components/catalog/CatalogManageTab.tsx` | — | 147 | `slate:105, emerald:27, rose:13, amber:2` | `amber:[500]; emerald:[950]; rose:[400,600,950]` | 60/30/10/status |
| `frontend/src/components/ChecklistView.tsx` | `blue-600` @1213 | 135 | `slate:74, emerald:27, amber:16, rose:16, blue:2` | `amber:[200..950]; blue:[400,600]; emerald:[200,800,900,950]; rose:[200..950]` | 60/30/10/status (pindah `blue-600` -> `slate`/`emerald`) |
| `frontend/src/components/MobileAccessModal.tsx` | 2 hex @72–73 | 134 | `emerald:64, slate:51, blue:16, teal:2, amber:1` | `amber:[500]; blue:[100,300,800,950]; emerald:[100..950]; teal:[700,900]` | 60/30/10 (terlalu dominan `emerald`, trim drastis) |
| `frontend/src/components/Navbar.tsx` | `blue-600` @59,508 | 132 | `slate:96, emerald:15, rose:9, blue:4, amber:2, teal:2, purple:2, indigo:1, cyan:1` | `amber, blue, cyan, indigo, purple, rose, teal` | 60/30/10/status (netralkan ikon warna-warni) |
| `frontend/src/components/WeeklyReport.tsx` | `blue-600` @439 | 118 | `slate:92, emerald:10, amber:8, red:4, rose:2, blue:2` | `amber:[400,600,800]; blue:[400,600]; red:[400,600,700]; rose:[400,600]` | 60/30/10/status (`red` -> `rose`) |
| `frontend/src/components/catalog/ProductStockDetailScreen.tsx` | — | 118 | `slate:74, emerald:21, rose:16, amber:6, sky:1` | `amber:[400,500,600]; emerald:[200,800,900,950]; rose:[200..950]; sky:[500]` | 60/30/10/status |
| `frontend/src/components/settings/SystemCheckPanel.tsx` | — | 117 | `slate:88, emerald:15, amber:6, rose:6, sky:2` | `amber:[400]; rose:[400,600]; sky:[400,600]` | 60/30/10/status |
| `frontend/src/components/TransactionHistory.tsx` | `blue-600` @378,485 | 110 | `slate:80, amber:12, emerald:11, blue:7` | `amber:[200..950]; blue:[300,400,600,700]` | 60/30/10/status |
| `frontend/src/components/catalog/CableRollsModal.tsx` | — | 106 | `slate:78, cyan:14, emerald:6, amber:4, rose:4` | `amber:[400,500]; cyan:[50..950]; rose:[400,600]` | 60/30/10/status (`cyan` -> `slate`/`emerald`) |
| `frontend/src/components/stock/BoxContentModal.tsx` | — | 105 | `emerald:40, slate:34, rose:17, amber:8, sky:6` | `amber, emerald, rose, sky` | 60/30/10/status (trim `emerald`, `sky` -> `slate`) |
| `frontend/src/components/catalog/CatalogImportModal.tsx` | — | 99 | `slate:46, emerald:21, rose:12, sky:10, amber:10` | `amber, emerald, rose, sky` | 60/30/10/status (`sky` -> `slate`/`info`) |
| `frontend/src/components/common/CardKit.tsx` | `blue-600` @45,99 | 99 | `slate:49, blue:15, emerald:11, amber:9, rose:9, indigo:6` | `amber, blue, indigo, rose` | 30/10/status (rapikan varian `blue`/`indigo`) |
| `frontend/src/components/BatchLabelPrintModal.tsx` | 6 hex (`#000`/`#fff`/`#111`) | 92 | `slate:68, emerald:24` | `emerald:[950]; slate:[750]` | 60/30/10 + cetak (perbaiki `slate-750`) |
| `frontend/src/components/reports/PrintReportModal.tsx` | — | 84 | `slate:72, emerald:8, amber:2, red:2` | `amber:[800]; emerald:[800]; red:[700,800]` | 60/30/status/cetak (`red` -> `rose`) |
| `frontend/src/components/AppSidebar.tsx` | `blue-600` @238,320 | 82 | `slate:35, emerald:28, amber:7, blue:4, teal:4, indigo:4` | `amber, blue, emerald, indigo, teal` | 30/10 (netralkan warna ikon grup sidebar) |
| `frontend/src/components/SNPatternSettingsModal.tsx` | — | 80 | `slate:56, emerald:17, amber:5, red:2` | `amber:[400,500,600]; red:[500]` | 60/30/10/status (`red` -> `rose`) |
| `frontend/src/components/whatsapp/WaConfigTab.tsx` | — | 79 | `slate:67, emerald:6, indigo:4, red:1, rose:1` | `emerald:[200]; indigo:[50..950]; red:[500]; rose:[500]` | 60/30/10/status (`red` -> `rose`, `indigo` -> `slate`) |
| `frontend/src/components/StockInOutModal.tsx` | — | 74 | `slate:49, emerald:15, rose:8, sky:2` | `emerald:[800]; rose:[400,600]; sky:[400,600]` | 60/30/10/status |
| `frontend/src/components/stock/StockInputModal.tsx` | — | 70 | `slate:45, emerald:20, rose:5` | `emerald:[200,800,950]; rose:[200,500,950]` | 60/30/10/status |
| `frontend/src/components/catalog/CatalogBrowseCategoriesTab.tsx` | — | 69 | `slate:44, emerald:13, rose:8, amber:4` | `amber:[400,600]; rose:[400,600,950]` | 60/30/10/status |
| `frontend/src/components/users/UserActivityLogsTab.tsx` | — | 65 | `slate:37, amber:10, emerald:8, rose:6, blue:4` | `amber:[400]; blue:[400,700]; rose:[400]` | 60/30/10/status |
| `frontend/src/components/DownloadModal.tsx` | `blue-600` @177 | 63 | `slate:41, blue:16, emerald:6` | `blue:[50..950]; emerald:[950]` | 60/30/10 (`blue` -> `emerald` / `slate`) |
| `frontend/src/components/catalog/ProductSummaryTable.tsx` | — | 49 | `slate:28, emerald:14, rose:7` | `rose:[400,500]` | 60/30/10/status |
| `frontend/src/components/MobileInputScanSheet.tsx` | — | 45 | `slate:33, emerald:12` | `emerald:[100,200,800,950]` | 60/30/10 |
| `frontend/src/components/PrintDocumentModal.tsx` | — | 43 | `slate:42, emerald:1` | — | 60/30/cetak (sudah bersih) |
| `frontend/src/components/Dashboard.tsx` | `var(--chart-slot-*)` @241–282 | 42 | `slate:34, amber:6, rose:2` | `amber:[100,400,950]; rose:[400]` | 60/30/status |
| `frontend/src/components/whatsapp/WaThresholdsTab.tsx` | — | 40 | `slate:30, emerald:4, red:2, amber:2, blue:2` | `amber:[400]; blue:[400,700]; red:[400,700]` | 60/30/status (`red` -> `rose`) |
| `frontend/src/components/common/DataSyncStatus.tsx` | — | 37 | `slate:19, rose:8, amber:5, emerald:5` | `amber:[400,500,600]; rose:[400,500,600]` | 30/status |
| `frontend/src/components/SettingsHub.tsx` | — | 35 | `slate:28, amber:6, emerald:1` | `amber:[400,600,950]` | 60/30/status |
| `frontend/src/components/common/ConfirmDeleteModal.tsx` | — | 34 | `slate:16, amber:9, rose:9` | `amber:[400,600,950]; rose:[400,600,950]` | 30/status |
| `frontend/src/components/settings/DatabaseSetupPanel.tsx` | — | 32 | `slate:28, emerald:2, amber:2` | `amber:[400,600]` | 60/30/10/status |
| `frontend/src/components/common/Tabs.tsx` | `blue-600` @46 | 31 | `slate:18, emerald:5, blue:4, cyan:4` | `blue:[400,600,700]; cyan:[400,600,700]` | 30/10 (satu warna aksen saja) |
| `frontend/src/components/users/UserManagementTab.tsx` | — | 30 | `slate:24, indigo:4, emerald:2` | `indigo:[50,400,600,950]` | 60/30/10 (`indigo` -> `slate`) |
| `frontend/src/components/TrashModal.tsx` | — | 29 | `slate:23, amber:6` | `amber:[400,500,600]` | 60/30/status |
| `frontend/src/components/users/RoleMatrixTab.tsx` | — | 28 | `slate:20, emerald:6, cyan:2` | `cyan:[300,400]; emerald:[950]` | 60/30/10 |
| `frontend/src/components/UserRoleSwitcher.tsx` | `blue-600` @293 | 27 | `slate:11, amber:10, emerald:4, cyan:1, blue:1` | `amber:[200,500,600,900,950]; blue:[600]; cyan:[700]` | 30/10/status |
| `frontend/src/components/settings/TunnelSetupPanel.tsx` | — | 26 | `slate:20, emerald:2, amber:2, rose:2` | `amber:[400,600]; rose:[400,600]` | 60/30/status |
| `frontend/src/components/catalog/CatalogBoxesTab.tsx` | — | 25 | `slate:18, rose:4, emerald:3` | `rose:[400,600,950]` | 60/30/10/status |
| `frontend/src/components/stock/BoxManagerModal.tsx` | — | 25 | `slate:19, emerald:6` | `emerald:[950]` | 60/30/10 |
| `frontend/src/App.tsx` | — | 23 | `slate:20, emerald:3` | — | 60/30/10 (sudah bersih) |
| `frontend/src/components/dashboard/TrendAreaChart.tsx` | `var(--chart-*)` | 23 | `slate:16, emerald:4, blue:2, amber:1` | `amber:[400]; blue:[400]` | 30/10/grafik |
| `frontend/src/components/ThemeSelector.tsx` | — | 22 | `slate:18, amber:1, emerald:1, indigo:1, blue:1` | `amber:[500]; blue:[500]; indigo:[400]` | 30 (ikon tema) |
| `frontend/src/components/common/Button.tsx` | — | 21 | `emerald:8, slate:5, amber:4, rose:2, cyan:2` | `amber:[800]; cyan:[700,800]; emerald:[800]; rose:[600]` | 30/10/status |
| `frontend/src/components/common/Checkbox.tsx` | `blue-600` @38,73 | 21 | `emerald:10, blue:9, slate:2` | `blue:[400,500,600]` | 10 (pilih satu: `emerald` atau `ink`) |
| `frontend/src/components/whatsapp/WaLogsTab.tsx` | — | 20 | `slate:12, emerald:2, blue:2, amber:2, red:2` | `amber:[400]; blue:[400,700]; red:[400,700]` | 60/30/status (`red` -> `rose`) |
| `frontend/src/components/LoginScreen.tsx` | — | 19 | `slate:19` | — | 60/30 (sudah bersih) |
| `frontend/src/components/common/EmptyState.tsx` | — | 18 | `slate:18` | — | 60/30 (sudah bersih) |
| `frontend/src/components/stock/TransactionAttributionFields.tsx` | — | 18 | `slate:10, emerald:4, rose:2, amber:2` | `amber:[800]; rose:[400,600]` | 30/10/status |
| `frontend/src/components/MobileBottomNav.tsx` | — | 15 | `slate:11, emerald:2, amber:2` | `amber:[500]` | 30/10/status |
| `frontend/src/components/DataRestoreModal.tsx` | — | 14 | `slate:9, emerald:5` | `emerald:[100,950]` | 60/30/10 |
| `frontend/src/components/ToastContainer.tsx` | — | 14 | `slate:6, rose:5, blue:2, emerald:1` | `blue:[400,500]; rose:[100,800,900,950]` | 30/status |
| `frontend/src/components/dashboard/CategoryDonutChart.tsx` | `entry.color` | 14 | `slate:13, emerald:1` | — | 30/grafik |
| `frontend/src/components/common/Radio.tsx` | — | 13 | `emerald:6, rose:5, slate:2` | `rose:[400,500,600]` | 10/status |
| `frontend/src/components/users/CreateUserTab.tsx` | — | 13 | `slate:13` | — | 60/30 (sudah bersih) |
| `frontend/src/components/dashboard/TopMovingBarChart.tsx` | — | 13 | `slate:11, amber:2` | `amber:[400]` | 30/status |
| `frontend/src/components/common/Switch.tsx` | — | 12 | `slate:7, emerald:5` | — | 30/10 (sudah bersih) |
| `frontend/src/components/users/UserApprovalsTab.tsx` | — | 12 | `slate:12` | — | 60/30 (sudah bersih) |
| `frontend/src/components/catalog/CatalogDisplayControls.tsx` | — | 10 | `slate:10` | — | 60/30 (sudah bersih) |
| `frontend/src/components/WhatsAppConfigModal.tsx` | — | 9 | `slate:5, emerald:4` | `emerald:[950]` | 60/30/10 |
| `frontend/src/components/catalog/CatalogSummaryCards.tsx` | — | 7 | `emerald:2, amber:2, rose:2, slate:1` | `amber:[400,600]; rose:[400,600]` | 10/status |
| `frontend/src/components/PWAInstallButton.tsx` | — | 6 | `blue:3, slate:3` | `blue:[500]` | 30/10 (`blue` -> `emerald` / `slate`) |
| `frontend/src/components/common/FormField.tsx` | — | 6 | `slate:4, rose:2` | `rose:[600]` | 30/status |
| `frontend/src/components/ReportsAndActivityView.tsx` | — | 5 | `slate:5` | — | 60/30 (sudah bersih) |
| `frontend/src/components/common/FormControls.tsx` | — | 5 | `rose:3, emerald:2` | `rose:[600]` | 30/10/status |
| `frontend/src/components/common/SlidingTabs.tsx` | — | 4 | `emerald:3, slate:1` | — | 30/10 (sudah bersih) |
| `frontend/src/components/common/Table.tsx` | — | 4 | `emerald:4` | — | 10 (state selected) |
| `frontend/src/index.css` | 224 literalis | 2 | `slate:2` | — | Lihat Bagian 1 & 5 |
| `frontend/src/utils/projectDownloader.ts` | — | 2 | `slate:2` | — | 30 |

---

## Status Selanjutnya

Audit selesai dan disimpan di `audit_warna.md`. Tidak ada file kode yang diubah. **Menunggu persetujuan dan arahan Anda** sebelum memulai tahap migrasi apa pun.
