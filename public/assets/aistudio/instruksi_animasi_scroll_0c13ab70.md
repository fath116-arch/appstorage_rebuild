# Instruksi Agent: Animasi Kartu Saat Scroll (Reveal)

## Tujuan
Kartu muncul halus saat masuk layar, bukan beranimasi sekaligus ketika halaman dibuka. Ringan, tanpa pustaka baru.

## Baca dulu
`AGENTS.md`, `UI_ANIMASI.md`, `TEMA_DAN_DESAIN.md`, `hooks/useStaggerIn.ts`, `common/PageEnter.tsx`, `utils/pageTransition.ts`.

## Langkah

1. Buat `components/common/Reveal.tsx`:

```tsx
import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';

export function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}
```

2. Terapkan dulu di **Home/Dashboard saja** (kartu KPI, grafik, top-moving, donut, aktivitas, peringatan stok).
3. Hapus `data-anim-card` pada kartu yang dibungkus `Reveal` agar tidak beranimasi dua kali.
4. Pindahkan kelas grid (mis. `col-span-*`) ke `className` milik `Reveal` agar tata letak tidak berubah.
5. `CountUp` dan `SegmentBar` pada kartu tersebut mulai setelah kartunya terlihat.

## Batasan
- Jangan dipakai pada baris tabel, daftar panjang, atau elemen yang membungkus modal `position: fixed`.
- Jangan menambah parallax atau scroll hijacking.
- Jangan mengubah warna, tata letak, atau logika data.
- Pastikan tidak bentrok dengan transisi pindah halaman (`data-page-reveal`) dan `PageEnter`.
- Jika kartu yang lebih tinggi dari layar tidak muncul, turunkan `amount`.

## Kriteria selesai
- Kartu di bawah layar baru beranimasi saat di-scroll, sekali saja.
- Dengan "kurangi gerakan" aktif, kartu langsung tampil.
- Tidak ada kartu yang tetap tersembunyi pada lebar 360px, 768px, dan 1280px.
- `npm run lint` dan `npm run build` lulus.
- `UI_ANIMASI.md` dan `CHANGELOG.md` diperbarui.

Laporkan berkas yang diubah dan hal yang belum bisa diverifikasi secara visual.
