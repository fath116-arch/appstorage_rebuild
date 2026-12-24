# Laporan Fase 2B.2 — Token Baru, Penyelesaian Pola Dilewati, & Pratinjau Dev

> Status: **Selesai & terverifikasi (berhenti menunggu persetujuan — tidak ada commit otomatis)**  
> Ruang lingkup: `palette.ts`, `index.css`, `docs/TEMA_DAN_DESAIN.md`, 14 komponen Fase 2B, `index.html`, `vite.config.ts`, `main.tsx`, dan halaman dev-only `src/dev/PalettePreview.tsx`. Tidak ada perubahan tata letak, radius, maupun animasi.

---

## 1. Token Baru di `frontend/src/theme/palette.ts` & `@theme inline`

Seluruh nilai diambil persis dari kelas Tailwind/palet yang sudah aktif pada kode sumber:

| Token | Kelas Tailwind | Mode Terang (OKLCH / hex) | Mode Gelap (OKLCH / hex) | Peran |
|---|---|---|---|---|
| `cta` | `bg-cta` | `oklch(0.208 0.042 265.755)` (`#0f172b`) | `oklch(0.444 0.071 163.93)` (`#286049`) | Latar CTA primer (`Button primary`, `Tabs pill dark`, `SlidingTabs pill`) |
| `cta-hover` | `hover:bg-cta-hover` | `oklch(0.279 0.041 260.031)` (`#1d293d`) | `oklch(0.383 0.059 164.776)` (`#204d3b`) | Hover CTA primer |
| `on-cta` | `text-on-cta` | `oklch(1 0 0)` (`#ffffff`) | `oklch(1 0 0)` (`#ffffff`) | Teks di atas `cta` |
| `accent-solid` | `bg-accent-solid`, `border-accent-solid` | `oklch(0.523 0.085 163.577)` (`#33795c`) | `oklch(0.523 0.085 163.577)` (`#33795c`) | Isian solid emerald (`Button emerald`, `Checkbox`, `Radio`, `Switch`) |
| `accent-solid-hover` | `hover:bg-accent-solid-hover` | `oklch(0.444 0.071 163.93)` (`#286049`) | `oklch(0.444 0.071 163.93)` (`#286049`) | Hover isian solid emerald |
| `on-solid` | `text-on-solid` | `oklch(1 0 0)` (`#ffffff`) | `oklch(1 0 0)` (`#ffffff`) | Teks/ikon putih di atas token `*-solid` |
| `danger-solid` | `bg-danger-solid`, `border-danger-solid` | `oklch(0.586 0.253 17.585)` (`#ec003f`) | `oklch(0.586 0.253 17.585)` (`#ec003f`) | Isian solid `Button danger` & `Radio` error (`rose-600`) |
| `danger-solid-hover` | `hover:bg-danger-solid-hover` | `oklch(0.514 0.222 16.935)` (`#c70036`) | `oklch(0.514 0.222 16.935)` (`#c70036`) | Hover `danger-solid` (`rose-700`) |
| `warning-solid` | `bg-warning-solid` | `oklch(0.555 0.163 48.998)` (`#bb4d00`) | `oklch(0.555 0.163 48.998)` (`#bb4d00`) | Isian solid `Button amber`/`warning` (`amber-700`) |
| `warning-solid-hover` | `hover:bg-warning-solid-hover` | `oklch(0.473 0.137 46.201)` (`#973c00`) | `oklch(0.473 0.137 46.201)` (`#973c00`) | Hover `warning-solid` (`amber-800`) |
| `info-solid` | `bg-info-solid` | `oklch(0.52 0.105 223.128)` (`#007595`) | `oklch(0.52 0.105 223.128)` (`#007595`) | Isian solid `Button info` & `SegmentBar` info (`cyan-700` Tailwind v4) |
| `info-solid-hover` | `hover:bg-info-solid-hover` | `oklch(0.45 0.085 224.283)` (`#005f78`) | `oklch(0.45 0.085 224.283)` (`#005f78`) | Hover `info-solid` (`cyan-800` Tailwind v4) |
| `fg-label` | `text-fg-label` | `oklch(0.372 0.044 257.287)` (`#314158`) | `oklch(0.857 0.021 254.928)` (`#c7d1de`) | Label form, judul `EmptyState`, teks tombol topbar (`neutral-700` / `neutral-300`) |
| `accent-text` | `text-accent-text` | `oklch(0.444 0.071 163.93)` (`#286049`) | `oklch(0.76 0.077 163.721)` (`#83c1a4`) | Teks aksen emerald yang lulus WCAG AA (`emerald-700` / `emerald-400`) |
| `elevated` (alias `--elevated`) | `bg-elevated` | `oklch(1 0 0)` (`#ffffff`) | `oklch(0.308 0.029 262.819)` (`#28303f`) | Pemetaan utilitas Tailwind dari `--color-surface-elevated` yang sudah ada |

- **Status `ink` / `on-ink`**: hasil grep pada `frontend/src/` menunjukkan tidak dipakai oleh komponen mana pun (hanya alias CSS di `index.css`). Tidak dihapus; diberi komentar `tidak dipakai` di `palette.ts` dan `index.css`.
- **Dokumentasi**: daftar seluruh kelas semantik (nama + peran satu baris) telah ditambahkan ke `docs/TEMA_DAN_DESAIN.md` bagian 1.C.
- **Pemeriksaan larangan**: tidak ada pemakaian `text-accent-strong` di seluruh 14 komponen (`0` temuan), dan tidak ada kelas `blue-*` tersisa (`0` temuan).

---

## 2. Jumlah Kelas Warna per Berkas (Sebelum Fase 2B.2 vs Sesudah)

Pola penghitungan identik dengan `laporan_fase2B.md` (`fam` = keluarga warna Tailwind langkah `50..950` tanpa `white`/`black`; `fam+wb` menyertakan `white`/`black`).

| # | Berkas | Sebelum (`fam`) | Sesudah (`fam`) | Selisih | Sebelum (`fam+wb`) | Sesudah (`fam+wb`) |
|---:|---|---:|---:|---:|---:|---:|
| 1 | `frontend/src/components/common/Button.tsx` | 19 | 3 | −16 | 26 | 4 |
| 2 | `frontend/src/components/common/Checkbox.tsx` | 12 | 0 | −12 | 13 | 0 |
| 3 | `frontend/src/components/common/Radio.tsx` | 9 | 0 | −9 | 10 | 1 |
| 4 | `frontend/src/components/common/Switch.tsx` | 7 | 1 | −6 | 8 | 2 |
| 5 | `frontend/src/components/common/Tabs.tsx` | 11 | 2 | −9 | 15 | 6 |
| 6 | `frontend/src/components/common/SlidingTabs.tsx` | 2 | 0 | −2 | 2 | 0 |
| 7 | `frontend/src/components/common/CardKit.tsx` | 51 | 42 | −9 | 54 | 45 |
| 8 | `frontend/src/components/common/Table.tsx` | 0 | 0 | 0 | 0 | 0 |
| 9 | `frontend/src/components/common/FormField.tsx` | 2 | 0 | −2 | 2 | 0 |
| 10 | `frontend/src/components/common/FormControls.tsx` | 2 | 2 | 0 | 2 | 2 |
| 11 | `frontend/src/components/common/EmptyState.tsx` | 6 | 0 | −6 | 6 | 0 |
| 12 | `frontend/src/components/common/ConfirmDeleteModal.tsx` | 10 | 4 | −6 | 10 | 4 |
| 13 | `frontend/src/components/common/DataSyncStatus.tsx` | 21 | 13 | −8 | 21 | 13 |
| 14 | `frontend/src/components/ToastContainer.tsx` | 9 | 9 | 0 | 15 | 15 |
| | **Total** | **161** | **76** | **−85 (−52,8%)** | **184** | **92 (−50,0%)** |

*(Akumulasi sejak sebelum Fase 2B: `fam` **319 → 76 (−76,2%)**, `fam+wb` **352 → 92 (−73,9%)**.)*

---

## 3. Sisa Kelas Ramp yang Sengaja Dipertahankan & Alasannya

| Berkas | Baris | Kelas Tersisa | Alasan |
|---|---|---|---|
| `Button.tsx` | L89 | `bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900` | Varian `contrast` terbalik (tidak sama dengan `cta` maupun `accent-solid`). |
| `Switch.tsx` | L93 | `bg-slate-200` (terang saja) | Track switch mati terang `slate-200`; sisi gelap sudah `dark:bg-elevated`. |
| `Tabs.tsx` | L59, L60 | `bg-slate-100` (terang saja) | Track pill terang `slate-100`; sisi gelap sudah `dark:bg-elevated`. |
| `CardKit.tsx` | L42, L51, L66, L87 | `dark` token (`slate-900`/`slate-100`, `border-slate-800/300`) | Gaya kontras terbalik khusus `tone="dark"`. |
| `CardKit.tsx` | L47, L62, L175, L453 | `bg-slate-900/5 text-slate-600 dark:text-slate-200`, `bg-slate-100` | Sisi terang memakai `slate-100` atau `slate-900/5`; sisi gelap sudah `dark:bg-elevated`. |
| `CardKit.tsx` | L89, L91, L92 | `bg-amber-500`, `bg-rose-500`, `bg-slate-400` | Bar segmen solid `SEG_TONE` (diizinkan; `SEG_TONE.blue` sudah dimigrasi ke `bg-info-solid`). |
| `CardKit.tsx` | L96–101 | `border-*-600 dark:border-*-500 ring-2 ring-*-500/15 dark:ring-*-500/30` | Ring border ganda kartu KPI aktif per nada warna (diizinkan). |
| `FormControls.tsx` | L40 | `focus:border-rose-700 dark:focus:border-rose-300` | State fokus invalid lebih tegas daripada `border-danger`. |
| `ConfirmDeleteModal.tsx` | L196, L213 | `focus:!border-rose-600`, `!border-amber-300 dark:!border-amber-700 focus:!border-amber-600` | Override border `!important` khusus konfirmasi hapus & re-autentikasi (diizinkan). |
| `DataSyncStatus.tsx` | L89 | `bg-slate-100/85 hover:bg-slate-200/80` | Latar tombol topbar terang semi-transparan; sisi gelap, border, dan teks sudah memakai `dark:bg-elevated`, `border-line/70`, `dark:border-line/40`, dan `text-fg-label`. |
| `DataSyncStatus.tsx` | L94–99, L132–137, L177–180 | `bg-amber-500`, `bg-rose-500`, `bg-emerald-500`, `bg-slate-400` | Titik indikator status solid 8px (diizinkan). |
| `ToastContainer.tsx` | L32, L34, L39, L41 | `bg-slate-900 ... border-slate-700/70`, `bg-rose-900/950 ... border-rose-800`, `text-emerald-400`, `text-rose-300` | Permukaan toast `success`/`error` gelap beserta ikon kontrasnya (diizinkan). |

---

## 4. Perubahan Visual yang Disengaja (Minor)

| Berkas & Baris | Sebelum | Sesudah | Dampak Visual |
|---|---|---|---|
| `Button.tsx:63` (`emerald`) | `bg-emerald-700 hover:bg-emerald-800` (`#286049` / `#204d3b`) | `bg-accent-solid hover:bg-accent-solid-hover` (`#33795c` / `#286049`) | Sedikit lebih terang, tetap lulus WCAG AA (`5,20:1` vs putih). |
| `Checkbox.tsx:72` | `bg-emerald-700 border-emerald-700 dark:border-emerald-500` | `bg-accent-solid border-accent-solid` (`#33795c`) | Sedikit lebih terang dari `emerald-700` agar seragam dengan `Checkbox` biasa & `Switch`. |
| `Checkbox.tsx:36,38`, `Radio.tsx:55`, `Switch.tsx:92` | `dark:border-emerald-500` (`#4c9475`) | `border-accent-solid` (`#33795c`) | Garis tepi mode gelap menyatu dengan isi solid. |
| `Radio.tsx:54,60` (`rose`) | `dark:border-rose-400 dark:bg-rose-500` / `ring-rose-500/40` | `border-danger-solid bg-danger-solid` (`#ec003f`) / `ring-danger-solid/40` | Radio error gelap disatukan ke `rose-600` (`danger-solid`). |
| `Tabs.tsx:113`, `CardKit.tsx:205` | `text-slate-600 dark:text-slate-400` | `text-fg-sub` (`#425064` terang / `#c7d1de` gelap) | Teks tab pill nonaktif gelap sedikit lebih terang & lebih terbaca (`9,61:1`). |
| `Tabs.tsx:114`, `CardKit.tsx:240` | `hover:text-slate-800 dark:hover:text-slate-200` | `hover:text-fg` (`#0f172a` terang / `#e4e9f0` gelap) | Sedikit lebih tegas saat hover. |
| `CardKit.tsx:90` (`SEG_TONE.blue`) | `bg-blue-500` | `bg-info-solid` (`#007595` / `cyan-700`) | Menghilangkan sisa warna `blue-*` dari 14 komponen. |
| `CardKit.tsx:314`, `DataSyncStatus.tsx:89` | `border-slate-200/70 dark:border-slate-700/50` & `dark:border-slate-600/40` | `border-line/70 dark:border-line/50` & `dark:border-line/40` | Mengikuti alpha `border-default` di mode gelap sehingga garis tipis sedikit lebih halus. |
| `index.html:53` | `bg-slate-50 text-slate-900 selection:bg-slate-900 selection:text-white` | `bg-page text-fg selection:bg-cta selection:text-on-cta` | Menghilangkan konflik latar `bg-slate-50` di mode gelap sebelum/selama render. |
| `vite.config.ts:191-192` | `theme_color: '#0f172a'`, `background_color: '#0f172a'` | `oklchToHex(ramps.dark.neutral[950])` / `roles.dark['bg-page']` (`#181d26`) | Sinkron dengan kanvas *Slate Charcoal* Layer 0 (`#181d26`). |

---

## 5. Hasil Tabel Kontras Otomatis (WCAG 2.2 AA ≥ 4,5:1)

Dihitung langsung dari `frontend/src/theme/palette.ts` (identik dengan logika `PalettePreview.tsx`; latar `*-soft` transparan di gelap dikomposisikan di atas `surface-card`):

| Pasangan Token | Terang | Status Terang | Gelap | Status Gelap |
|---|---:|:---:|---:|:---:|
| `fg / page` | 16,46:1 | LULUS | 13,84:1 | LULUS |
| `fg-sub / card` | 8,21:1 | LULUS | 9,61:1 | LULUS |
| `fg-muted / card` | 5,92:1 | LULUS | 7,07:1 | LULUS |
| `on-cta / cta` | 17,84:1 | LULUS | 7,35:1 | LULUS |
| `on-solid / accent-solid` | 5,20:1 | LULUS | 5,20:1 | LULUS |
| `accent-text / card` | 7,35:1 | LULUS | 7,15:1 | LULUS |
| `danger / danger-soft` | 5,93:1 | LULUS | 7,68:1 | LULUS |
| `warning / warning-soft` | 5,66:1 | LULUS | 7,86:1 | LULUS |
| `success / success-soft` | 6,78:1 | LULUS | 5,84:1 | LULUS |
| `info / info-soft` | 5,14:1 | LULUS | 8,24:1 | LULUS |

**Pasangan gagal (0 dari 10 target utama gagal).**  
Pembanding tambahan:
- `accent-strong / card`: Terang `5,20:1` (LULUS), **Gelap `4,10:1` (GAGAL < 4,5)** — bukti alasan pelarangan `text-accent-strong` di mode gelap.
- `on-solid / danger-solid`: `4,51:1` (LULUS tipis, kedua mode).
- `on-solid / warning-solid`: `5,05:1` (LULUS, kedua mode).
- `on-solid / info-solid`: `5,28:1` (LULUS, kedua mode).

---

## 6. Verifikasi Teknis & Dua Catatan Terbuka Fase 1b

- **`index.html`**: `<body>` kini memakai `bg-page text-fg selection:bg-cta selection:text-on-cta` (terverifikasi pada `frontend/dist/index.html`).
- **`vite.config.ts`**: `manifest.webmanifest` menghasilkan `theme_color: "#181d26"` dan `background_color: "#181d26"`, sama dengan `<meta name="theme-color" content="#181d26" />`.
- **Halaman pratinjau dev `/dev/palette`** (`frontend/src/dev/PalettePreview.tsx`): dimuat lewat `import()` dinamis hanya bila `import.meta.env.DEV && window.location.pathname === '/dev/palette'` di `main.tsx`. Pemeriksaan bundel produksi `frontend/dist/assets/*` menghasilkan **0 temuan** untuk `PalettePreview`, `/dev/palette`, maupun `Pratinjau Palet`.
- **`compile_applet` (`npm run build`)**: **LULUS**.
- **`lint_applet` (`tsc --noEmit`)**: **LULUS** (0 galat).
- **Cek visual browser headless**: dilewati (tidak tersedia di lingkungan ini; gunakan `/dev/palette` di server dev lokal untuk inspeksi mata langsung).
- **`git commit`**: tidak dilakukan (pengguna melakukan commit manual).
