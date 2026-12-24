# Laporan Fase 2D — Batch 1 (`go-live-modals`)

## 1. Ringkasan
Keempat modal info dan sistem pada batch 1 (`GoLiveModal.tsx`, `MobileAccessModal.tsx`, `SecurityReportModal.tsx`, `DownloadModal.tsx`) telah dimigrasikan ke token semantik (`docs/TEMA_DAN_DESAIN.md` bagian 1.C) tanpa mengubah tata letak, radius, animasi, maupun logika. Seluruh pelanggaran `lint:colors` (84 temuan) bersih menjadi `0`, dan keempat berkas telah dihapus dari `scripts/lint-colors.allowlist.json` serta dikunci di `MIGRATED_FILES` pada `scripts/lint-colors.mjs`.

**Berkas yang diubah:**
- `frontend/src/components/GoLiveModal.tsx`
- `frontend/src/components/MobileAccessModal.tsx`
- `frontend/src/components/SecurityReportModal.tsx`
- `frontend/src/components/DownloadModal.tsx`
- `scripts/lint-colors.mjs`: penambahan 4 berkas batch 1 ke `MIGRATED_FILES` dan pengecualian terarah `FILE_HEX_EXCEPTIONS` untuk QR `#0f172a` / `#ffffff` di `MobileAccessModal.tsx` (keterbacaan scanner kamera).
- `scripts/lint-colors.allowlist.json`: penghapusan 4 berkas batch 1 (`21 → 17` berkas tersisa).

> Catatan `/dev/palette`: tidak diperbarui karena tidak ada token baru maupun pola baru di luar `docs/TEMA_DAN_DESAIN.md` bagian 1.C.

## 2. Tabel Sebelum vs Sesudah per Berkas

| Berkas | `fam` (sebelum → sesudah) | `fam+wb` (sebelum → sesudah) | `ban` (sebelum → sesudah) | `lit` (sebelum → sesudah) | Temuan `lint:colors` (sebelum → sesudah) | `text-accent-strong` | `tone` terlarang |
|---|---:|---:|---:|---:|---:|---:|---:|
| `GoLiveModal.tsx` | 188 → 26 | 211 → 35 | 29 → 0 | 0 → 0 | 29 → 0 | 0 | 0 |
| `MobileAccessModal.tsx` | 134 → 7 | 146 → 17 | 18 → 0 | 2 → 2* | 20 → 0 | 0 | 0 |
| `SecurityReportModal.tsx` | 159 → 21 | 178 → 30 | 19 → 0 | 0 → 0 | 19 → 0 | 0 | 0 |
| `DownloadModal.tsx` | 63 → 5 | 72 → 6 | 16 → 0 | 0 → 0 | 16 → 0 | 0 | 0 |
| **Total** | **544 → 59 (-89,2%)** | **607 → 88 (-85,5%)** | **82 → 0 (-100%)** | **2 → 2** | **84 → 0 (-100%)** | **0** | **0** |

> *Dua warna literal pada `MobileAccessModal.tsx` (`#0f172a` & `#ffffff`, baris 73–74) dipertahankan untuk kontras tinggi QR Code dan dikecualikan di `scripts/lint-colors.mjs` beserta komentar alasan.

## 3. Daftar Penurunan Emerald / Aksen Dekoratif (Batas 60-30-10)

### `GoLiveModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 97 | Ikon header `Rocket` | `bg-emerald-500/20 text-emerald-400 border-emerald-500/40` | `bg-white/10 text-slate-200 border-white/15 dark:bg-elevated dark:text-fg-muted dark:border-line` |
| 105 | Badge versi header | `bg-emerald-500/30 text-emerald-300 border-emerald-400/40` | `bg-white/10 text-slate-200 border-white/20 dark:bg-elevated dark:text-fg-sub dark:border-line` |
| 140 | Tab `Cloudflare Tunnel` aktif | `text-teal-800 dark:text-teal-300` | `text-accent-text` (satu aksen dominan) |
| 146 | Tab `Changelog` aktif | `text-emerald-800 dark:text-emerald-300` | `text-accent-text` |
| 389 | Label judul blok terminal Cloudflare | `text-teal-400` | `text-slate-200` |
| 470 | Label judul blok terminal Deploy | `text-emerald-400` | `text-slate-200` |
| 494 | Latar panel changelog `v0.2.9` | `bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-700/50` | `bg-inset border-line` |
| 497 | Pill `v0.2.9` changelog | `tone="emerald" className="!bg-emerald-700 !text-white"` | `tone="slate" bordered` |
| 500 | Judul changelog | `text-emerald-950 dark:text-emerald-200` | `text-fg` |
| 502 | Pill `Rilis v0.2.9` | `tone="emerald"` | `tone="slate" bordered` |
| 504 | Paragraf changelog | `text-emerald-900 dark:text-emerald-200` | `text-fg-sub` |
| 509, 519, 529, 539 | Border sub-kartu changelog | `border-emerald-200/80 dark:border-emerald-700/50` | `border-line` |
| 511, 521, 531, 541 | Ikon fitur changelog (`Sparkles`, `UserCheck`, `Smartphone`, `FileSpreadsheet`) | `emerald-600/400`, `indigo-600/400`, `teal-600/400` | `text-fg-muted` |

*(Catatan: `CheckCircle2`, status `SHA-256 Active`, `READY (PASS)`, dan kesiapan `100%` tetap memakai `success` karena bermakna status selesai/aman; link aksi menggunakan `text-accent-text`.)*

### `MobileAccessModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 114 | Header modal | `bg-gradient-to-r from-emerald-700 to-teal-700 dark:from-emerald-800 dark:to-teal-900` | `bg-slate-900 dark:bg-inset border-b border-slate-800 dark:border-line` |
| 116–117 | Ikon header `Smartphone` | `bg-white/15` + `text-emerald-100` | `bg-white/10 border-white/15 dark:bg-elevated dark:border-line text-slate-200 dark:text-fg-muted` |
| 124 | Badge `PWA Ready` header | `bg-emerald-900/40 text-emerald-100 border-emerald-400/30` | `bg-white/10 text-slate-200 border-white/20 dark:bg-elevated dark:text-fg-sub dark:border-line` |
| 128 | Subjudul header | `text-emerald-100/90` | `text-slate-300` |
| 163 | Overlay hover QR | `bg-emerald-600/10` | `bg-slate-950/10` |
| 170 | Ikon `QrCode` di keterangan | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| 191, 207 | Ikon `Globe` & `Laptop` saat tidak dipilih | selalu `text-emerald-600 dark:text-emerald-400` | `isActive ? 'text-accent-text' : 'text-fg-muted'` |
| 267 | Ikon `Sparkles` di judul panduan | `text-amber-500` | `text-fg-muted` |
| 287, 293, 299, 305 | Nomor langkah Android (1–4) | `bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300` | `bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label` |
| 314, 320, 326, 332 | Nomor langkah iOS (1–4) | `bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300` | `bg-card dark:bg-[var(--color-surface-modal-elevated)] border border-line text-fg-label` |
| 342–365 | Panel Rekomendasi Skenario Uji (latar, border, judul, ikon, teks, 4 titik) | `bg-emerald-50/50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/80 text-emerald-950/900/200/300 bg-emerald-600` | `bg-inset border-line text-fg / text-fg-sub / text-fg-muted / bg-fg-muted` |

### `SecurityReportModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 228 | Badge versi header | `bg-emerald-500/20 text-emerald-300 border-emerald-400/30` | `bg-white/10 text-slate-200 border-white/20 dark:bg-elevated dark:text-fg-sub dark:border-line` |
| 235 | Label `Akses Khusus Admin` | `text-emerald-400` | `text-slate-300` |
| 489 | Ikon `Cpu` blok analisis bundle | `text-blue-400` | `text-slate-300` |
| 492 | Badge `Target: < 500 kB` | `bg-blue-500/20 text-blue-300 border-blue-400/30` | `bg-white/10 text-slate-200 border-white/20 dark:bg-elevated dark:text-fg-sub dark:border-line` |
| 518 | Ikon `Layers` | `text-purple-600 dark:text-purple-400` | `text-fg-muted` |
| 543 | Ikon `Zap` | `text-emerald-600 dark:text-emerald-400` | `text-fg-muted` |
| 631 | Ikon `Lock` footer | `text-emerald-500` | `text-fg-muted` |

*(Satu aksen dominan di `SecurityReportModal.tsx`: `Tabs` baris 314 dan `Checkbox` baris 587 dipindahkan dari `tone="blue"` → `tone="emerald"`; hover card baris 594 `hover:border-blue-500` → `hover:border-accent`; KPI/temuan `MEDIUM` dan `~210 kB` memakai token `info`.)*

### `DownloadModal.tsx`
| Baris | Elemen | Sebelum | Sesudah |
|---:|---|---|---|
| 94 | Ikon kotak opsi ZIP | `bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400` | `bg-inset border border-line text-fg-muted` |
| 128 | Ikon kotak opsi Cadangan JSON | `bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400` | `bg-inset border border-line text-fg-muted` |

## 4. Pola yang Dilewati (Tidak Dipaksa)

| Berkas | Baris | Kelas / Nilai | Alasan |
|---|---:|---|---|
| `GoLiveModal.tsx` | 95, 109, 118 | `bg-slate-900`, `border-slate-800`, `text-white`, `text-slate-300`, `bg-white/10` | Header modal gelap khusus mode terang (`dark:` sudah memakai token) |
| `GoLiveModal.tsx` | 387–388, 393, 398–399, 405–406, 469, 474 | `bg-slate-900`, `bg-slate-950`, `border-slate-800`, `text-slate-200/300`, `text-white`, `text-emerald-400` | Blok terminal `<pre>` gelap dengan teks hijau sintaks klasik |
| `GoLiveModal.tsx` | 515 | `dark:divide-slate-700` | Teks contoh kode di dalam elemen `<code>` pada narasi changelog |
| `MobileAccessModal.tsx` | 73–74 | `#0f172a`, `#ffffff` | Warna literal QR Code wajib hitam-putih kontras tinggi (pengecualian scanner di `lint:colors`) |
| `MobileAccessModal.tsx` | 114, 116, 124, 128, 138 | `bg-slate-900`, `border-slate-800`, `text-white`, `text-slate-200/300`, `bg-white/10` | Header modal gelap khusus mode terang (`dark:` sudah memakai token) |
| `MobileAccessModal.tsx` | 151, 163–164 | `bg-white`, `bg-slate-950/10`, `bg-slate-900/80`, `text-white` | Latar putih wajib di balik gambar QR dan pill overlay hover |
| `SecurityReportModal.tsx` | 218, 220, 225, 228, 232, 235, 256 | `bg-slate-900`, `border-slate-800`, `text-white`, `text-slate-200/300`, `bg-white/10`, `bg-amber-500/20 border-amber-500/40 text-amber-400` | Header modal gelap khusus mode terang + ikon peringatan amber |
| `SecurityReportModal.tsx` | 470 | `bg-slate-900`, `text-emerald-400` | Blok potongan kode `<pre>` gelap |
| `SecurityReportModal.tsx` | 486, 489, 492, 497, 504, 506, 508 | `bg-slate-900`, `bg-slate-800`, `border-slate-800`, `text-white`, `text-slate-200/300`, `text-amber-400` | Kartu ringkasan ukuran build gelap di mode terang |
| `SecurityReportModal.tsx` | 509–510 | `bg-emerald-500`, `bg-amber-500` | Segmen bar data visual ukuran bundle (diizinkan aturan) |
| `DownloadModal.tsx` | 75 | `bg-slate-900 text-white` | Wadah ikon header gelap di mode terang (`dark:` memakai `--color-surface-modal-elevated`) |
| `DownloadModal.tsx` | 208, 211 | `bg-slate-900 text-emerald-400` | Blok perintah terminal `<pre>` gelap |

## 5. Perubahan Visual yang Disengaja
- **Header `MobileAccessModal.tsx`** kini senada dengan `GoLiveModal` & `SecurityReportModal` (gelap netral `bg-slate-900` di mode terang, `bg-inset` di mode gelap) alih-alih gradien `emerald-to-teal` yang bersaing.
- **Panel changelog (`GoLiveModal.tsx`)**, **nomor langkah Android/iOS & panel rekomendasi (`MobileAccessModal.tsx`)**, serta **ikon kotak ZIP & JSON (`DownloadModal.tsx`)** diturunkan ke netral sehingga aksen emerald hanya tersisa pada aksi utama, state aktif/terpilih, dan status sukses (`success-*`).
- **Satu aksen dominan per modal**:
  - `GoLiveModal.tsx`: seluruh link aksi (`blue`/`teal`) dan tab aktif (`teal`/`emerald`) disatukan ke `accent-text`.
  - `SecurityReportModal.tsx`: `Tabs` dan `Checkbox` dipindahkan dari `tone="blue"` ke `tone="emerald"`, ikon `Layers` (`purple`) ke `fg-muted`.
  - `MobileAccessModal.tsx`: nomor langkah Android (`emerald`) dan iOS (`blue`) disamakan ke pill netral.

## 6. Sisa Allowlist `scripts/lint-colors.allowlist.json` (17 Berkas, 72 Temuan)
1. `frontend/src/components/BatchLabelPrintModal.tsx` — 6 temuan
2. `frontend/src/components/catalog/CableRollsModal.tsx` — 14 temuan
3. `frontend/src/components/catalog/CatalogImportModal.tsx` — 10 temuan
4. `frontend/src/components/catalog/ProductStockDetailScreen.tsx` — 1 temuan
5. `frontend/src/components/ChecklistView.tsx` — 2 temuan
6. `frontend/src/components/dashboard/TrendAreaChart.tsx` — 2 temuan
7. `frontend/src/components/settings/SystemCheckPanel.tsx` — 2 temuan
8. `frontend/src/components/stock/BoxContentModal.tsx` — 6 temuan
9. `frontend/src/components/StockInOutModal.tsx` — 2 temuan
10. `frontend/src/components/TransactionHistory.tsx` — 7 temuan
11. `frontend/src/components/users/RoleMatrixTab.tsx` — 2 temuan
12. `frontend/src/components/users/UserActivityLogsTab.tsx` — 4 temuan
13. `frontend/src/components/users/UserManagementTab.tsx` — 4 temuan
14. `frontend/src/components/WeeklyReport.tsx` — 2 temuan
15. `frontend/src/components/whatsapp/WaConfigTab.tsx` — 4 temuan
16. `frontend/src/components/whatsapp/WaLogsTab.tsx` — 2 temuan
17. `frontend/src/components/whatsapp/WaThresholdsTab.tsx` — 2 temuan

## 7. Hasil Verifikasi
- **`npm run build` (`compile_applet`)**: **LOLOS**
- **`npm run lint` (`tsc --noEmit && lint:colors`)**: **LOLOS** (`0 berkas gagal (0 temuan), 17 berkas peringatan (72 temuan), 17 berkas di allowlist`)
- **Keempat berkas batch 1 di `lint:colors`**: **0 temuan** dan sudah keluar dari allowlist
- **Pengecekan visual langsung di browser**: tidak dijalankan langsung karena browser headless tidak tersedia di lingkungan ini; mohon cek tampilan keempat modal pada mode terang dan gelap sebelum membuat commit manual.
