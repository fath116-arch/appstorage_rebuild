# Daftar Perubahan UI: Halaman Settings & Home (Mobile)

Sumber: tiga tangkapan layar mobile (Settings Developer, Home, Settings Admin), 30 Desember 2026. Ukuran teks adalah usulan dan belum diuji di kode.

Acuan: `UX_WRITING.md`, `TEMA_DAN_DESAIN.md`.

## 1. Wajib diperbaiki

- [ ] **Kartu status (Developer):** teks status terpotong ("Berkas …", "Terhubu…", "Siap (1…", "Token C…"). Pakai 1 kolom di mobile, izinkan 2 baris, ganti font monospace dengan font biasa.
- [ ] **Judul kartu status (Developer):** jangan dipotong ("Konfigurasi .env & Secr…"). Warna teks utama, semibold.
- [ ] **Deskripsi Settings Admin:** hapus penyebutan pola Nomor Seri (SN), karena pengaturannya sudah pindah ke Catalog.
  - Jika Admin tidak boleh mengakses Integration Logs: "Kelola akun Admin dan Teknisi, serta atur penerima peringatan WhatsApp."
  - Jika boleh: "Kelola akun, peringatan WhatsApp, dan riwayat koneksi sistem tiket."
- [ ] **Hak akses Integration Logs:** kartu berlabel "Dev" tampil di akun Admin. Cek apakah memang seharusnya tampil, di frontend maupun backend.

## 2. Perlu diperbaiki

### Teks dan istilah

| Lokasi | Sekarang | Ubah menjadi |
|---|---|---|
| Label halaman | Setting | Settings |
| Kartu status (Developer) | Belum | Perlu diatur |
| Info refresh (semua halaman) | Data terupdate, Terakhir refresh, Auto-refresh, Awal muat | Diperbarui 17.09 WIB |
| Kartu modul (Admin) | setup:admin · RB…, WA Alert · 4 Slot, Activity Logs · … | Hapus |
| WhatsApp Alerts | Atur 4 slot nomor penerima dengan saklar aktif/nonaktif,… | Atur hingga 4 nomor penerima peringatan stok. |
| Integration Logs | Tinjau Activity Logs permintaan API, peringatan parameter,… | Lihat riwayat dan kendala koneksi sistem tiket. |
| User Accounts | (deskripsi belum terlihat penuh) | Tambah pengguna dan atur perannya. |
| Bagian bawah kartu modul | Buka modul + Buka > | Buka > |

Istilah `.env`, PostgreSQL, dan Cloudflare Tunnel boleh tetap di layar Developer.

### Skala teks (mobile)

| Elemen | Ukuran | Tebal |
|---|---|---|
| Judul halaman | 22–24px | Bold |
| Judul kartu | 16px | Semibold |
| Deskripsi | 14px | Regular |
| Info refresh, badge | 12px | Regular / Medium |

## 3. Perlu dicek

- [ ] **Bar navigasi bawah (Home):** lingkaran "Home" memotong sudut kiri bar dan menimpa konten.
- [ ] **Dokumentasi database:** aplikasi menampilkan PostgreSQL, dokumen proyek masih menulis MariaDB.
- [ ] **Dokumentasi Settings:** `UI_ANIMASI.md` masih mencantumkan modul Pengaturan Pola Serial Number di Setting.

## 4. Cara memastikan selesai

- Tidak ada judul atau status yang terpotong pada lebar 360px dan 393px.
- Tampilan terang dan gelap sama-sama terbaca.
- Akun Admin hanya melihat modul sesuai hak aksesnya.
- `npm run lint` dan `npm run build` lulus.
