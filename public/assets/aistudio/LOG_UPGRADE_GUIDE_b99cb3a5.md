# Perintah Agent: Lengkapi Log yang Sudah Ada (FieldOps Inventory)

## Masalah
Log saat ini hanya mencatat keberhasilan (berhasil tersambung, berhasil ubah data). Saat aplikasi lain mencari data dan hasilnya tidak keluar atau tidak terbaca, penyebabnya tidak bisa dilacak.

## Aturan kerja
1. Periksa dulu sistem log dan backend yang ada. Laporkan: di mana log ditulis dan disimpan, apa yang dicatat, endpoint mana yang dipakai untuk mencari/membaca data, dan sumber datanya. Tunggu persetujuan sebelum mengubah kode.
2. **Perluas log yang sudah ada.** Jangan membuat sistem log kedua.
3. Jangan ubah URL, parameter, format response, atau logika bisnis. Kalau menemukan bug, laporkan saja.

## Yang ditambahkan

### 1. Setiap request API
`requestId` (juga sebagai header `X-Request-Id`), waktu, klien, method, path, query, status, durasi.
Request yang ditolak, route tidak ditemukan, dan JSON rusak juga harus tercatat.

### 2. Setiap pencarian atau pembacaan data
- parameter yang diterima, termasuk yang tidak dikenali
- filter yang benar-benar dipakai setelah diproses
- sumber data (memori atau database)
- jumlah data di tiap tahap, misalnya `total=12 > kata kunci=3 > status=0`
- jumlah data dan nama field yang dikirim
- alasan jika hasil kosong

Jika penyaringan dilakukan dalam satu query database, catat query dan parameternya. Hitungan per tahap hanya dijalankan saat mode debug aktif.

### 3. Setiap kegagalan
Token atau hak akses ditolak, validasi gagal, koneksi database gagal, dan error tak tertangani. Sertakan pesan, stack, dan `requestId`.

### 4. Level log
- `INFO`: aktivitas normal
- `WARN`: hasil kosong, parameter tidak dikenali, akses ditolak
- `ERROR`: kegagalan server

Detail penelusuran hanya aktif lewat pengaturan `LOG_DEBUG=true`.

### 5. Keamanan dan penyimpanan
- Samarkan token, API key, cookie, dan password. Jangan catat body login.
- Log hanya bisa dilihat role admin dan developer, dicek di backend.
- Simpan 14 hari dengan batas ukuran, lalu hapus otomatis.
- Gagal menulis log tidak boleh menggagalkan request.

### 6. Tampilan
Di tampilan log yang ada, tambahkan filter level, path, tanggal, dan `requestId`, detail per request, serta ekspor JSON. Jika belum ada tampilan log, laporkan dulu dan usulkan letaknya.

## Uji sebelum selesai
- [ ] Pencarian berhasil: tercatat parameter dan jumlah hasil
- [ ] Pencarian kosong: tercatat alasan atau tahap yang membuatnya 0
- [ ] Nama parameter salah: muncul sebagai `WARN`
- [ ] Token salah: tercatat 401/403
- [ ] Database mati: tercatat `ERROR`
- [ ] Tidak ada token atau password asli di log
- [ ] Log aktivitas lama tetap berfungsi

## Laporan akhir
Sebutkan file yang diubah, contoh baris log untuk tiap kasus uji, dan hal yang belum bisa dikerjakan.
