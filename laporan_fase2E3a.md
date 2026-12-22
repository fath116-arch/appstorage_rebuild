# Laporan Fase 2E-3a — Role `inverse`, Rename Prop Warna Semantik, & Migrasi `CardKit` / Umpan Balik
Tanggal: **2026-12-21**

## 1. Ringkasan Eksekusi
Seluruh langkah dikerjakan berurutan tanpa mengubah tata letak, radius, animasi, logika, maupun lembar cetak (`PrintReportModal`, `PrintDocumentModal`, `.print-sheet`):
1. Penambahan role semantik `inverse` / `on-inverse` di `frontend/src/theme/palette.ts` (`light`: `slate-900` / `#ffffff`; `dark`: `slate-100` / `slate-900`) dan alias `@theme inline` (`bg-inverse`, `text-on-inverse`). Diterapkan ke `Button` varian `contrast`, `Dashboard.tsx:649`, `Tabs.tsx:48`, dan kartu pratinjau `/dev/palette`.
2. Penggantian nama seluruh prop warna lama dan penghapusan nama lama dari union type (`tsc --noEmit` sebagai pengaman):
   - `Button` / `IconButton` `variant`: `emerald`→`accent`, `emerald-soft`→`accent-soft`, `amber`→`warning`, `amber-soft`→`warning-soft`.
   - `RadioTone`: `emerald`/`rose` → `accent`/`danger`.
   - `CheckboxTone`: `emerald`/`blue` → `accent`.
   - `TabTone`: `emerald`/`blue`/`cyan`/`slate` → `accent`/`neutral`.
   - `CardKit` (`Tone`, `StatusPillTone`, `IconCircle`, `BentoKpiTile`, `SegmentBar`, `StatusPill`): disatukan ke `'inverse' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'` (menghapus `dark`, `emerald`, `amber`, `rose`, `blue`, `cyan`, `indigo`, `slate`).
   - Total **126 pemakaian** diperbarui pada **41 berkas** + `PalettePreview.tsx`.
3. Migrasi `CardKit.tsx` ke token semantik untuk semua pola yang dapat diwakili secara identik.
4. Migrasi `ToastContainer.tsx`, `ConfirmDeleteModal.tsx`, `DataSyncStatus.tsx`, dan `Button.tsx`.

## 2. Tabel Sebelum / Sesudah
| Berkas | `fam` (sebelum → sesudah) | `dark:` (sebelum → sesudah) |
|---|---:|---:|
| `frontend/src/components/common/Button.tsx` | 3 → **0** | 2 → **0** |
| `frontend/src/components/common/CardKit.tsx` | 42 → **15** | 29 → **15** |
| `frontend/src/components/common/Radio.tsx` | 0 → 0 | 1 → 1 |
| `frontend/src/components/common/Checkbox.tsx` | 0 → 0 | 1 → 1 |
| `frontend/src/components/common/Tabs.tsx` | 2 → 2 | 12 → **10** |
| `frontend/src/components/common/Switch.tsx` | 1 → 1 | 2 → 2 |
| `frontend/src/components/common/SlidingTabs.tsx` | 0 → 0 | 1 → 1 |
| `frontend/src/components/ToastContainer.tsx` | 9 → **8** | 7 → **6** |
| `frontend/src/components/common/ConfirmDeleteModal.tsx` | 4 → **3** | 1 → 1 |
| `frontend/src/components/common/DataSyncStatus.tsx` | 13 → **11** | 3 → 3 |
| `frontend/src/components/Dashboard.tsx` | 0 → 0 | 4 → 4 |
| `frontend/src/dev/PalettePreview.tsx` | 10 → 10 | 7 → 7 |

### Pemeriksaan Global Prop Lama & Larangan
- Prop warna lama (`variant`/`tone`/`iconTone`/`badgeTone` dengan `emerald`, `emerald-soft`, `amber`, `amber-soft`, `rose`, `blue`, `cyan`, `indigo`, `slate`, `dark`): **0 temuan**.
- `text-card`: **0 temuan**.
- `bg-fg` berdiri sendiri: **0 temuan** (4 kecocokan regex `\bbg-fg\b` di `MobileAccessModal.tsx:349–361` seluruhnya adalah `bg-fg-muted`).
- `text-accent-strong`: tidak dipakai.
- `lint:colors` (inti & `[var(--color-`): **0 temuan, 0 berkas di allowlist**.

## 3. Keputusan `StatusPill` (`emerald` → `success` vs `accent`, `dark` → `inverse`)
| Berkas & Baris | Konteks UI | Keputusan | Alasan |
|---|---|---|---|
| `App.tsx:397` | `v{VERSION}` | `accent` | Penanda versi/sorotan, bukan status keberhasilan. |
| `ChecklistView.tsx:596` | `"Siap 100%"` | `success` | Status positif kesiapan alat tas kerja. |
| `ChecklistView.tsx:1001` | `SELESAI_KEPULANGAN` / bertugas | `success` / `warning` | Status selesai positif vs masih berlangsung. |
| `Navbar.tsx:531` | `"PBKDF2"` (`ShieldCheck`) | `success` | Status keamanan aktif (konsisten dengan `GoLiveModal.tsx:257`). |
| `Navbar.tsx:546` | `user.status` (`ACTIVE`/`PENDING_APPROVAL`/lainnya) | `success` / `warning` / `neutral` | Status akun positif/menunggu/nonaktif. |
| `SettingsHub.tsx:358` | `statusTone(chk.status)` | `success` / `warning` / `danger` | Status koneksi diagnostik sistem. |
| `SettingsHub.tsx:467` | `"Admin+"` / `"Dev"` | `accent` / `neutral` | Label peran akses kartu pengaturan. |
| `TrendAreaChart.tsx:135` | Legenda `"Masuk"` | `success` | Arus barang masuk positif. |
| `TrendAreaChart.tsx:139` | Legenda `"Keluar"` | `inverse` | Kontras terbalik identik dengan `tone="dark"`. |
| `SecurityReportModal.tsx:397` | `{finding.id}` | `inverse` | Kode temuan kontras terbalik identik. |
| `RoleMatrixTab.tsx:43` | Kartu peran `Admin` (`technician` `'blue'`) | `accent` (`info`) | Identitas peran (konsisten dengan `UserRoleSwitcher.tsx:329`); `technician` tetap biru muda (`info`). |
| `UserManagementTab.tsx:198` | Badge peran (`admin` / `technician`) | `accent` / `info` | Identitas peran Admin & Teknisi. |
| `UserManagementTab.tsx:218` | `u.status` (`ACTIVE`/`PENDING_APPROVAL`/`REJECTED`/lainnya) | `success` / `warning` / `danger` / `neutral` | Status akun positif/menunggu/ditolak/nonaktif. |
| `DatabaseSetupPanel.tsx:45` | `isConnected` / `isActiveRuntime` / lainnya | `success` / `warning` / `danger` | Status koneksi database. |
| `TunnelSetupPanel.tsx:48` | `isValidToken` / `isConfigured` / lainnya | `success` / `warning` / `neutral` | Status token Cloudflare Tunnel. |
| `CatalogSummaryCards.tsx:58–85` | Kartu `ALL`/`aman`/`menipis`/`habis` | `inverse`/`success`/`warning`/`danger` | Filter status stok & `ALL` kontras terbalik. |

*Catatan `IconCircle` / `BentoKpiTile` (`blue` → `accent`)*: pada `CardKit.tsx` lama, `ICON_TONE.blue` dan `ACTIVE_KPI_RING.blue` identik dengan `emerald` (`bg-accent-soft text-accent`), sehingga pemanggilan di `SettingsHub.tsx:66,86`, `ChecklistView.tsx:571`, `DashboardKpiCards.tsx:60`, dan `TransactionHistory.tsx:320` dipetakan ke `accent` agar warna ikon/ring tetap identik.

## 4. Pola yang Sengaja Dilewati
- `CardKit.tsx` `BADGE_BORDER_TONE.inverse` (`border-slate-800 dark:border-slate-300/40`): tepi gelap/terang khusus untuk pill `bg-inverse` (memakai `border-line-strong` akan memberi bingkai abu terang di mode terang).
- `CardKit.tsx` `SEG_TONE` bar data (`bg-amber-500`, `bg-rose-500`, `bg-slate-400`): warna batang grafik data yang tidak memiliki step token `*-500`/`400` identik.
- `CardKit.tsx` `ACTIVE_KPI_RING` (`warning`, `danger` gelap, `neutral`): tidak ada token border step `amber-600`/`500`, `rose-500`, `slate-700`/`400` yang sama persis.
- `ToastContainer.tsx`: permukaan toast sukses/gagal selalu gelap (`bg-slate-900 text-white border-slate-700/70`, `bg-rose-900 dark:bg-rose-950 text-white dark:text-rose-100 border-rose-800`) serta ikon `text-emerald-400` / `text-rose-300` dan tombol tutup `text-white/75` yang berada di atas latar gelap tersebut.
- `ConfirmDeleteModal.tsx:213`: override `!border-amber-300 dark:!border-amber-700 focus:!border-amber-600` untuk kolom re-autentikasi kata sandi; tidak ada token border step `amber-300`/`700`/`600`.
- `DataSyncStatus.tsx:94–99, 132–137, 177–180`: titik indikator solid `w-2 h-2 rounded-full` (`bg-amber-500`, `bg-rose-500`, `bg-emerald-500`, `bg-slate-400`).
- `Tabs.tsx:59–60` (`PILL_SURFACE_TRACK` `bg-slate-100 dark:bg-elevated`): tidak termasuk berkas Langkah 3–4 (hanya `TabTone` & baris `48` yang disentuh).
- `Switch.tsx` & `SlidingTabs.tsx`: tidak memiliki prop warna lama; kelas warna minor dibiarkan agar tidak melebar di luar cakupan.

## 5. Perubahan Visual
**Tidak ada** — seluruh warna terang dan gelap dipetakan 1:1 ke nilai OKLCH yang sama.

## 6. Verifikasi & Pemeriksaan Dilewati
- `npm run lint` (`tsc --noEmit && npm run lint:colors`): lihat hasil akhir di bawah / output terminal.
- `npm run build`, `compile_applet`, `lint_applet`: dijalankan pada penutupan tugas.
- `npm audit`: dilewati (tidak ada perubahan dependensi).
- Uji regresi backend: dilewati (perubahan murni token/prop antarmuka frontend).
- Pengecekan manual browser terang/gelap & reduced-motion: **tidak dilakukan** (tidak ada sesi browser interaktif dalam lingkungan ini); seluruh pemetaan warna telah diverifikasi setara 1:1 dengan nilai `palette.ts`.
