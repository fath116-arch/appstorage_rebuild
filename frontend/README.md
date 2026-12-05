# FieldOps IT Frontend SPA

Aplikasi antarmuka web modern teknisi & admin inventori IT kantor ISP (`v1.4.1`). Dibangun dengan React 19, Vite 8, Tailwind CSS v4, Motion (`motion/react`), dan PWA offline-ready.

## Fitur UI
- Single Office Architecture: Nol pemilih workspace / database, satu kantor tunggal.
- Desain Kartu Bento *Concentric Corners*, *Layered Shadow*, & Tema Gelap *Slate Charcoal* WCAG AA sesuai `docs/TEMA_DAN_DESAIN.md`.
- Navigasi 5 menu (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), *Sliding Tabs*, *View Transitions*, & *Mobile Bottom Bar Floating Notch*.
- Validasi formulir visual terpadu (`formValidation.ts`) dan layar pembuka pra-login `1,3 detik` terisolasi.
- Autentikasi berbasis sesi server: tidak ada hash atau kata sandi di browser.
- PWA installable untuk smartphone teknisi lapangan.
