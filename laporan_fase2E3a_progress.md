# Progress Fase 2E-3a (2026-12-21)

## Baseline P0 (dibaca sebelum ubah)
- `npm run lint`: lulus (exit 0)
- `fam` / `dark:` per berkas target:
  - `Button.tsx`: fam=3, dark=2
  - `CardKit.tsx`: fam=42, dark=29
  - `Radio.tsx`: fam=0, dark=1
  - `Checkbox.tsx`: fam=0, dark=1
  - `Tabs.tsx`: fam=2, dark=12
  - `Switch.tsx`: fam=1, dark=2
  - `SlidingTabs.tsx`: fam=0, dark=1
  - `ToastContainer.tsx`: fam=9, dark=7
  - `ConfirmDeleteModal.tsx`: fam=4, dark=1
  - `DataSyncStatus.tsx`: fam=13, dark=3
  - `Dashboard.tsx`: fam=0, dark=4
  - `PalettePreview.tsx`: fam=10, dark=7
- Pemakaian `bg-fg` / `text-card` murni: 2 (`Dashboard.tsx:649`, `Tabs.tsx:48`).

## Langkah selesai
- [x] **P0**: baseline dan pemetaan semua pemanggil prop warna lama.
- [x] **Langkah 1 — Role `inverse` / `on-inverse`**:
  - Ditambahkan ke `frontend/src/theme/palette.ts` (`light`: `ln[900]`/`WHITE`, `dark`: `dn[100]`/`dn[900]`).
  - Alias `--color-inverse` & `--color-on-inverse` ditambahkan di `@theme inline` (`frontend/src/index.css`).
  - Diterapkan di `Button.tsx` (`contrast`), `Dashboard.tsx:649` (`bg-inverse text-on-inverse`), dan `Tabs.tsx:48` (`bg-inverse`).
  - Kartu pratinjau `inverse / on-inverse` ditambahkan di `frontend/src/dev/PalettePreview.tsx`.
- [x] **Langkah 2 — Rename prop komponen bersama + seluruh pemanggil**:
  - `Button`/`IconButton`: `emerald`→`accent`, `emerald-soft`→`accent-soft`, `amber`→`warning`, `amber-soft`→`warning-soft`.
  - `Radio`: `emerald`/`rose`→`accent`/`danger`. `Checkbox`: `emerald`/`blue`→`accent`. `Tabs`: `emerald`/`blue`/`cyan`/`slate`→`accent`/`neutral`.
  - `CardKit` (`Tone`, `StatusPillTone`, `IconCircle`, `BentoKpiTile`, `SegmentBar`, `StatusPill`): disatukan ke `'inverse' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral'`.
  - 126 pemakaian di 41 berkas + `PalettePreview.tsx` diperbarui.
- [x] **Langkah 3 — Migrasi `CardKit.tsx`**:
  - `ICON_TONE.neutral` → `bg-inset text-fg-sub`, `ACTIVE_KPI_RING` (`inverse`/`accent`/`success`/`info` → `border-inverse`/`border-accent-strong`/`ring-accent-strong/*`, `danger` light → `border-danger-solid`), `HeroSegmentedTrack` & `SegmentBar` track → `bg-hover dark:bg-elevated`, `HeroSegmentedButton` active → `text-on-cta`.
  - Dilewati (dicatat): `BADGE_BORDER_TONE.inverse`, `SEG_TONE` bar data (`amber-500`, `rose-500`, `slate-400`), `ACTIVE_KPI_RING` `warning`/`danger` gelap/`neutral`.
- [x] **Langkah 4 — Migrasi `ToastContainer`, `ConfirmDeleteModal`, `DataSyncStatus`, `Button`**:
  - `Button.tsx`: 0 `fam`, 0 `dark:` (selesai sejak Langkah 1).
  - `ToastContainer.tsx`: `dark:text-slate-100` → `dark:text-fg`, info toast `bg-white dark:bg-toast` → `bg-toast`.
  - `ConfirmDeleteModal.tsx`: `focus:!border-rose-600` → `focus:!border-danger-solid`.
  - `DataSyncStatus.tsx`: topbar `bg-slate-100/85 hover:bg-slate-200/80` → `bg-hover/85 hover:bg-btn-secondary-bg/80`.
- [x] **Dokumen, verifikasi akhir, dan `laporan_fase2E3a.md`** — selesai (2026-12-21).
