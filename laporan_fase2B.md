# Laporan Fase 2B — Migrasi Kelas Warna Semantik (14 Komponen Bersama)

> Status: **Selesai & terverifikasi (berhenti menunggu persetujuan — tidak ada commit otomatis)**  
> Ruang lingkup: 14 komponen bersama yang ditetapkan. Tidak ada perubahan tata letak, radius, animasi, maupun berkas di luar daftar (kecuali laporan ini).

---

## 1. Ringkasan Angka (Sebelum vs Sesudah)

Penghitungan memakai pola kelas warna keluarga Tailwind (`slate|emerald|amber|rose|blue|cyan|sky|indigo|teal|purple|red` langkah `50..950` dengan opasitas opsional `/xx`, tidak termasuk `white`/`black` dan variabel `var(--color-*)`). Kolom `fam+wb` menyertakan `white`/`black`.

| # | Berkas | Sebelum (`fam`) | Sesudah (`fam`) | Berkurang | Sebelum (`fam+wb`) | Sesudah (`fam+wb`) |
|---:|---|---:|---:|---:|---:|---:|
| 1 | `frontend/src/components/common/Button.tsx` | 21 | 19 | −2 | 28 | 26 |
| 2 | `frontend/src/components/common/Checkbox.tsx` | 21 | 12 | −9 | 23 | 13 |
| 3 | `frontend/src/components/common/Radio.tsx` | 13 | 9 | −4 | 14 | 10 |
| 4 | `frontend/src/components/common/Switch.tsx` | 12 | 7 | −5 | 13 | 8 |
| 5 | `frontend/src/components/common/Tabs.tsx` | 31 | 11 | −20 | 39 | 15 |
| 6 | `frontend/src/components/common/SlidingTabs.tsx` | 4 | 2 | −2 | 4 | 2 |
| 7 | `frontend/src/components/common/CardKit.tsx` | 99 | 51 | −48 | 107 | 54 |
| 8 | `frontend/src/components/common/Table.tsx` | 4 | 0 | −4 | 4 | 0 |
| 9 | `frontend/src/components/common/FormField.tsx` | 6 | 2 | −4 | 6 | 2 |
| 10 | `frontend/src/components/common/FormControls.tsx` | 5 | 2 | −3 | 5 | 2 |
| 11 | `frontend/src/components/common/EmptyState.tsx` | 18 | 6 | −12 | 18 | 6 |
| 12 | `frontend/src/components/common/ConfirmDeleteModal.tsx` | 34 | 10 | −24 | 34 | 10 |
| 13 | `frontend/src/components/common/DataSyncStatus.tsx` | 37 | 21 | −16 | 37 | 21 |
| 14 | `frontend/src/components/ToastContainer.tsx` | 14 | 9 | −5 | 20 | 15 |
| | **Total** | **319** | **161** | **−158 (−49,5%)** | **352** | **184 (−47,7%)** |

*(Catatan: `Button.tsx` juga memigrasikan 8 pemakaian `var(--color-{success,danger,warning,info}-{bg,fg})` ke kelas semantik `bg-*-soft text-*` tanpa terhitung pada angka `fam`, sehingga jumlah migrasi efektif lebih tinggi dari −2.)*

---

## 2. Perubahan `[KEPUTUSAN]` (Disengaja)

| Berkas & Baris | Sebelum | Sesudah | Alasan / Justifikasi |
|---|---|---|---|
| `Checkbox.tsx:38` | `blue` → `peer-checked:bg-blue-600 ...` | Menyamakan ke aksen emerald (`peer-checked:bg-emerald-600 ... peer-focus-visible:ring-accent/40`) | Menyatukan aksen kontrol terpilih ke emerald (tanpa dua aksen biru vs emerald). Tipe `CheckboxTone` dipertahankan agar tidak memutus pemanggil. |
| `Checkbox.tsx:72` | Cabang warna `blue` terpisah pada `CheckboxCard` | Digabung ke cabang aksen emerald + `group-hover:border-accent/70` | Konsistensi aksen tunggal emerald di seluruh checkbox. |
| `Tabs.tsx:46,53` | `UNDERLINE_HIGHLIGHT.blue` & `UNDERLINE_ACTIVE_TEXT.blue` (biru) | `bg-accent-strong dark:bg-accent` & `text-emerald-700 dark:text-accent font-semibold` | Menyatukan aksen tab aktif dari biru ke emerald. |
| `Tabs.tsx:47,54` | `UNDERLINE_HIGHLIGHT.cyan` & `UNDERLINE_ACTIVE_TEXT.cyan` (cyan) | `bg-accent-strong dark:bg-accent` & `text-emerald-700 dark:text-accent font-semibold` | `cyan` pada `Tabs` berfungsi sebagai penanda tab aktif/aksi (bukan status informasi), sehingga dialihkan ke `accent`. |
| `CardKit.tsx:45` | `ICON_TONE.blue` (biru) | `bg-accent-soft text-accent` | Ikon lingkaran aksen pada kartu KPI/header disatukan ke emerald agar tidak memakai dua aksen. |
| `CardKit.tsx:99` | `ACTIVE_KPI_RING.blue` (biru) | `border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-500/15 dark:ring-emerald-500/30` | Ring fokus/terpilih kartu KPI adalah status *selected*, sehingga disatukan ke aksen emerald. |
| `CardKit.tsx:59,60,74,75` | `BADGE_TONE.cyan` & `BADGE_TONE.blue` | `bg-info-soft text-info` + `border border-[var(--color-info-border)]` | Pada `StatusPill`, `cyan`/`blue` bermakna label peran/status informasi (bukan aksen interaktif), sehingga dipetakan ke keluarga `info`. |
| `CardKit.tsx:61,76` | `BADGE_TONE.indigo` & `BADGE_BORDER_TONE.indigo` | `bg-inset text-fg-muted` + `border border-line` | Satu-satunya pemanggil `<StatusPill tone="indigo">` berada di `frontend/src/components/users/UserManagementTab.tsx:201` (badge `"Fitur Kustom"` tepat di samping badge peran `developer`/`admin`/`technician`). Dipetakan ke netral `fg-muted`/`inset` agar tetap terbedakan dari badge `admin` (emerald) sekaligus menjaga anggaran aksen 10%. |
| `ToastContainer.tsx:43` | `<Info>` `text-blue-500 dark:text-blue-400` | `text-info` | Ikon status informasi pada toast dipetakan ke token semantik `info` (`#0e7490` terang / `#67e8f9` gelap). |

---

## 3. Pergeseran Visual Minor Akibat Pemetaan Token Semantik

Perubahan kecil berikut berasal dari penyelarasan langsung ke nilai token `roles` pada `frontend/src/theme/palette.ts` (selain butir `[KEPUTUSAN]` di atas):

| Berkas & Baris | Perubahan Token | Terang (Sebelum → Sesudah) | Gelap (Sebelum → Sesudah) |
|---|---|---|---|
| `Button.tsx:57`, `Table.tsx:47`, `Checkbox.tsx:36,38`, `Radio.tsx:61`, `Switch.tsx:94` | Ring fokus → `ring-accent` | `emerald-600` (`#33795c`) / `emerald-500` → `--accent` (`#4c9475`) | `emerald-400` (`#83c1a4`) / `emerald-500` → `--accent` (`#83c1a4`) |
| `FormField.tsx:85,103`, `FormControls.tsx:40` | Merah danger → `text-danger` / `border-danger` | `rose-600`/`rose-700` → `--danger-fg` (`#b91c1c`) | `--danger-fg` (`#f3aeb7`, tetap) |
| `CardKit.tsx:43,44,46` | `ICON_TONE` → `accent-soft`/`warning-soft`/`danger-soft` | Latar/ikon sedikit bergeser ke `#f1f7f4`/`#4c9475`, `#fffbeb`/`#a14d08`, `#fef2f2`/`#b91c1c` | Alpha lembut `accent-soft` / `warning-bg` / `danger-bg` |
| `CardKit.tsx:88` | `SEG_TONE.emerald` → `bg-accent` | `#4c9475` (tetap) | `#83c1a4` (lebih terang dari `#4c9475`) |
| `CardKit.tsx:58-60` | `StatusPill` `blue` → `bg-info-soft text-info` | Biru → cyan-teal (`#ecfeff` / `#0e7490`) | Biru gelap → cyan gelap (`rgba(14,116,144,0.24)` / `#67e8f9`) |
| `Table.tsx:132` | Baris terpilih → `bg-accent-soft` | `emerald-500/10` → `#f1f7f4` (solid halus) | `emerald-400/12` → `color-mix(..., 15%, transparent)` |
| `ConfirmDeleteModal.tsx:124,185,203` | Latar/teks warning & danger → `*-soft` / `text-*` | `amber-50`/`amber-600` → `#fffbeb`/`#a14d08`; `rose-50`/`rose-700` → `#fef2f2`/`#b91c1c` | `amber-950/60`/`amber-400` → `warning-bg`/`#ebd08b`; `rose-950/60`/`rose-400` → `danger-bg`/`#f3aeb7` |
| `DataSyncStatus.tsx:106,108,109,172,226` | Ikon & tautan status → `text-warning` / `text-danger` / `text-success` | `amber-600` → `#a14d08`; `rose-600`/`700` → `#b91c1c`; `emerald-700` → `#286049` (tetap) | `amber-400` → `#ebd08b`; `rose-400`/`300` → `#f3aeb7`; `emerald-400` → `#93c3ab` |
| `ToastContainer.tsx:35` | Border toast info → `border-line` | `slate-200` (`#e2e8f0`) → `#dde4ee` (selisih sangat kecil) | `--border-default` (identik) |

---

## 4. Daftar Pola yang Dilewati (Tidak Dipaksa)

| Berkas | Baris | Kelas yang Dipertahankan | Alasan |
|---|---|---|---|
| `Button.tsx` | L61 | `bg-slate-900 dark:bg-emerald-700 text-white ... hover:bg-slate-800 dark:hover:bg-emerald-800` | Varian `primary` gelap memakai `emerald-700` (`#286049`) + teks putih; menggantinya ke `bg-ink text-on-ink` mengubah gelap menjadi `#4c9475` + teks gelap `#181d26`. |
| `Button.tsx` | L63, L75, L79, L83, L85 | `bg-emerald-700`, `bg-rose-600`, `bg-amber-700`, `bg-cyan-700` (+ hover & `text-white`) | Tombol solid saturasi tinggi; tidak memiliki padanan token semantik solid selain `bg-accent` (yang di gelap menjadi `#83c1a4` dengan kontras berbeda). |
| `Button.tsx` | L73 | `text-emerald-700 dark:text-emerald-400` | Varian `link`; bila memakai `text-accent-strong` di mode gelap (`#4c9475` di atas `#212834`), kontras hanya ~3,94:1 (< WCAG AA 4,5:1). |
| `Button.tsx` | L89 | `bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900` | Varian `contrast` terbalik (bukan `dark:bg-emerald-600`). |
| `Checkbox.tsx` | L36, L38, L72 | `peer-checked:bg-emerald-600 ...`, `bg-emerald-700 ... text-white` | Status checked solid dengan teks/ikon putih; tidak sesuai dengan `bg-ink` atau `bg-accent-soft`. |
| `Radio.tsx` | L54, L55, L60 | `border-rose-600 bg-rose-600 ...`, `border-emerald-600 bg-emerald-600 ...`, `peer-focus-visible:ring-rose-500/40` | Lingkaran aktif solid (error/emerald) dan focus ring error khusus. |
| `Switch.tsx` | L92, L93 | `bg-emerald-600 ...`, `bg-slate-200 dark:bg-[var(--color-surface-elevated)]` | Track switch aktif solid dan track mati netral `elevated` (tidak ada pasangan `bg-inset`). |
| `Switch.tsx` | L107 | `text-slate-700 dark:text-slate-300` | Pasangan `slate-700/300` berada di antara `fg` (`900/100`) dan `fg-sub` (`600/300`). |
| `Tabs.tsx` | L52-54 | `text-emerald-700` (sisi terang saja) | Di sisi terang `accent-strong` adalah `#33795c` (`emerald-600`), sedangkan desain asli memakai `emerald-700` (`#286049`). Sisi gelap sudah dimigrasi ke `dark:text-accent`. |
| `Tabs.tsx` | L59, L60 | `bg-slate-100 dark:bg-[var(--color-surface-elevated)]` | Track pill memakai `--color-surface-elevated` di gelap (bukan `surface-inset`). |
| `Tabs.tsx` | L66 | `bg-slate-900 dark:bg-emerald-700` | Sama seperti `Button.tsx:61` — pill gelap aktif memakai `emerald-700` + teks putih. |
| `Tabs.tsx` | L113, L114 | `text-slate-600 dark:text-slate-400`, `hover:text-slate-800 hover:dark:text-slate-200` | Kombinasi pasangan asimetris (`600/400` dan `800/200`) yang tidak cocok langsung dengan aturan `fg`/`fg-sub`/`fg-muted`. |
| `SlidingTabs.tsx` | L36 | `bg-slate-900 dark:bg-emerald-700 ui-shadow-1` | Sama seperti `Button.tsx:61` dan `Tabs.tsx:66`. |
| `CardKit.tsx` | L42, L51, L66, L87 | `bg-slate-900 ... dark:bg-slate-100 ...`, `border-slate-800 dark:border-slate-300/40` | Token `dark` kontras terbalik (tidak sama dengan `bg-ink`). |
| `CardKit.tsx` | L47, L62, L175, L453 | `bg-slate-900/5 ...`, `bg-slate-100 ... dark:bg-[var(--color-surface-elevated)]` | Memakai `--color-surface-elevated` di gelap dan `slate-700/200` atau `slate-900/5`. |
| `CardKit.tsx` | L89-92 | `bg-amber-500`, `bg-blue-500`, `bg-rose-500`, `bg-slate-400` | Bar segmen data visualisasi solid (`SEG_TONE`) — tidak cocok dipaksa ke `-soft` atau `text-*`. |
| `CardKit.tsx` | L96-101 | `border-*-600 dark:border-*-500 ring-2 ring-*-500/15 dark:ring-*-500/30` | Ring border ganda kartu KPI aktif dengan opasitas khusus per nada warna (`dark`, `emerald`, `amber`, `blue→emerald`, `rose`, `slate`). |
| `CardKit.tsx` | L205, L240, L314 | `text-slate-600 dark:text-slate-400`, `hover:text-slate-800 dark:hover:text-slate-200`, `border-slate-200/70 dark:border-slate-700/50` | Pasangan teks asimetris (`600/400`, `800/200`) dan border semi-transparan (`/70`, `/50`). |
| `FormField.tsx` | L79 | `text-slate-700 dark:text-slate-300` | Label formulir memakai `slate-700/300` (bukan `900/100` atau `600/300`). |
| `FormControls.tsx` | L40 | `focus:border-rose-700 dark:focus:border-rose-300` | State fokus invalid lebih gelap/terang daripada `border-danger`. |
| `EmptyState.tsx` | L22, L28, L34 | `text-slate-700 dark:text-slate-200`, `text-slate-800 dark:text-slate-200` | Judul empty state memakai pasangan `700/200` dan `800/200`. |
| `ConfirmDeleteModal.tsx` | L171, L184, L202 | `text-slate-700 dark:text-slate-300` | Pasangan `700/300` tidak termasuk aturan pemetaan langsung. |
| `ConfirmDeleteModal.tsx` | L196, L213 | `focus:!border-rose-600`, `!border-amber-300 dark:!border-amber-700 focus:!border-amber-600` | Override border fokus `!important` pada input konfirmasi `delete` dan re-autentikasi. |
| `DataSyncStatus.tsx` | L89 | `bg-slate-100/85 dark:bg-[var(--color-surface-elevated)] hover:bg-slate-200/80 ... border-slate-200/70 dark:border-slate-600/40 text-slate-700 dark:text-slate-200` | Tombol topbar memakai permukaan transparan, hover `slate-200/80`, border transparan `/70` & `/40`, dan teks `700/200`. |
| `DataSyncStatus.tsx` | L94-99, L132-137, L177-180 | `bg-amber-500`, `bg-rose-500`, `bg-emerald-500`, `bg-slate-400` | Titik indikator status 8px solid yang sengaja kontras (bukan latar `-soft`). |
| `DataSyncStatus.tsx` | L128, L201 | `text-slate-700 dark:text-slate-200` | Pasangan `700/200` tidak termasuk aturan pemetaan langsung. |
| `ToastContainer.tsx` | L32, L34 | `bg-slate-900 dark:bg-[var(--color-surface-toast)] ... border-slate-700/70`, `bg-rose-900 dark:bg-rose-950 ... border-rose-800` | Toast `success` dan `error` memakai permukaan gelap di kedua mode tema. |
| `ToastContainer.tsx` | L39, L41 | `text-emerald-400`, `text-rose-300` | Ikon terang khusus di atas permukaan toast gelap (`slate-900`/`rose-900`). |

---

## 5. Perbandingan Varian & State per Komponen (Terang & Gelap)

> Catatan verifikasi visual: lingkungan ini **tidak memiliki browser headless**, sehingga perbandingan di bawah ini didasarkan pada audit kode statis dan pemetaan nilai efektif OKLCH/hex pada `frontend/src/theme/palette.ts`.

1. **`Button.tsx`**
   - *Default*: varian lembut (`success-soft`, `danger-soft`, `warning-soft`, `info-soft`) berpindah ke kelas semantik dengan border/hover tetap; varian solid (`primary`, `emerald`, `danger`, `amber`, `warning`, `info`, `contrast`) dan `link` tetap identik terang & gelap.
   - *Hover*: tidak berubah pada seluruh varian (`hover:enabled:bg-...`).
   - *Fokus*: ring `focus-visible:ring-accent` (terang bergeser tipis `#33795c → #4c9475`; gelap identik `#83c1a4`).
   - *Disabled*: `disabled:opacity-50` tidak berubah.
   - *Selected / Error*: tidak berlaku di tingkat dasar (`danger`/`danger-soft` tetap kontras).

2. **`Checkbox.tsx`**
   - *Default*: border input tidak berubah; deskripsi menggunakan `text-fg-muted`.
   - *Hover*: border hover menjadi `group-hover:border-accent/70`.
   - *Fokus*: ring `peer-focus-visible:ring-accent/40`.
   - *Selected (`checked`)*: `[KEPUTUSAN]` varian `blue` kini memakai aksen emerald identik dengan varian default di terang maupun gelap.
   - *Disabled / Error*: tidak berubah.

3. **`Radio.tsx`**
   - *Default*: deskripsi memakai `text-fg-muted`.
   - *Hover*: `group-hover:border-accent/70`.
   - *Fokus*: default `ring-accent/40`; error tetap `ring-rose-500/40`.
   - *Selected*: emerald solid (tetap) / rose solid untuk error (tetap).
   - *Disabled*: tidak berubah.

4. **`Switch.tsx`**
   - *Default*: label `text-fg`, deskripsi `text-fg-muted`, track mati `slate-200` / `--color-surface-elevated`.
   - *Fokus*: `peer-focus-visible:ring-accent/45`.
   - *Selected (`checked`)*: track `emerald-600` solid (tetap).
   - *Hover / Disabled / Error*: tidak berubah.

5. **`Tabs.tsx`**
   - *Default*: teks nonaktif underline `text-fg-muted`; pill nonaktif `slate-600/400`.
   - *Hover*: pill `hover:text-fg`; underline tetap `hover:text-slate-800/200`.
   - *Selected*: `[KEPUTUSAN]` underline `blue` dan `cyan` kini memakai aksen emerald (`bg-accent-strong dark:bg-accent`, `text-emerald-700 dark:text-accent`); pill `card`/`inset`/`bare` memakai `text-fg`; pill `dark` tetap `bg-slate-900 dark:bg-emerald-700`.
   - *Fokus / Disabled / Error*: tidak berubah.

6. **`SlidingTabs.tsx`**
   - *Default / Hover / Fokus / Disabled / Error*: mengikuti kelas penerus dari komponen induk.
   - *Selected*: highlight `underline` → `bg-accent-strong dark:bg-accent`; highlight `pill` tetap `bg-slate-900 dark:bg-emerald-700`.

7. **`CardKit.tsx`**
   - *Default*: teks judul/sub/meta dimigrasi ke `text-fg`, `text-fg-sub`, `text-fg-muted`.
   - *Hover*: tombol segmented & tab hero menggunakan `hover:text-fg` (atau `hover:text-slate-800/200` bila asimetris).
   - *Selected (`ACTIVE_KPI_RING`)*: `[KEPUTUSAN]` `blue` disatukan ke ring emerald; nada lain tetap.
   - *Varian Ikon & Badge*: `[KEPUTUSAN]` `IconCircle` `blue` → `accent-soft`/`accent`; `StatusPill` `blue`/`cyan` → `info-soft`/`info`; `StatusPill` `indigo` → `bg-inset text-fg-muted`. `SEG_TONE.emerald` → `bg-accent`; segmen lain tetap.

8. **`Table.tsx`**
   - *Default / Hover / Disabled / Error*: tidak berubah (seluruh 4 kelas warna keluarga di berkas ini sudah 0).
   - *Fokus*: wrapper scroll `focus-visible:ring-accent/60`.
   - *Selected*: baris terpilih `bg-accent-soft` (terang `#f1f7f4`, gelap `color-mix(accent 15%, transparent)`).

9. **`FormField.tsx`**
   - *Default*: label tetap `text-slate-700/300`; hint `text-fg-muted`.
   - *Error*: tanda wajib `*` dan pesan error `text-danger` (terang bergeser tipis ke `#b91c1c`, gelap tetap `#f3aeb7`).
   - *Hover / Fokus / Disabled / Selected*: tidak berlaku langsung di wrapper ini.

10. **`FormControls.tsx`**
    - *Default*: border `--color-border-default` tetap.
    - *Fokus*: `focus:border-accent-strong dark:focus:border-accent` (identik).
    - *Error*: border `border-danger` + fokus tetap `rose-700/300`.
    - *Hover / Disabled / Selected*: tidak berubah.

11. **`EmptyState.tsx`**
    - *Default*: deskripsi & ikon `text-fg-muted`; judul tetap `slate-700/800` terang dan `slate-200` gelap.
    - *Hover / Fokus / Disabled / Selected / Error*: tidak berlaku.

12. **`ConfirmDeleteModal.tsx`**
    - *Default*: judul `text-fg`, deskripsi/meta `text-fg-muted`, ikon `warning-soft`/`warning` (blocker) dan `danger-soft`/`danger` (hapus).
    - *Error / Re-auth*: badge kode `delete` `text-danger bg-danger-soft`, ikon kunci re-auth `text-warning`; override border fokus `!important` tetap.
    - *Hover / Fokus / Disabled / Selected*: mewarisi `Button` & `Input`.

13. **`DataSyncStatus.tsx`**
    - *Default*: teks sekunder `text-fg-sub`, meta `text-fg-muted`, dot 8px solid tetap (`emerald-500`/`amber-500`/`rose-500`/`slate-400`).
    - *Syncing / Error*: ikon refresh/alert `text-warning`, `text-danger`, `text-success`; tautan coba lagi `!text-danger`.
    - *Hover / Disabled*: tombol topbar tetap.

14. **`ToastContainer.tsx`**
    - *Default (`info`)*: teks `text-fg`, border `border-line`, `[KEPUTUSAN]` ikon info `text-info` (`#0e7490` terang / `#67e8f9` gelap).
    - *Success / Error*: permukaan gelap dan ikon `emerald-400` / `rose-300` dipertahankan.
    - *Hover / Fokus / Disabled / Selected*: tombol tutup mewarisi `IconButton`.

---

## 6. Hasil Verifikasi

- `compile_applet` (`npm run build`): **LULUS** (*Build succeeded - the applet is compiled*).
- `lint_applet` (`tsc --noEmit`): **LULUS** (*Linting completed successfully*, 0 galat).
- Cek visual browser headless: **dilewati** (alat browser tidak tersedia pada lingkungan ini; seluruh perbandingan terang/gelap dilakukan secara statis berbasis token OKLCH `palette.ts`).
- `git commit`: **tidak dilakukan** sesuai instruksi (pengguna melakukan commit manual).

---

## 7. Langkah Selanjutnya yang Direkomendasikan (Menunggu Persetujuan)

- Bila ingin merapikan sisa `text-slate-700 dark:text-slate-200/300` dan tombol solid `emerald-700` di gelap pada fase berikutnya, putuskan terlebih dahulu apakah `Button primary` / `Tabs dark` / `SlidingTabs pill` gelap tetap memakai `emerald-700` + teks putih atau beralih ke `bg-ink text-on-ink` (`#4c9475` + teks `#181d26`).
- Sebelum memulai Fase 2C (migrasi halaman/fitur), tinjau pula dua catatan terbuka dari Fase 1b (`body.bg-slate-50` di `index.html` dan `manifest.theme_color` di `vite.config.ts`).
