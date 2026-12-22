# Laporan Rilis `v1.5.0` — FieldOps IT

- **Nomor Versi Rilis**: **`1.5.0`** (`v1.5.0`)
- **Tanggal Rilis**: **`2026-12-21`**
- **Nama Rilis**: *Penyegaran Sistem Desain & Warna OKLCH 60-30-10*
- **Status Commit**: **Tidak dibuat** (sesuai instruksi; perubahan siap ditinjau dan di-commit manual).
- **Perubahan Tampilan / Tata Letak / Logika / Backend Logic**: **Tidak ada**. Perubahan pada `backend/` terbatas hanya pada string versi di `backend/package.json`, `backend/src/server.ts` (`/api/health`), dan `backend/src/services/backupService.ts`.

---

## 1. Ringkasan Nomor Versi yang Diperbarui (`1.4.1` → `1.5.0`)

| Berkas | Lokasi / Kunci | Sebelum | Sesudah |
| :--- | :--- | :--- | :--- |
| `package.json` | `"version"` | `1.4.1` | `1.5.0` |
| `frontend/package.json` | `"version"` | `1.4.1` | `1.5.0` |
| `backend/package.json` | `"version"` | `1.4.1` | `1.5.0` |
| `frontend/src/constants/version.ts` | `APP_VERSION`, `APP_VERSION_TAG`, `APP_RELEASE_NAME`, `APP_BUILD_DATE` | `1.4.1` / `v1.4.1` / `2026-12-05` | `1.5.0` / `v1.5.0` / `2026-12-21` |
| `backend/src/server.ts` | `/api/health` (`version`) | `'1.4.1'` | `'1.5.0'` |
| `backend/src/services/backupService.ts` | payload backup (`version`) | `'1.4.1'` | `'1.5.0'` |
| `README.md` | Badge, judul fitur utama, tautan dokumentasi aktif | `v1.4.1` | `v1.5.0` |
| `AGENTS.md` | Baris 3, 5, dan judul Bagian 4 | `v1.4.1` / `v1.4.1+` | `v1.5.0` / `v1.5.0+` |
| `CHANGELOG.md` & `docs/CHANGELOG.md` | Badge baris 3 & entri teratas | `v1.4.1` | `v1.5.0` |
| `DOCUMENTATION.md` | Badge, deskripsi aktif, rujukan `version:` (5 titik) | `v1.4.1` | `v1.5.0` |
| `PANDUAN_UI.md` | Judul, deskripsi aktif, badge footer, rujukan `version:` (6 titik) | `v1.4.1` | `v1.5.0` |
| `frontend/README.md` | Deskripsi versi aktif (1 titik) | `v1.4.1` | `v1.5.0` |
| `backend/README.md` | Deskripsi aktif & `version:` backup (2 titik) | `v1.4.1` | `v1.5.0` |
| `docs/ARCHITECTURE.md` | Header, status, & banner pembaruan (3 titik) | `v1.4.1` | `v1.5.0` |
| `docs/DATA.md` | Judul, catatan kanonik & `BackupService` (10 titik) | `v1.4.1` | `v1.5.0` |
| `docs/DEPLOY.md` | Header, daftar endpoint, `/api/health` (3 titik) | `1.4.1` | `1.5.0` |
| `docs/INTEGRASI_TIKET.md` | Judul dokumen (1 titik) | `v1.4.1` | `v1.5.0` |
| `docs/PERAN_DAN_AKSES.md` | Judul & paragraf pembuka (2 titik) | `v1.4.1` | `v1.5.0` |
| `docs/SKRIP_CLI.md` | Header aplikasi (1 titik) | `v1.4.1` | `v1.5.0` |
| `docs/STATUS.md` | Judul, entri rilis `v1.5.0`, masalah terbuka, catatan kontributor | `v1.4.1` | `v1.5.0` |
| `docs/PROGRESS.md` | Status versi, matriks fondasi, Road Map `v1.5.0`, log terkini | `v1.4.1` | `v1.5.0` |
| `docs/TEMA_DAN_DESAIN.md` | Judul, paragraf pembuka, Bagian 1.A–1.C, Checklist PR, Letak Berkas | `v1.4.1` | `v1.5.0` |
| `docs/UI_ANIMASI.md` | Rujukan kode frontend aktif (1 titik) | `v1.4.1` | `v1.5.0` |
| `docs/UX_WRITING.md` | Baris berlaku (1 titik) | `v1.4.1` | `v1.5.0` |

*Catatan: Catatan historis seperti `"Sejak v1.4.1"`, judul sub-bagian historis `v1.4.1` di `DOCUMENTATION.md:175`/`PANDUAN_UI.md:42`, serta seluruh entri `v1.4.1`, `v1.4.0`, dan lebih lama di `CHANGELOG.md` sengaja dipertahankan.*

---

## 2. Daftar Berkas yang Diubah / Ditambah

### Kode / Skrip / Konfigurasi (tanpa perubahan logika bisnis)
- `package.json` (`version` → `1.5.0`, `build:frontend` memaksa `cross-env NODE_ENV=production`, tambah `verify:dist`, `build` otomatis menjalankan `verify:dist`)
- `frontend/package.json` (`version` → `1.5.0`)
- `backend/package.json` (`version` → `1.5.0`)
- `frontend/src/constants/version.ts` (`1.5.0`, `v1.5.0`, `2026-12-21`)
- `backend/src/server.ts` (`/api/health` → `version: '1.5.0'`)
- `backend/src/services/backupService.ts` (payload backup → `version: '1.5.0'`)
- `scripts/verify-dist.mjs` *(baru)* — pemindai rekursif `frontend/dist` yang keluar `1` bila menemukan `PalettePreview`, `dev/palette`, atau `Pratinjau Palet`.

### Dokumentasi
- `CHANGELOG.md` & `docs/CHANGELOG.md` (entri `v1.5.0` identik di kedua berkas)
- `AGENTS.md`
- `README.md`, `DOCUMENTATION.md`, `PANDUAN_UI.md`, `frontend/README.md`, `backend/README.md`
- `docs/TEMA_DAN_DESAIN.md`, `docs/STATUS.md`, `docs/PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/DATA.md`, `docs/DEPLOY.md`, `docs/INTEGRASI_TIKET.md`, `docs/PERAN_DAN_AKSES.md`, `docs/SKRIP_CLI.md`, `docs/UI_ANIMASI.md`, `docs/UX_WRITING.md`
- `laporan_rilis.md` *(baru)*

---

## 3. Ringkasan Konsolidasi `CHANGELOG.md` & `docs/CHANGELOG.md`

- Seluruh **51 entri pasca-`v1.4.1`** (`v1.4.1-ui-stage1` 2026-12-06 s/d `v1.4.2-theme-phase-2e4` 2026-12-21) digabungkan menjadi **satu entri**:
  **`## 🚀 [v1.5.0] — Penyegaran Sistem Desain & Warna OKLCH 60-30-10 - 2026-12-21`**
- Struktur entri: **Ditambah**, **Diubah**, **Dihapus**, dan **Catatan untuk pengembang** (dengan tanggal asli tiap kelompok pekerjaan tetap dicantumkan di dalam poin).
- Isi badge & seluruh bagian `v1.5.0` **identik** antara `CHANGELOG.md` dan `docs/CHANGELOG.md` (diperiksa programatik: `v1.5.0 section identical: true`).
- Entri rilis dasar **`## 🚀 [v1.4.1]`** (2026-12-05), **`## 🚀 [v1.4.0]`**, dan seluruh riwayat sebelumnya **tidak diubah**.

---

## 4. Bagian `AGENTS.md` yang Diperbarui

1. **Header & Lingkup**: versi aktif diperbarui ke **`v1.5.0` / `v1.5.0+`**.
2. **Invarian #3 (`Aturan Warna`)**: menegaskan `frontend/src/theme/palette.ts` sebagai satu-satunya tempat definisi/ubah warna; melarang warna literal di komponen, keluarga di luar palet (`blue`, `teal`, `cyan`, `indigo`, `sky`, `purple`, `red`), `[var(--color-*)]`, `text-accent-strong` untuk teks, dan `bg-fg` / `text-card`; membatasi kelas ramp pada titik indikator, bar data, blok kontras gelap, dan lembar cetak (merujuk **Daftar Pengecualian Sah** di `docs/TEMA_DAN_DESAIN.md`); serta mewajibkan prop warna semantik pada komponen bersama.
3. **Bagian 4.A**: menghapus literal hex (`#ffffff`, `#212834`) dan menggantinya dengan nama token (`--color-surface-card` / `bg-card`, `--color-bg-page` / `bg-page`).
4. **Bagian 5 (`Prosedur Verifikasi`)**: butir 1 mencatat verifikasi otomatis `verify:dist` tanpa `PalettePreview`; butir 2 menjadi `npm run lint` (`tsc --noEmit` + `lint:colors`); menambah butir `npm run check:contrast` (wajib bila menyentuh token warna, ambang teks normal `4,5:1`); serta menambahkan pemeriksaan `/dev/palette` (terang dan gelap berdampingan) pada Cek Manual UI.
5. **Bagian 6.C (`Catatan Perubahan Agen`)**: menambah baris `Saran pesan commit: (format tipe(cakupan): ringkasan)` serta field `contrast` pada `Verifikasi`.

---

## 5. Hasil `verify:dist` (Normal & `NODE_ENV=development`)

Sebelum perbaikan P0, shell membawa `NODE_ENV=development` sehingga `frontend/dist/assets/PalettePreview-DrrSizaw.js` ikut terbundel (`73` precache entries). Setelah menambahkan `cross-env NODE_ENV=production` di `build:frontend` dan `scripts/verify-dist.mjs`:

**1) Normal (`npm run build`, shell `NODE_ENV=development`)**:
```text
✓ built in 1.45s
PWA v2.0.0
mode      generateSW
precache  69 entries (3257.07 KiB)
files generated
  dist/sw.js
  dist/workbox-835c8c05.js

> fieldops-it-inventory@1.5.0 verify:dist
> node scripts/verify-dist.mjs

[verify:dist] LULUS: 66 berkas di frontend/dist bebas dari PalettePreview, dev/palette, Pratinjau Palet.
```

**2) Eksplisit `NODE_ENV=development npm run build`**:
```text
✓ built in 1.55s
PWA v2.0.0
mode      generateSW
precache  69 entries (3257.07 KiB)
files generated
  dist/sw.js
  dist/workbox-835c8c05.js

> fieldops-it-inventory@1.5.0 verify:dist
> node scripts/verify-dist.mjs

[verify:dist] LULUS: 66 berkas di frontend/dist bebas dari PalettePreview, dev/palette, Pratinjau Palet.
```

*(Catatan: `precache` turun dari `73` menjadi `69` entri karena chunk dev-only `/dev/palette` kini ter-tree-shake bersih.)*

---

## 6. Ringkasan Hasil Verifikasi Akhir

### `npm run lint` (`tsc --noEmit && npm run lint:colors`) — **LULUS (exit 0)**
```text
> fieldops-it-inventory@1.5.0 lint
> tsc --noEmit && npm run lint:colors

> fieldops-it-inventory@1.5.0 lint:colors
> node scripts/lint-colors.mjs

=== lint:colors ===
Ringkasan: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
Ringkasan [var(--color-: 0 berkas gagal (0 temuan), 0 berkas peringatan (0 temuan), 0 berkas di allowlist.
```

### `npm run check:contrast` — **LULUS (exit 0)**
```text
Ringkasan: 248 pasangan diperiksa — 228 lulus (≥ 4,5:1), 0 gagal teks wajib (3,0–4,49), 0 gagal teks wajib (< 3,0), 20 chart/referensi (3,0–4,49), 0 chart/referensi (< 3,0).
```

### `npm audit` — **DILEWATI (`ENOLOCK`)**
```text
npm error code ENOLOCK
npm error audit This command requires an existing lockfile.
npm error audit Try creating one first with: npm i --package-lock-only
npm error audit Original error: loadVirtual requires existing shrinkwrap file
```
*Alasan*: Repositori tidak memiliki `package-lock.json`. Pembuatan lockfile tidak dilakukan agar tidak mengubah struktur dependensi di luar cakupan rilis.

### Pengujian Backend Relevan (`AGENTS.md` §5.5) — **SEMUA LULUS**
- **`npx tsx backend/src/tests/systemSetup.test.ts`** (`EXIT=0`):
  ```text
  Hasil: 45 PASS, 0 FAIL
  ```
- **`npx tsx backend/src/tests/canonicalSystem.test.ts`** (`EXIT=0`):
  ```text
  HASIL TEST KANONIK: 20 LULUS, 0 GAGAL
  ```
- **`npm run test:backup`** (`EXIT=0`):
  ```text
  ✅ Lolos: File backup inventori 100% bebas dari akun, hash, dan salt kata sandi.
  ✅ Lolos: Terkandung 1 item barang dan 0 kategori.
  ✅ Lolos: Pemulihan data inventori berhasil dieksekusi.
  ✅ Lolos: Akun pengguna tetap utuh (34 akun terdaftar di sistem).
  🎉 SELURUH PENGUJIAN BACKUP & PULIHKAN (RESTORE) TAHAP 2 BERHASIL 100%!
  ```

### Pemeriksaan yang Dilewati & Alasan
- **`npm audit`**: dilewati karena tidak ada `package-lock.json` (`ENOLOCK`).
- **Cek visual browser manual (`/dev/palette`, cetak A4, mobile/desktop)**: tidak dilakukan ulang pada fase rilis ini karena tidak ada perubahan tampilan, CSS, tata letak, maupun logika UI (hanya bump versi, dokumentasi, dan penjaga build produksi).

---

## 7. Hal yang Perlu Keputusan Pengguna

1. **Entri dasar `## 🚀 [v1.4.1]` (2026-12-05) di `CHANGELOG.md`**: saat ini dipertahankan utuh di bawah `v1.5.0` (hanya 51 entri pasca-`v1.4.1` yang digabung ke `v1.5.0`). Beri tahu bila Anda juga ingin melebur rilis dasar `v1.4.1` ke dalam `v1.5.0`.
2. **`package-lock.json` untuk `npm audit`**: bila Anda ingin menjalankan audit dependensi rutin di CI, putuskan apakah akan menambahkan `package-lock.json` (melalui `npm i --package-lock-only`) pada commit terpisah.
3. **Peringatan ringan Vite 8 config loader**: saat build produksi muncul catatan kompatibilitas `configLoader: 'native'` terkait `__dirname` dan ekstensi impor `./src/theme/palette` di `frontend/vite.config.ts`. Tidak menghalangi build; dapat dirapikan terpisah bila Anda setuju.

---

### Catatan Perubahan Agen
- **Tugas**: Finalisasi rilis `v1.5.0` (bump versi, konsolidasi `CHANGELOG`, hardening build produksi + `verify-dist.mjs`, pembaruan `AGENTS.md` dan `docs/`, serta verifikasi akhir).
- **File diubah**: `package.json`, `frontend/package.json`, `backend/package.json`, `frontend/src/constants/version.ts`, `backend/src/server.ts`, `backend/src/services/backupService.ts`, `scripts/verify-dist.mjs`, `CHANGELOG.md`, `docs/CHANGELOG.md`, `AGENTS.md`, `README.md`, `DOCUMENTATION.md`, `PANDUAN_UI.md`, `frontend/README.md`, `backend/README.md`, `docs/TEMA_DAN_DESAIN.md`, `docs/STATUS.md`, `docs/PROGRESS.md`, `docs/ARCHITECTURE.md`, `docs/DATA.md`, `docs/DEPLOY.md`, `docs/INTEGRASI_TIKET.md`, `docs/PERAN_DAN_AKSES.md`, `docs/SKRIP_CLI.md`, `docs/UI_ANIMASI.md`, `docs/UX_WRITING.md`, `laporan_rilis.md`.
- **Dokumen diperbarui**: seluruh dokumen di atas.
- **Migrasi/skema**: tidak ada (migrasi `20`–`22` sudah tercatat dari rilis sebelumnya).
- **Verifikasi**: build lolos (`verify:dist` 66 berkas bersih di mode normal & `NODE_ENV=development`), lint lolos (0 temuan, 0 allowlist), contrast lolos (248 diperiksa, 228 lulus, 0 gagal teks wajib), audit dilewati (`ENOLOCK`), backend tests lolos (`systemSetup` 45/45, `canonicalSystem` 20/20, `test:backup` 100%), cek UI tidak terkait (tanpa perubahan UI).
- **Risiko & cara batal**: risiko rendah (tidak ada perubahan logika/tampilan); kembalikan string versi dan dokumen bila rilis ditunda.
- **Saran pesan commit**: `chore(release): finalize v1.5.0 design system, OKLCH palette docs, and dist verification`
