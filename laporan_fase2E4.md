# Laporan Fase 2E-4 — Pemeriksa Kontras WCAG Otomatis & Perbaikan Kontras Token Teks

- **Tanggal**: `2026-12-21`
- **Status**: Selesai (seluruh verifikasi lulus exit `0`; tidak ada commit).
- **Perubahan visual**: Hanya angka & teks **Barang Masuk / Keluar** menjadi sedikit lebih pekat di mode terang (dan sedikit lebih terang di atas `modal-elevated`/`toast` pada mode gelap) agar memenuhi **WCAG 2.1 AA ≥ 4,5:1** untuk teks normal. Warna grafik (`chart-inflow`/`chart-outflow`), tata letak, radius, animasi, logika, dan lembar cetak tidak berubah.

---

## 1. Pemeriksa Kontras Otomatis (`scripts/check-contrast.ts`)

- Ditambahkan di `scripts/check-contrast.ts` dan didaftarkan sebagai **`"check:contrast": "tsx scripts/check-contrast.ts"`** di `package.json` (**tidak** dimasukkan ke `npm run lint`).
- Membaca `roles.light` dan `roles.dark` langsung dari `frontend/src/theme/palette.ts` memakai konversi OKLCH → sRGB → luminansi relatif WCAG murni (sama dengan `/dev/palette`, tanpa menambah dependensi eksternal baru).
- Memeriksa **248 pasangan** di kedua mode:
  - Token teks: `fg`, `fg-sub`, `fg-muted`, `fg-label`, `accent-text`, `success`, `warning`, `danger`, `info`, `text-inflow`, `text-outflow`, serta `chart-inflow` & `chart-outflow` (ditandai referensi grafik/teks besar).
  - Latar permukaan: `page`, `card`, `inset`, `elevated`, `track`, `control`, `modal-elevated`, `toast`.
  - Latar lembut & khusus: `accent-soft`, `success-soft`, `warning-soft`, `danger-soft`, `info-soft` (dikompositkan di atas `card`), `cta` / `cta-hover`, `accent-solid` / `accent-solid-hover`, `danger-solid` / `danger-solid-hover`, `warning-solid` / `warning-solid-hover`, `info-solid` / `info-solid-hover`, `inverse`, `modal-header-bg`, `header-chip-bg` (di atas `modal-header-bg`), `code-bg`, dan `btn-secondary-bg`.
- Penandaan status: `LULUS` (`≥ 4,5:1`), `TEKS BESAR (3,0–4,49:1 — ≥ 24 px, atau ≥ 18,66 px tebal)`, dan `GAGAL (< 3,0:1)`.
- Flag opsional: `--all` (tampilkan seluruh baris) dan `--hex` (cetak nilai OKLCH + hex token utama).
- Tabel kontras di **`/dev/palette`** (`frontend/src/dev/PalettePreview.tsx`) diperluas dari 10 menjadi **31 pasangan** dengan status 3 tingkat (`LULUS`, `TEKS BESAR`, `GAGAL < 3,0`) serta swatch `text-inflow` / `text-outflow`.

---

## 2. Token Baru & Nilai (OKLCH + Hex per Mode)

Warna grafik `chart-inflow` dan `chart-outflow` **tidak diubah**. Hanya lightness OKLCH yang disesuaikan seminimum mungkin (**hue & chroma dipertahankan persis**) untuk menghasilkan role teks `text-inflow` dan `text-outflow` (alias `@theme inline`: `--color-inflow` dan `--color-outflow` → kelas `text-inflow` & `text-outflow`):

| Token | Mode | Nilai Asal (`chart-*`) | Nilai Baru (`text-*`) | Selisih `L` | Hex Asal → Baru |
|---|---|---|---|---:|---|
| `text-inflow` | `light` | `oklch(0.562 0.086 163.662)` | `oklch(0.532 0.086 163.662)` | `-0.030` | `#3e8567` → **`#357c5f`** |
| `text-inflow` | `dark` | `oklch(0.713 0.083 163.388)` | `oklch(0.758 0.083 163.388)` | `+0.045` | `#70b394` → **`#7ec1a2`** |
| `text-outflow` | `light` | `oklch(0.623 0.092 237.609)` | `oklch(0.539 0.092 237.609)` | `-0.084` | `#4c8fb8` → **`#32769d`** |
| `text-outflow` | `dark` | `oklch(0.734 0.081 236.941)` | `oklch(0.765 0.081 236.941)` | `+0.031` | `#76b1d6` → **`#80bbe0`** |

Tidak ada token teks lain (`fg`, `fg-sub`, `fg-muted`, `fg-label`, `accent-text`, `success`, `warning`, `danger`, `info`, `on-cta`, `on-solid`, `on-inverse`, `on-modal-header`, `header-chip-fg`, `code-fg`, `btn-secondary-fg`) yang gagal `4,5:1`, sehingga nilai token-token tersebut **tidak diubah**.

---

## 3. Tabel Kontras Sebelum → Sesudah (`inflow` / `outflow`)

| Latar | Mode | `chart-inflow` (Seb.) | `text-inflow` (Ses.) | `chart-outflow` (Seb.) | `text-outflow` (Ses.) |
|---|---|---:|---:|---:|---:|
| `page` | `light` | `4.07:1` *(gagal teks kecil)* | **`4.62:1`** ✅ | `3.27:1` *(gagal teks kecil)* | **`4.61:1`** ✅ |
| `card` | `light` | `4.42:1` *(gagal teks kecil)* | **`5.01:1`** ✅ | `3.54:1` *(gagal teks kecil)* | **`5.00:1`** ✅ |
| `inset` | `light` | `4.15:1` *(gagal teks kecil)* | **`4.70:1`** ✅ | `3.32:1` *(gagal teks kecil)* | **`4.69:1`** ✅ |
| `elevated` | `light` | `4.42:1` *(gagal teks kecil)* | **`5.01:1`** ✅ | `3.54:1` *(gagal teks kecil)* | **`5.00:1`** ✅ |
| `track` | `light` | `4.03:1` *(gagal teks kecil)* | **`4.57:1`** ✅ | `3.23:1` *(gagal teks kecil)* | **`4.56:1`** ✅ |
| `control` | `light` | `4.42:1` *(gagal teks kecil)* | **`5.01:1`** ✅ | `3.54:1` *(gagal teks kecil)* | **`5.00:1`** ✅ |
| `modal-elevated` | `light` | `4.22:1` *(gagal teks kecil)* | **`4.78:1`** ✅ | `3.38:1` *(gagal teks kecil)* | **`4.78:1`** ✅ |
| `toast` | `light` | `4.42:1` *(gagal teks kecil)* | **`5.01:1`** ✅ | `3.54:1` *(gagal teks kecil)* | **`5.00:1`** ✅ |
| `page` | `dark` | `7.17:1` ✅ | **`8.10:1`** ✅ | `7.42:1` ✅ | **`8.12:1`** ✅ |
| `card` | `dark` | `6.29:1` ✅ | **`7.11:1`** ✅ | `6.51:1` ✅ | **`7.13:1`** ✅ |
| `inset` | `dark` | `5.81:1` ✅ | **`6.56:1`** ✅ | `6.01:1` ✅ | **`6.58:1`** ✅ |
| `elevated` | `dark` | `5.63:1` ✅ | **`6.36:1`** ✅ | `5.83:1` ✅ | **`6.38:1`** ✅ |
| `track` | `dark` | `5.63:1` ✅ | **`6.36:1`** ✅ | `5.83:1` ✅ | **`6.38:1`** ✅ |
| `control` | `dark` | `5.63:1` ✅ | **`6.36:1`** ✅ | `5.83:1` ✅ | **`6.38:1`** ✅ |
| `modal-elevated` | `dark` | `3.87:1` *(gagal teks kecil)* | **`4.55:1`** ✅ | `4.09:1` *(gagal teks kecil)* | **`4.57:1`** ✅ |
| `toast` | `dark` | `4.00:1` *(gagal teks kecil)* | **`4.71:1`** ✅ | `4.22:1` *(gagal teks kecil)* | **`4.72:1`** ✅ |

### Baseline → Sesudah (Ringkasan Global)
- **Sebelum (P0)**: `194 pasangan diperiksa — 178 lulus (≥ 4,5:1), 0 gagal teks wajib, 16 chart/referensi (3,0–4,49)` *(sebelum `text-inflow`/`text-outflow` dan `toast` ditambahkan)*.
- **Sesudah (Fase 2E-4)**: `248 pasangan diperiksa — 228 lulus (≥ 4,5:1), 0 gagal teks wajib (3,0–4,49), 0 gagal teks wajib (< 3,0), 20 chart/referensi (3,0–4,49), 0 chart/referensi (< 3,0)`.

### Pasangan yang Sengaja Dibiarkan (`4,50–4,60:1` & Referensi Grafik)
| Pasangan | Mode | Rasio | Alasan |
|---|---|---:|---|
| `on-solid` / `danger-solid` | `light` & `dark` | `4.51:1` | Sudah lulus ≥ 4,5:1; berada pada rentang `4,50–4,60` sehingga sengaja dipertahankan agar warna tombol bahaya tidak bergeser. |
| `fg-muted` / `modal-elevated` | `dark` | `4.52:1` | Sudah lulus ≥ 4,5:1; rentang `4,50–4,60`, dipertahankan agar hierarki teks redup modal tetap halus. |
| `accent-text` / `modal-elevated` | `dark` | `4.58:1` | Sudah lulus ≥ 4,5:1; rentang `4,50–4,60`, dipertahankan agar aksen mode gelap tetap seragam. |
| `chart-inflow` / `chart-outflow` | `light` & `dark` | `3.23–4.42:1` | Khusus elemen non-teks (garis grafik, bidang area, titik legenda; syarat WCAG grafis ≥ 3,0:1 terpenuhi seluruhnya). |

---

## 4. Pemakaian yang Diganti

Seluruh `text-chart-inflow` dan `text-chart-outflow` pada teks telah diganti ke **`text-inflow`** / **`text-outflow`** (**0 tersisa** di `frontend/src/`), dan **`text-accent-strong`** tetap **0 temuan**:

| Berkas & Baris | Perubahan |
|---|---|
| `frontend/src/components/dashboard/DashboardKpiCards.tsx:41, 51` | KPI **Barang Masuk** → `valueClass="text-inflow"`; **Barang Keluar** → `valueClass="text-outflow"` |
| `frontend/src/components/TransactionHistory.tsx:328, 337` | KPI **Barang Keluar** → `valueClass="text-outflow"`; **Barang Masuk** → `valueClass="text-inflow"` |
| `frontend/src/components/WeeklyReport.tsx:444, 453, 549, 656, 659` | KPI Masuk/Keluar, angka top keluar, & kolom tabel Masuk/Keluar → `text-inflow` / `text-outflow` |
| `frontend/src/components/stock/StockInputModal.tsx:813` | Ringkasan `+{cnt} roll` → `text-inflow` |
| `frontend/src/components/dashboard/TrendAreaChart.tsx:75, 83` | Teks *"Masuk:"* / *"Keluar:"* di tooltip → `text-inflow` / `text-outflow` *(titik `bg-chart-inflow` / `bg-chart-outflow` tetap)* |
| `frontend/src/dev/PalettePreview.tsx:474, 478` | Contoh teks swatch memakai `text-inflow` / `text-outflow` *(titik tetap `bg-chart-*`)* |

---

## 5. Hasil Verifikasi

Perintah: `npm run lint`, `npm run build`, `npm run lint:colors`, `npm run check:contrast -- --hex`, dan pemeriksaan grep (`text-chart-inflow|text-chart-outflow|text-accent-strong`). Seluruhnya lulus dengan **exit code `0`**:

```text
> grep -rnE 'text-chart-inflow|text-chart-outflow|text-accent-strong' frontend/src/
CLEAN: 0 matches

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
✓ built in 1.61s
PWA v2.0.0
mode      generateSW
precache  73 entries (3852.04 KiB)
files generated
  dist/sw.js
  dist/workbox-afac4cd2.js

> fieldops-it-inventory@1.4.1 lint:colors
> node scripts/lint-colors.mjs

=== lint:colors ===
Ringkasan: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
Ringkasan [var(--color-: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.

> fieldops-it-inventory@1.4.1 check:contrast
> tsx scripts/check-contrast.ts --hex

=== check:contrast (WCAG 2.1, ambang teks normal 4,5:1) ===
Ringkasan: 248 pasangan diperiksa — 228 lulus (≥ 4,5:1), 0 gagal teks wajib (3,0–4,49), 0 gagal teks wajib (< 3,0), 20 chart/referensi (3,0–4,49), 0 chart/referensi (< 3,0).
```

*(20 baris `chart/referensi` hanya berasal dari `chart-inflow` dan `chart-outflow` yang tidak dipakai lagi untuk teks.)*

### Pemeriksaan yang Dilewati
- **Uji visual manual di browser (Terang/Gelap/Mobile/Desktop/`prefers-reduced-motion`)**: dilewati karena tidak ada sesi browser interaktif otomatis pada putaran ini; disarankan peninjauan singkat angka Barang Masuk/Keluar dan halaman `/dev/palette` di kedua tema.
- **Uji regresi backend (`backend/src/tests/*.test.ts`)**: tidak dijalankan karena tidak ada perubahan pada `backend/`.
- **`npm audit`**: dilewati karena tidak ada perubahan dependensi (tidak menambah `culori` ke `package.json`).

---

## 6. Berkas Diubah / Ditambah
- Baru: `scripts/check-contrast.ts`, `laporan_fase2E4.md`
- Diubah: `package.json` (`check:contrast`), `frontend/src/theme/palette.ts`, `frontend/src/index.css`, `frontend/src/dev/PalettePreview.tsx`, `frontend/src/components/dashboard/DashboardKpiCards.tsx`, `frontend/src/components/TransactionHistory.tsx`, `frontend/src/components/WeeklyReport.tsx`, `frontend/src/components/stock/StockInputModal.tsx`, `frontend/src/components/dashboard/TrendAreaChart.tsx`, `docs/TEMA_DAN_DESAIN.md`, `CHANGELOG.md`, `docs/CHANGELOG.md`
