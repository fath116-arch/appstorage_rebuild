# Laporan Fase 2C — Migrasi Kerangka Aplikasi & Penjaga `lint:colors`

## 1. Ringkasan
Seluruh 9 berkas kerangka aplikasi telah dimigrasikan ke token semantik (`docs/TEMA_DAN_DESAIN.md` bagian 1.C) tanpa mengubah tata letak, radius, maupun animasi (spring notch, lingkaran melebar, push sidebar mobile). Penjaga otomatis `npm run lint:colors` beserta allowlist awal telah dipasang dan diintegrasikan ke script `lint` di `package.json`.

**Berkas yang diubah / ditambahkan:**
- 9 berkas kerangka aplikasi: `Navbar.tsx`, `AppSidebar.tsx`, `MobileBottomNav.tsx`, `MobileInputScanSheet.tsx`, `ThemeSelector.tsx`, `PWAInstallButton.tsx`, `UserRoleSwitcher.tsx`, `App.tsx`, `LoginScreen.tsx`.
- `frontend/src/index.css`: penambahan utilitas `.ui-notch-shadow` menggunakan `color-mix(in oklch, var(--shadow-tone-1/2) ..., transparent)` sebagai pengganti 4 nilai `rgba(...)` arbitrary pada `MobileBottomNav.tsx:86`.
- `scripts/lint-colors.mjs`: skrip penjaga statis warna & kelas terlarang.
- `scripts/lint-colors.allowlist.json`: allowlist awal berisi 21 berkas `.tsx` belum bermigrasi yang masih memiliki temuan (tidak satu pun dari 23 berkas migrasi Fase 2B + 2C masuk allowlist).
- `package.json`: penambahan `"lint:colors": "node scripts/lint-colors.mjs"` dan integrasi ke `"lint": "tsc --noEmit && npm run lint:colors"`.

## 2. Perbandingan Jumlah Kelas Sebelum vs Sesudah

| Berkas | `fam` (sebelum → sesudah) | `fam+wb` (sebelum → sesudah) | `ban` (sebelum → sesudah) | `lit` (sebelum → sesudah) | `text-accent-strong` | `tone` terlarang |
|---|---:|---:|---:|---:|---:|---:|
| `frontend/src/components/Navbar.tsx` | 132 → 6 | 144 → 7 | 10 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/AppSidebar.tsx` | 82 → 12 | 93 → 17 | 12 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/MobileBottomNav.tsx` | 15 → 2 | 20 → 2 | 0 → 0 | 0* → 0 | 0 | 0 |
| `frontend/src/components/MobileInputScanSheet.tsx` | 45 → 7 | 52 → 10 | 0 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/ThemeSelector.tsx` | 22 → 4 | 26 → 6 | 2 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/PWAInstallButton.tsx` | 6 → 0 | 7 → 0 | 3 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/UserRoleSwitcher.tsx` | 27 → 1 | 33 → 2 | 2 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/App.tsx` | 23 → 3 | 25 → 4 | 0 → 0 | 0 → 0 | 0 | 0 |
| `frontend/src/components/LoginScreen.tsx` | 19 → 1 | 20 → 2 | 0 → 0 | 0 → 0 | 0 | 0 |
| **Total** | **371 → 36 (-90,3%)** | **420 → 50 (-88,1%)** | **29 → 0 (-100%)** | **0 → 0** | **0** | **0** |

> *Catatan: Sebelum Fase 2C, `MobileBottomNav.tsx:86` memiliki 4 nilai `rgba(...)` di dalam kelas Tailwind arbitrary `drop-shadow-[...]` yang tidak tertangkap oleh regex baseline sederhana; seluruhnya telah dipindahkan ke `.ui-notch-shadow` di `frontend/src/index.css`.

Keterangan metrik:
- `fam`: kelas Tailwind dari keluarga `slate`, `emerald`, `amber`, `rose`, `blue`, `teal`, `cyan`, `indigo`, `sky`, `purple`, `red` (dengan langkah `50..950`).
- `fam+wb`: `fam` ditambah kelas `white`/`black`.
- `ban`: kelas keluarga terlarang (`blue`, `teal`, `cyan`, `indigo`, `sky`, `purple`, `red`).
- `lit`: warna literal (`#hex`, `rgb()`, `rgba()`, `hsl()`, `oklch()`).

## 3. Penerapan `[KEPUTUSAN]`
1. **Ikon grup menu (`Navbar.tsx` & `AppSidebar.tsx`)**: seluruh ikon menu dan kategori pencarian dibuat netral (`text-fg-muted`). Item menu aktif memakai pill `bg-cta text-on-cta` (ikon ikut `text-on-cta`).
2. **Badge & avatar peran (`UserRoleSwitcher.tsx` & `Navbar.tsx`)**:
   - `developer`: `bg-info-soft text-info` (`StatusPill tone="info"`).
   - `admin`: `bg-accent-soft text-accent-text` (`StatusPill tone="emerald"` dengan override `!bg-accent-soft !text-accent-text`).
   - `technician`: `bg-inset text-fg-muted border border-line` (`StatusPill tone="slate"` dengan override `!bg-inset !text-fg-muted !border-line`).
3. **`ThemeSelector.tsx` & `PWAInstallButton.tsx`**:
   - `ThemeSelector.tsx`: warna ramp ikon (`text-amber-500`, `text-indigo-400`, `text-blue-500`) dihapus; ikon non-aktif memakai `text-fg-muted`. Ikon aktif pada pill putih (`Light` / `System`) memakai `text-accent-text` (kontras WCAG AA tinggi di atas putih), sedangkan ikon aktif pada pill gelap `Dark` (`bg-cta`) memakai `text-on-cta` agar tetap terbaca tajam di kedua tema (menghindari kontras rendah `accent-text` di atas `slate-900`).
   - `PWAInstallButton.tsx`: 3 ikon `text-blue-500` (`Smartphone` di tombol & header modal, `Share` di langkah panduan iOS) diubah ke `text-accent-text`. Pilihan ini menyatu dengan `Button variant="outline"` bergaya sekunder, tanpa menambahkan isian solid mencolok, serta lulus WCAG AA di mode terang dan gelap.
4. **`MobileBottomNav.tsx`**: lingkaran aksi tengah **Input & Scan** memakai `bg-accent-solid text-on-solid`; lingkaran tab aktif memakai `bg-cta text-on-cta`; titik indikator amber stok menipis tetap memakai ramp `bg-amber-500` (dengan `ring-card`).

## 4. Perubahan Visual yang Disengaja
- Ikon grup menu di `Navbar` dan `AppSidebar` kini netral (tidak lagi berwarna-warni per kategori).
- Avatar dan badge peran di `UserRoleSwitcher` dan avatar peran di `Navbar` kini konsisten memakai pasangan lembut `info-soft/info` (`developer`), `accent-soft/accent-text` (`admin`), dan `inset/fg-muted` (`technician`) alih-alih warna solid `cyan-700`/`emerald-700`/`blue-600`.
- Badge jumlah peringatan stok di `AppSidebar` dan pending approvals di `UserRoleSwitcher` memakai `bg-warning-solid text-on-solid`.
- Ikon tema di `ThemeSelector` kini netral saat tidak aktif; `Light`/`System` aktif memakai ikon `accent-text` dan `Dark` aktif memakai `on-cta`.
- Ikon panduan iOS di `PWAInstallButton` berubah dari biru menjadi `accent-text`.

## 5. Daftar Pola yang Dilewati (Tidak Dipaksa)

| Berkas | Baris | Kelas Tersisa | Alasan |
|---|---:|---|---|
| `Navbar.tsx` | 400 | `hover:bg-slate-900/5` | Hover tipis transparan khusus tombol logo mobile mode terang |
| `Navbar.tsx` | 402 | `bg-white dark:bg-slate-100`, `dark:border-slate-300/50` | Wadah logo selalu putih agar logo kontras di kedua tema |
| `Navbar.tsx` | 441 | `bg-slate-100/90` | Input pencarian header transparan tipis pada mode terang |
| `Navbar.tsx` | 495 | `bg-slate-900/5`, `hover:bg-slate-900/10` | Tombol profil pill transparan tipis pada mode terang |
| `AppSidebar.tsx` | 459 | `bg-amber-600` | Titik indikator solid stok menipis (diizinkan aturan) |
| `AppSidebar.tsx` | 535, 590 | `bg-white dark:bg-slate-100`, `dark:border-slate-300/50` | Wadah logo selalu putih agar logo kontras di kedua tema |
| `AppSidebar.tsx` | 779, 791 | `bg-slate-900`, `border-slate-700/60`, `text-white`, `text-slate-300` | Tooltip gelap khusus mode terang (`dark:` sudah memakai token) |
| `AppSidebar.tsx` | 825, 828, 839, 847 | `bg-slate-900`, `active:bg-slate-800`, `text-white`, `bg-white`, `text-slate-300`, `text-slate-200` | Header panel sidebar mobile gelap di mode terang |
| `MobileBottomNav.tsx` | 115, 164 | `bg-amber-500` | Titik indikator solid stok menipis (diizinkan aturan) |
| `MobileInputScanSheet.tsx` | 216, 218, 222, 225 | `bg-slate-900`, `hover:bg-slate-800`, `border-slate-800`, `text-emerald-400`, `bg-white/10`, `text-white`, `text-slate-300` | Kartu aksi **Barang Keluar** memang sengaja gelap permanen di mode terang untuk kontras dengan kartu hijau **Barang Masuk** |
| `MobileInputScanSheet.tsx` | 244, 246 | `bg-slate-100/80`, `bg-slate-200` | Nuansa transparan/bertumpuk khusus kartu Scan QR |
| `MobileInputScanSheet.tsx` | 296 | `bg-black` | Latar kanvas feed kamera `<video>` |
| `ThemeSelector.tsx` | 18–19, 34–35 | `bg-white`, `text-slate-900` | Pill aktif `Light` dan `System` sengaja tetap putih agar kontras tinggi saat tema gelap aktif |
| `ThemeSelector.tsx` | 61, 72 | `bg-slate-200`, `bg-slate-200/80` | Trek pill abu-abu sedang pada mode terang |
| `UserRoleSwitcher.tsx` | 220 | `bg-white dark:bg-slate-100` | Wadah logo selalu putih agar logo kontras di kedua tema |
| `App.tsx` | 322 | `bg-slate-950/35 dark:bg-slate-950/55` | Scrim backdrop push sidebar mobile berbasis opasitas |
| `App.tsx` | 390 | `bg-white dark:bg-slate-100` | Wadah logo footer selalu putih agar logo kontras di kedua tema |
| `LoginScreen.tsx` | 141 | `bg-white dark:bg-slate-100` | Wadah logo login selalu putih agar logo kontras di kedua tema |

## 6. Penjaga `lint:colors` & Allowlist Awal

Skrip `scripts/lint-colors.mjs` memindai seluruh berkas `.ts`, `.tsx`, `.js`, `.jsx`, `.css` di `frontend/src`, mengecualikan:
- `frontend/src/theme/palette.ts`
- `frontend/src/dev/`
- Blok `@media print` serta properti `mask-image` / `-webkit-mask-image` pada `frontend/src/index.css`

Skrip gagal (`exit code 1`) bila menemukan:
1. Berkas di luar allowlist yang mengandung warna literal (`#hex`, `rgb()`, `rgba()`, `hsl()`, `hsla()`, `oklch()`), kelas keluarga terlarang (`blue|teal|cyan|indigo|sky|purple|red-<step>`), atau `text-accent-strong`.
2. Salah satu dari 23 berkas yang sudah dimigrasi (14 Fase 2B + 9 Fase 2C) masuk ke `scripts/lint-colors.allowlist.json`.

> Catatan cakupan allowlist: dari 64 berkas `.tsx` di luar 23 berkas migrasi dan `src/dev/`, hanya **21 berkas** yang saat ini memiliki pelanggaran. Hanya 21 berkas tersebut yang dimasukkan ke allowlist agar 43 berkas lainnya yang sudah bersih langsung terjaga sebagai *hard failure* terhadap regresi baru.

### Output `lint:colors` (21 berkas peringatan, 156 temuan, 0 gagal)
1. `frontend/src/components/BatchLabelPrintModal.tsx` — 6 temuan
2. `frontend/src/components/catalog/CableRollsModal.tsx` — 14 temuan
3. `frontend/src/components/catalog/CatalogImportModal.tsx` — 10 temuan
4. `frontend/src/components/catalog/ProductStockDetailScreen.tsx` — 1 temuan
5. `frontend/src/components/ChecklistView.tsx` — 2 temuan
6. `frontend/src/components/dashboard/TrendAreaChart.tsx` — 2 temuan
7. `frontend/src/components/DownloadModal.tsx` — 16 temuan
8. `frontend/src/components/GoLiveModal.tsx` — 29 temuan
9. `frontend/src/components/MobileAccessModal.tsx` — 20 temuan
10. `frontend/src/components/SecurityReportModal.tsx` — 19 temuan
11. `frontend/src/components/settings/SystemCheckPanel.tsx` — 2 temuan
12. `frontend/src/components/stock/BoxContentModal.tsx` — 6 temuan
13. `frontend/src/components/StockInOutModal.tsx` — 2 temuan
14. `frontend/src/components/TransactionHistory.tsx` — 7 temuan
15. `frontend/src/components/users/RoleMatrixTab.tsx` — 2 temuan
16. `frontend/src/components/users/UserActivityLogsTab.tsx` — 4 temuan
17. `frontend/src/components/users/UserManagementTab.tsx` — 4 temuan
18. `frontend/src/components/WeeklyReport.tsx` — 2 temuan
19. `frontend/src/components/whatsapp/WaConfigTab.tsx` — 4 temuan
20. `frontend/src/components/whatsapp/WaLogsTab.tsx` — 2 temuan
21. `frontend/src/components/whatsapp/WaThresholdsTab.tsx` — 2 temuan

Ringkasan eksekusi:
`0 berkas gagal (0 temuan), 21 berkas peringatan (156 temuan), 21 berkas di allowlist.`

## 7. Hasil Verifikasi
- **Build produksi (`npm run build` / `compile_applet`)**: **LOLOS**.
- **Typecheck & penjaga warna (`npm run lint` = `tsc --noEmit && lint:colors`)**: **LOLOS** (0 error TypeScript, 0 gagal `lint:colors`, 21 berkas peringatan / 156 temuan di allowlist).
- **Cek isolasi `/dev/palette` pada bundle produksi (`frontend/dist/assets`)**: **LOLOS** (`DIST_CLEAN`).
- **Pemeriksaan visual per viewport (`<768`, `768–1279`, `>=1280`, dropdown, bottom nav, sheet, login screen di mode terang & gelap)**: **Tidak dijalankan langsung di browser** karena browser headless tidak tersedia di lingkungan ini; seluruh pasangan warna, kelas token, dan kontras ikon aktif (`ThemeSelector`, `UserRoleSwitcher`, `PWAInstallButton`) diverifikasi secara statis melalui kode sumber. Mohon lakukan pengecekan visual singkat di browser sebelum membuat commit manual.
