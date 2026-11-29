# TICKET_INTEGRATION_CHECK.md

Panduan pemeriksaan untuk agent AI: **apakah integrasi ticketing di FieldOps Inventory saat ini sudah memperbaiki 4 celah di bawah, atau belum.**

## Aturan kerja agent

- Tugas ini **hanya pemeriksaan**. Jangan ubah kode, kecuali diminta setelah laporan selesai.
- Setiap butir wajib punya **bukti**: path file + nomor baris, atau hasil `curl` nyata. Tanpa bukti, nilainya "Belum terverifikasi".
- Nilai tiap butir hanya salah satu: **SUDAH**, **SEBAGIAN**, **BELUM**, atau **TIDAK TERVERIFIKASI**.
- Jangan menebak. Kalau endpoint atau tabel tidak ditemukan, tulis apa adanya.
- Sesuaikan nama path/tabel dengan kode sebenarnya. Nama di dokumen ini adalah usulan kesepakatan, tidak harus persis sama.

## Konteks singkat

- Ada dua sisi: **aplikasi inventaris** (FieldOps, sisi ini) dan **aplikasi ticketing** (sisi lain, belum dibuat/belum diperiksa).
- Endpoint integrasi yang dibahas: `GET /api/tickets/stock` (daftar stok) dan `POST /api/tickets/consume` (potong stok dari tiket).
- Tabel log integrasi: `ticket_integration_logs`, dengan status seperti `CONSUME_SUCCESS`.

---

## Pemeriksaan 1: Penolakan `ticketId` ganda (idempotensi)

**Masalah awal:** kiriman yang diulang (retry, klik ganda, jaringan putus) bisa memotong stok dua kali untuk tiket yang sama.

**Perilaku yang diharapkan**

1. Sebelum memotong stok, sistem mengecek `ticket_integration_logs` untuk `ticketId` yang sama dengan status `CONSUME_SUCCESS`.
2. Jika sudah ada: **stok tidak dipotong lagi**, respons tetap sukses dengan tanda `duplicate: true`.
3. Pengecekan dan pemotongan berada dalam **satu transaksi database** (atau ada unique constraint), supaya dua permintaan serentak tidak lolos bersamaan.

**Cara memeriksa kode**

- [ ] Cari handler `/consume`. Apakah ada query ke `ticket_integration_logs` sebelum update stok?
- [ ] Apakah ada unique index/constraint pada kombinasi `ticketId` + status sukses?
- [ ] Apakah cek duplikat dan pemotongan stok dalam satu transaksi?

**Uji nyata** (ganti nilai sesuai data uji)

```bash
# Catat stok awal SKU uji dari /stock, lalu kirim dua kali dengan ticketId sama
curl -X POST http://localhost:PORT/api/tickets/consume \
  -H "Content-Type: application/json" -H "x-api-key: KUNCI_UJI" \
  -d '{"ticketId":"TKT-TEST-001","items":[{"sku":"SKU_UJI","qty":1}]}'

# Ulangi persis permintaan yang sama
curl -X POST ... (sama)

# Cek stok lagi, bandingkan
curl "http://localhost:PORT/api/tickets/stock?search=SKU_UJI" -H "x-api-key: KUNCI_UJI"
```

| Cek | Hasil yang benar | Hasil nyata |
|---|---|---|
| Panggilan pertama | sukses, stok berkurang 1 | |
| Panggilan kedua | sukses + `duplicate: true` | |
| Stok akhir | hanya berkurang 1 total | |
| Baris log | tidak ada baris sukses kedua (atau ditandai duplikat) | |

**Nilai:** ☐ SUDAH ☐ SEBAGIAN ☐ BELUM ☐ TIDAK TERVERIFIKASI
**Bukti:**

---

## Pemeriksaan 2: Kode galat yang bisa dibaca mesin

**Masalah awal:** semua kegagalan hanya berupa pesan teks, sehingga ticketing tidak bisa membedakan "coba lagi nanti" dari "perlu diperbaiki manusia".

**Perilaku yang diharapkan:** setiap galat membawa field `code` yang stabil, dengan status HTTP yang sesuai.

| `code` | Kondisi | Status HTTP yang wajar | Sifat |
|---|---|---|---|
| `OUT_OF_STOCK` | stok tidak cukup | 409 | perlu tindakan manusia |
| `SKU_NOT_FOUND` | SKU tidak ada | 404 | perlu perbaikan data |
| `DUPLICATE_TICKET` | (jika dipilih sebagai galat, bukan `duplicate: true`) | 409 | tidak perlu retry |
| `INVALID_KEY` | kunci API salah/tidak ada | 401 | perlu perbaikan konfigurasi |

Bentuk respons galat yang disarankan:

```json
{ "ok": false, "code": "OUT_OF_STOCK", "message": "Stok tidak cukup untuk SKU_UJI", "retryable": false }
```

**Cara memeriksa kode**

- [ ] Apakah ada daftar/enum kode galat di backend integrasi?
- [ ] Apakah semua `res.status(...).json(...)` di route `/api/tickets/*` menyertakan `code`?
- [ ] Apakah ada galat yang masih mengembalikan teks polos tanpa `code`?

**Uji nyata**

| Skenario | Cara memicu | `code` diharapkan | Hasil nyata |
|---|---|---|---|
| Stok kurang | `qty` lebih besar dari stok | `OUT_OF_STOCK` | |
| SKU salah | `sku` ngawur | `SKU_NOT_FOUND` | |
| Kunci salah | header kunci diganti | `INVALID_KEY` | |
| Tiket ganda | kirim ulang tiket sama | `duplicate: true` atau `DUPLICATE_TICKET` | |

**Nilai:** ☐ SUDAH ☐ SEBAGIAN ☐ BELUM ☐ TIDAK TERVERIFIKASI
**Bukti:**

---

## Pemeriksaan 3: Jenis barang (SN atau jumlah) di daftar stok

**Masalah awal:** ticketing tidak tahu apakah suatu barang berbasis nomor seri (kuantitas harus 1) atau stok jumlah, sehingga form tidak bisa mengunci jumlah otomatis.

**Perilaku yang diharapkan:** setiap item di `GET /api/tickets/stock` memuat field `tracking` dengan nilai `serial` atau `quantity`.

Kontrak item yang diusulkan:

```json
{
  "sku": "...",
  "name": "...",
  "unit": "...",
  "available": 0,
  "tracking": "serial | quantity",
  "stockStatus": "..."
}
```

Query yang harus didukung: `?search=` dan `?limit=`.

**Cara memeriksa kode**

- [ ] Apakah `/stock` mengembalikan semua field di atas?
- [ ] Dari mana `tracking` diturunkan (kolom produk, atau tipe stok yang diisi di form produk)? Apakah konsisten untuk semua produk?
- [ ] Apakah `/consume` menolak `qty` ≠ 1 untuk barang `serial`, atau meminta daftar SN?

**Uji nyata**

```bash
curl "http://localhost:PORT/api/tickets/stock?limit=5" -H "x-api-key: KUNCI_UJI"
curl "http://localhost:PORT/api/tickets/stock?search=modem" -H "x-api-key: KUNCI_UJI"
```

| Cek | Hasil yang benar | Hasil nyata |
|---|---|---|
| Field `tracking` ada di tiap item | ya, nilai `serial` atau `quantity` | |
| Contoh barang SN (mis. modem/router) | `serial` | |
| Contoh barang jumlah (mis. kabel/adaptor) | `quantity` | |
| `?limit=` | membatasi jumlah item | |
| `?search=` | memfilter nama/SKU | |
| Consume barang `serial` dengan `qty: 2` | ditolak dengan `code` yang jelas | |

**Nilai:** ☐ SUDAH ☐ SEBAGIAN ☐ BELUM ☐ TIDAK TERVERIFIKASI
**Bukti:**

---

## Pemeriksaan 4: Celah autentikasi "demo" (kecocokan hash sebagai kunci)

**Masalah awal:** ada bagian yang menerima **hash** (SHA-256) sebagai kunci, jadi siapa pun yang mengetahui hash-nya bisa lolos tanpa kunci asli. Rencana menyebut validasi hash SHA-256 tetapi tidak jelas apakah jalur "demo" ini dihapus.

**Perilaku yang diharapkan**

1. Jalur autentikasi demo yang mencocokkan hash sebagai kunci **sudah dihapus** (bukan hanya dinonaktifkan lewat komentar).
2. Kunci disimpan sebagai hash di server; yang dikirim klien adalah **kunci asli**, lalu server menghitung hash dan membandingkannya (disarankan perbandingan waktu-konstan).
3. Tidak ada kunci/hash bawaan yang tertanam di kode atau `.env.example` yang bisa dipakai di produksi.

**Cara memeriksa kode**

- [ ] Cari kata kunci: `demo`, `sha256`, `createHash`, `x-api-key`, `Authorization`, `timingSafeEqual` di route `/api/tickets/*` dan middleware-nya.
- [ ] Apakah ada cabang kode yang menerima nilai hash langsung sebagai kredensial?
- [ ] Apakah ada kunci/hash hardcoded?
- [ ] Apakah perbandingan memakai `crypto.timingSafeEqual` (atau setara)?

**Uji nyata**

| Skenario | Hasil yang benar | Hasil nyata |
|---|---|---|
| Tanpa kunci | 401 `INVALID_KEY` | |
| Kunci asli benar | 200 | |
| **Mengirim hash dari kunci asli sebagai kunci** | **401 `INVALID_KEY`** | |
| Kunci demo/bawaan (jika pernah ada) | 401 | |

Catatan: pengujian ketiga adalah yang terpenting. Jika hash diterima, celah masih terbuka.

**Nilai:** ☐ SUDAH ☐ SEBAGIAN ☐ BELUM ☐ TIDAK TERVERIFIKASI
**Bukti:**

---

## Ringkasan hasil (diisi agent)

| # | Pemeriksaan | Nilai | Catatan singkat |
|---|---|---|---|
| 1 | Penolakan `ticketId` ganda | | |
| 2 | Kode galat `code` | | |
| 3 | Jenis barang `tracking` | | |
| 4 | Autentikasi demo/hash | | |

**Temuan tambahan** (hal di luar 4 butir yang terlihat saat memeriksa):

-

## Langkah berikutnya (urutan kerja)

1. Perbaiki butir yang berstatus BELUM/SEBAGIAN di aplikasi inventaris sampai selesai.
2. Simpan satu contoh respons **asli** dari `/stock` dan `/consume` (sukses, duplikat, dan tiap galat) untuk dikirim ke sisi ticketing.
3. Sisi ticketing dibuat **berdasarkan respons asli tersebut**, bukan tebakan.
