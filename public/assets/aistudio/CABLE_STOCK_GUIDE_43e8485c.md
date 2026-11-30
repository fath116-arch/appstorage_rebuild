# CABLE_STOCK_GUIDE.md

Panduan untuk agent AI: fitur **stok kabel per roll/box + total meter** dan **integrasi pemakaian kabel dari web ticket** di FieldOps Inventory.

> Baca seluruh dokumen sebelum mengubah kode. Jangan mengubah fitur lain di luar cakupan ini. Pertahankan arsitektur frontend/backend terpisah, abstraksi database (agar mudah ganti dari MariaDB), dan sistem role yang ada.

---

## 1. Latar belakang masalah

- Satu roll/box kabel di kantor bisa berisi 1000 meter.
- Jika stok hanya dicatat dalam meter total: sulit memantau berapa roll yang utuh.
- Jika stok hanya dicatat dalam jumlah box: roll yang sudah dibuka dan masih ada sisanya tidak terhitung, atau pemakaian sebagian tidak tercatat.

**Solusi:** catat setiap roll sebagai Item dengan `sisa_meter` sendiri. Stok ditampilkan sebagai jumlah roll (utuh/terbuka) **dan** total meter.

---

## 2. Aturan bisnis

1. Produk kabel memiliki tipe stok **"roll berukuran"** (meter). Hanya produk bertipe ini yang memakai logika di dokumen ini. Produk lain tidak boleh terpengaruh.
2. Setiap roll adalah satu Item dengan ID sendiri (contoh: `CAT6-0001`), `panjang_awal`, dan `sisa_meter`.
3. Status roll:
   - `UTUH`: `sisa_meter == panjang_awal`
   - `TERBUKA`: `0 < sisa_meter < panjang_awal`
   - `HABIS`: `sisa_meter == 0` (keluar dari hitungan stok roll, tetap tersimpan sebagai riwayat)
4. **Total meter** selalu dihitung dari `SUM(sisa_meter)` semua roll berstatus UTUH dan TERBUKA. Jangan menghitung dari jumlah roll × panjang standar.
5. Tampilan stok per jenis kabel menampilkan tiga angka: roll utuh, roll terbuka, total meter.
   Contoh: `Cat6: 3 roll utuh + 2 roll terbuka (340 m, 120 m) = 3.460 m`.
6. **Pengguna tidak memilih roll.** Sistem memotong otomatis (lihat bagian 4).
7. Setiap transaksi mencatat akun pengguna yang melakukannya. Admin gudang, admin, dan developer boleh membuatkan transaksi atas nama teknisi.

---

## 3. Perubahan skema database

Gunakan lapisan repository/abstraksi yang sudah ada. Jangan menulis SQL khusus MariaDB di luar lapisan itu. Nama kolom di bawah bersifat saran, sesuaikan dengan konvensi skema saat ini.

### 3.1 Tabel `product_types` (atau tabel Tipe yang sudah ada)

Tambah kolom:

| Kolom | Tipe | Keterangan |
|---|---|---|
| `stock_mode` | enum/varchar | `UNIT`, `ROLL_METER`, dst. (jika sudah ada kolom tipe stok, tambahkan nilai `ROLL_METER`) |
| `roll_length_default` | decimal(10,2) NULL | panjang per roll (meter); wajib jika `stock_mode = ROLL_METER` |

### 3.2 Tabel `items` (atau tabel Item yang sudah ada)

Tambah kolom (NULL untuk produk non-kabel):

| Kolom | Tipe | Keterangan |
|---|---|---|
| `length_initial` | decimal(10,2) NULL | `panjang_awal` roll |
| `length_remaining` | decimal(10,2) NULL | `sisa_meter` |
| `roll_status` | varchar | `UTUH` / `TERBUKA` / `HABIS` |
| `opened_at` | datetime NULL | waktu pertama kali dipotong |

Index yang disarankan: `(product_type_id, roll_status)` dan `(product_type_id, length_remaining)`.

### 3.3 Tabel baru `cable_usage_entries`

Satu baris per potongan dari satu roll (satu transaksi bisa menghasilkan lebih dari satu baris).

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | PK | |
| `transaction_id` | FK | transaksi induk di log transaksi |
| `item_id` | FK | roll yang dipotong |
| `meters` | decimal(10,2) | meter yang diambil dari roll ini (positif = keluar, negatif = pengembalian/koreksi) |
| `created_at` | datetime | |

### 3.4 Tabel `transactions` (yang sudah ada)

Tambah kolom:

| Kolom | Tipe | Keterangan |
|---|---|---|
| `source` | varchar | `MANUAL`, `REQUEST_TEKNISI`, `TICKET`, `KOREKSI` |
| `external_ref` | varchar NULL | nomor ticket (untuk `source = TICKET`) |
| `on_behalf_of_user_id` | FK NULL | jika dibuatkan atas nama orang lain |
| `status` | varchar | `AKTIF` / `DIBATALKAN` |

Tambah **unique index** `(source, external_ref, product_type_id)` agar satu ticket + jenis kabel tidak tercatat ganda.

---

## 4. Logika pemotongan (inti fitur)

Fungsi: `consumeCable(productTypeId, meters, userId, source, externalRef)`

Jalankan **di dalam satu transaksi database** (atomic) dengan row lock pada roll terkait.

1. Validasi `meters > 0`.
2. Ambil roll berstatus `TERBUKA` untuk tipe tersebut, urutkan `length_remaining` **ascending** (sisa terkecil dulu).
3. Lalu ambil roll berstatus `UTUH`, urutkan berdasarkan tanggal masuk (paling lama dulu / FIFO).
4. Loop `remaining_need = meters`:
   - `take = min(remaining_need, roll.length_remaining)`
   - kurangi `roll.length_remaining` sebesar `take`
   - buat baris `cable_usage_entries` (`item_id`, `meters = take`)
   - update status: `0` jadi `HABIS`; kurang dari `length_initial` jadi `TERBUKA` (isi `opened_at` bila baru dibuka)
   - `remaining_need -= take`; berhenti jika `remaining_need == 0`
5. Jika roll habis tetapi `remaining_need > 0` (**stok tidak cukup**):
   - **Jangan menolak dan jangan membuang data.** Pemakaian di lapangan sudah terjadi.
   - Catat transaksi tetap `AKTIF` dengan flag `stok_minus = true` dan simpan selisihnya (`deficit_meters`).
   - Picu WA Alert ke admin gudang/penerima alert (memakai mekanisme WA Alert yang ada, dengan batas kirim per 15 menit).
   - Tampilkan peringatan "perlu koreksi stok" di dashboard.
6. Catat transaksi di log aktivitas dengan pengguna, sumber, dan ringkasan roll yang terpengaruh.

### Pembatalan / pengembalian

Fungsi: `revertCableUsage(transactionId)`

- Ambil semua `cable_usage_entries` milik transaksi tersebut.
- Tambahkan kembali `meters` ke `length_remaining` masing-masing roll (jangan melebihi `length_initial`).
- Perbarui status roll (HABIS jadi TERBUKA, atau TERBUKA jadi UTUH).
- Ubah status transaksi menjadi `DIBATALKAN`. Jangan hapus baris (riwayat harus tetap utuh).
- Jika transaksi memiliki `deficit_meters`, bagian itu tidak dikembalikan ke roll mana pun.

### Koreksi sisa

Fungsi: `adjustRollRemaining(itemId, newRemaining, reason, userId)`

- Hanya role `admin gudang`, `admin`, `developer`.
- Wajib mengisi alasan. Catat sebagai transaksi `source = KOREKSI` dengan selisih meter.
- Teknisi tidak boleh melakukan koreksi.

---

## 5. Barang masuk (tambah roll)

Di form Barang Masuk untuk produk `ROLL_METER`:

- Input: **jumlah roll** (bisa 2–9 dan seterusnya, pastikan kolom angka tidak terkunci).
- Kolom `panjang per roll` terisi default dari `roll_length_default`, tetapi **boleh diubah per transaksi** (untuk roll tidak standar: 305 m, 500 m, dst.).
- Sistem membuat N Item roll, masing-masing dengan `length_initial = length_remaining = panjang`, status `UTUH`.
- ID roll dibuat otomatis mengikuti aturan ID yang diatur di produk (atau dapat dipindai/di-input manual bila roll punya nomor seri pabrik).
- Mengubah `roll_length_default` di setting produk **hanya berlaku untuk roll baru**. Roll yang sudah ada tidak berubah.

---

## 6. Tampilan (frontend)

### Katalog / daftar stok produk kabel
Tampilkan per jenis kabel:
- Roll utuh: `N`
- Roll terbuka: `M` (daftar sisa tiap roll saat diklik)
- **Total meter:** `SUM(length_remaining)`

### Form produk (Buat/Edit Produk)
- Pilihan tipe stok menyertakan **"Roll (meter)"**.
- Jika dipilih, tampil kolom **Panjang per roll (m)** (wajib).

### Detail roll
- Tampilkan: ID, panjang awal, sisa, status, riwayat potongan (dari `cable_usage_entries`).
- Teknisi hanya bisa melihat (read-only). Tombol koreksi hanya untuk role yang diizinkan.

### Form Barang Keluar (manual)
- Untuk produk `ROLL_METER`: input **meter** (bukan memilih roll), yang memanggil `consumeCable`.

### WA Alert
- Ambang batas untuk kabel dalam **meter total** (bukan jumlah roll).
- Tetap mengikuti prioritas ambang: tipe > produk > global.

---

## 7. Integrasi web ticket

Web ticket **tidak perlu mengetahui roll**. Ticket hanya mengirim jenis kabel dan jumlah meter.

### 7.1 Endpoint

`POST /api/integrasi/ticket/pemakaian-kabel`

Header: `X-API-Key: <kunci khusus integrasi>` (terpisah dari login pengguna; simpan di konfigurasi server, jangan di kode).

Body:

```json
{
  "ticket_id": "TKT-2026-001234",
  "jenis_kabel": "CAT6",
  "meter": 85.5,
  "user": "username_teknisi"
}
```

Respons sukses (contoh):

```json
{
  "status": "ok",
  "transaction_id": 4821,
  "meters_recorded": 85.5,
  "stok_minus": false,
  "sisa_total_meter": 3374.5
}
```

### 7.2 Aturan endpoint

- **Idempotent:** kombinasi `ticket_id` + `jenis_kabel` hanya boleh tercatat satu kali. Pengiriman ulang dengan meter berbeda berarti **update**: batalkan transaksi lama (`revertCableUsage`) lalu catat yang baru, dalam satu transaksi database.
- `DELETE /api/integrasi/ticket/pemakaian-kabel/{ticket_id}?jenis_kabel=...` (atau `PATCH` status batal) untuk pembatalan ticket, memanggil `revertCableUsage`.
- `GET /api/integrasi/ticket/jenis-kabel` mengembalikan daftar jenis kabel (kode + nama) agar web ticket memakai **pilihan dropdown**, bukan ketik bebas.
- `user` harus cocok dengan akun yang ada. Jika tidak ditemukan, tolak dengan `400` dan pesan jelas.
- Validasi: `meter > 0`, `jenis_kabel` harus produk bertipe `ROLL_METER`, batas maksimum wajar (misalnya <= panjang_per_roll).
- Stok tidak cukup: tetap diterima (lihat bagian 4, langkah 5), respons memuat `stok_minus: true`.
- Semua panggilan dicatat di log aktivitas dengan `source = TICKET` dan `external_ref = ticket_id`.
- Terapkan rate limiting dasar pada endpoint integrasi.

---

## 8. Keamanan & hak akses

| Aksi | Teknisi | Admin gudang | Admin | Developer |
|---|---|---|---|---|
| Lihat stok & detail roll | ya | ya | ya | ya |
| Barang masuk (tambah roll) | tidak | ya | ya | ya |
| Barang keluar manual (meter) | via request | ya | ya | ya |
| Koreksi sisa roll | tidak | ya | ya | ya |
| Atur panjang per roll di produk | tidak | ya | ya | ya |
| Kelola API key integrasi | tidak | tidak | ya | ya |

- Aksi sensitif (koreksi sisa, pembatalan massal) memakai konfirmasi bertingkat sesuai pola approve yang sudah ada di FieldOps.
- Konfigurasi token/API key tidak boleh terlihat oleh admin gudang.

---

## 9. Migrasi data

- Produk kabel yang sudah ada (dicatat per unit atau per meter total) perlu dimigrasi:
  1. Tampilkan layar migrasi sekali jalan untuk admin: untuk tiap produk kabel, admin memasukkan daftar roll (panjang awal dan sisa saat ini).
  2. Jangan menghapus data lama sebelum migrasi dikonfirmasi.
- Buat migrasi database yang bisa di-rollback.
- Aturan data yang dihapus permanen (disimpan 2 minggu di server) tetap berlaku untuk roll dan transaksi.

---

## 10. Pengujian wajib

Tulis tes otomatis (unit + integrasi) untuk:

1. Potong 80 m dari satu roll utuh 1000 m: sisa 920, status TERBUKA.
2. Potong 80 m saat roll terbuka bersisa 50 m + ada roll utuh: roll terbuka jadi 0 (HABIS), roll utuh dipotong 30 m, ada 2 baris `cable_usage_entries`.
3. Prioritas roll terbuka dengan sisa terkecil dipotong lebih dulu.
4. Stok tidak cukup: transaksi tetap tercatat, `stok_minus = true`, `deficit_meters` benar, WA Alert terpicu (dengan pembatasan 15 menit).
5. `revertCableUsage` mengembalikan meter ke roll yang benar dan memperbarui status (termasuk HABIS jadi TERBUKA).
6. Idempotensi ticket: kirim dua kali `ticket_id` yang sama tidak menggandakan pemakaian; kirim dengan meter berbeda memperbarui.
7. Dua permintaan bersamaan ke roll yang sama tidak membuat `length_remaining` negatif (uji concurrency).
8. Total meter = `SUM(length_remaining)` setelah serangkaian operasi acak.
9. Hak akses: teknisi tidak bisa koreksi sisa; API key salah ditolak (`401`).
10. Ubah `roll_length_default` tidak mengubah roll lama.
11. Desimal: pemakaian 0,5 m dan 85,5 m dihitung benar tanpa kesalahan pembulatan (gunakan tipe decimal, bukan float).

---

## 11. Urutan pengerjaan yang disarankan

1. Migrasi skema (bagian 3) + abstraksi repository.
2. Fungsi inti `consumeCable`, `revertCableUsage`, `adjustRollRemaining` + tes (bagian 4 dan 10).
3. Form produk (tipe stok Roll + panjang per roll) dan Barang Masuk (bagian 5).
4. Tampilan stok di Katalog, detail roll, dan Barang Keluar (bagian 6).
5. Ambang WA Alert dalam meter (bagian 6).
6. Endpoint integrasi ticket + API key (bagian 7 dan 8).
7. Layar migrasi data lama (bagian 9).
8. Jalankan seluruh tes dan perbarui dokumentasi program.

## 12. Batasan

- Jangan mengubah mekanisme login, enkripsi, atau fitur label/QR di luar yang diperlukan.
- Jangan memakai `float` untuk meter. Gunakan decimal.
- Jangan menghapus riwayat transaksi saat pembatalan; ubah statusnya saja.
- Jika ada bagian panduan yang bertentangan dengan kode saat ini, hentikan dan laporkan, jangan menebak.
