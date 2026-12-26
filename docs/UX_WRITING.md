# Panduan Penulisan UI (UX Writing) - FieldOps IT

> Berlaku untuk **v1.5.0**. Istilah "Varian Tipe" sudah dihapus dari aplikasi sejak v1.4.0, dan validasi formulir kini menggunakan umpan balik visual global (`formValidation.ts`) tanpa tooltip browser bawaan.

Panduan ini menjaga agar semua teks di aplikasi terdengar satu suara. Gunakan saat menambah atau mengubah teks.

## Suara dan nada

- **Sopan, jelas, ringkas.** Menyapa pengguna dengan "Anda", bukan "kamu" atau "kalian".
- **Kalimat aktif dan pendek.** Satu pesan, satu gagasan. Hindari kalimat bertingkat.
- **Bahasa sehari-hari yang baku.** Hindari istilah teknis (regex, payload, endpoint, sync, ledger, token internal) pada layar yang dipakai teknisi dan petugas gudang. Istilah teknis boleh muncul di layar admin dan developer.
- **Tanda seru dipakai sangat jarang.** Pesan sukses cukup berakhir dengan titik.
- **Tidak menyalahkan pengguna.** Tulis "Isi nama produk" bukan "Anda salah mengisi".

## Konvensi bahasa menu dan keterangan

- **Nama menu & sub-tab pakai bahasa Inggris.** Seluruh item navbar (`Home`, `Catalog`, `Bag Check`, `Reports & Activity`, `Settings`), bar navigasi bawah mobile, menu dropdown, pengalih tema, kartu Settings Hub, serta semua sub-tab di halaman dan modal menggunakan istilah bahasa Inggris yang ringkas. Menu utama ringkasan menggunakan nama **`Home`** dengan ikon rumah.
- **Keterangan & antarmuka pakai bahasa Indonesia.** Subjudul hero, deskripsi kartu, label formulir, placeholder, tombol CTA, dialog konfirmasi, pesan toast, pesan galat, dan keadaan kosong (*empty state*) tetap ditulis dalam bahasa Indonesia yang sopan dan konsisten.
- Saat merujuk nama tab atau tombol navigasi di dalam keterangan bahasa Indonesia, sebut nama Inggris resminya (misal: `"Buka tab Bag Inspection"` atau `"Tambahkan melalui tab Manage & Settings"`).

## Istilah baku

| Pakai | Jangan pakai |
|---|---|
| Produk (tanpa lapisan Tipe Varian sejak v1.4.0) | Tipe varian, Varian Tipe |
| Storage Box (singkat: Box bila ruang sempit) | storage box, kotak, kontainer |
| Barang Masuk / Barang Keluar | Inflow / Outflow, Input / Output barang |
| Nomor seri (SN) | Serial Number, kode_id |
| Kata sandi | Password |
| Tautan | Link |
| Cadangan | Backup |
| Contoh: ... (pada placeholder) | Misal: ... |
| Keranjang Keluar | Keranjang, Cart |
| Home (menu ringkasan utama) | Dashboard |

## Pola per jenis teks

### Tombol (CTA)
- Mulai dengan kata kerja dan sebut hasilnya: "Simpan Barang Masuk", "Hapus Produk", "Unduh Laporan".
- Hindari "OK", "Submit", dan "Ya". Pasangan tombol konfirmasi memakai kata kerja yang sama dengan judul dialog.

### Pesan validasi (peringatan & umpan balik visual)
- Rumus: **apa yang perlu dilakukan** + (bila perlu) batasnya.
- Contoh: "Isi nama produk untuk melanjutkan." / "Tulis alasan koreksi minimal 5 karakter."
- Seluruh formulir HTML memakai pengawas validasi global (`src/utils/formValidation.ts`) yang menyorot kolom invalid dengan bingkai merah + animasi getar horizontal (`ui-field-shake`) dan memfokuskan kolom pertama yang bermasalah tanpa tooltip browser bawaan.

### Pesan galat (error)
- Rumus: **apa yang terjadi** + **langkah berikutnya**.
- Contoh: "Cadangan dari server belum terunduh. Coba lagi."
- Sebut penyebab hanya jika pasti. Pesan dari server tetap ditampilkan apa adanya.
- Bila tindakan pengguna bisa memperbaikinya, sebut langkahnya. Bila tidak, arahkan ke admin.

### Pesan sukses
- Singkat, menyebut apa yang berhasil: "Barang keluar berhasil dicatat." Tanpa tanda seru.

### Keadaan kosong (empty state)
- Rumus: **apa ini** + **mengapa kosong** + **cara memulai**.
- Contoh: "Belum ada stok aktif untuk produk ini. Catat barang masuk untuk mengisinya."

### Placeholder
- Berisi contoh nyata, diawali "Contoh:" bila berupa contoh isian. Tidak mengulang label.

### Dialog konfirmasi
- Judul menyebut tindakan dan objeknya: "Hapus Produk". Isi menjelaskan akibatnya. Tombol berlabel tindakan.

### Pemuatan
- Gunakan skeleton untuk halaman. Teks pemuatan pendek: "Memuat...".

## Pesan galat terpusat

Pesan bawaan dari jaringan dan status server ada di `src/services/httpClient.ts` dan `src/utils/errorUtils.ts`. Ubah di sana agar berlaku di seluruh aplikasi.

## Pesan keamanan & pemulihan kata sandi (OTP WhatsApp)

- **Respons antrean seragam (info biru, anti-enumerasi)**: Pada permintaan kode verifikasi saat gateway siap, tampilkan banner **info biru** (bukan hijau sukses) dengan pesan netral *"Permintaan diterima. Jika akun terdaftar dan memiliki nomor WhatsApp aktif, kode verifikasi 6 digit sedang diantrekan ke WhatsApp Anda."* tanpa membocorkan status terdaftarnya username, kekosongan nomor WA, ataupun kuota.
- **Transisi hasil polling pengiriman**: Klien memantau status pengiriman sebentar (`trackingId`). Bila benar diteruskan ke WhatsApp, banner berubah hijau: *"Kode verifikasi 6 digit sudah diteruskan ke WhatsApp. Silakan periksa pesan masuk Anda."* Bila gateway gagal, banner berubah merah dengan pesan gangguan netral dan hitung mundur di-reset ke 0; bila status `neutral`/`queued`, banner tetap tenang berwarna biru.
- **Pesan gangguan gateway netral**: Bila gateway WhatsApp belum dikonfigurasi atau sedang gangguan (diperiksa sebelum mengecek username), tampilkan *"Layanan pengiriman WhatsApp sedang mengalami gangguan atau belum dikonfigurasi. Silakan coba beberapa saat lagi atau hubungi Admin/Developer."* tanpa memulai hitung mundur 60 detik; detail teknis hanya dicatat di **Delivery Logs**.
- **Galat verifikasi netral**: Bila kode salah, kedaluwarsa, hangus (5 salah), atau kuota habis, tampilkan satu pesan umum: *"Kode verifikasi tidak valid, sudah kedaluwarsa, atau batas percobaan telah tercapai. Silakan minta kode baru."*
- **Istilah baku tambahan**: gunakan **"Nomor WhatsApp"** (bukan "No HP/WA opsional"), **"Kode Verifikasi WhatsApp (6 Digit)"**, dan **"Format Nomor Tujuan"** (`08xxxxxxxx` / `62xxxxxxxx` / `+62xxxxxxxx`).

