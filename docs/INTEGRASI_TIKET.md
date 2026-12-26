# Panduan Integrasi Tiket & REST API Eksternal — FieldOps IT (v1.5.0)

Dokumen ini ditujukan bagi tim pengembang dan administrator IT untuk menghubungkan aplikasi helpdesk, ticketing, atau portal web internal (seperti **Jira Service Management**, **Zendesk**, **GLPI**, **ServiceNow**, **Laravel/PHP**, **Node.js**, maupun skrip Python) ke **FieldOps IT**.

Melalui gateway `/api/tickets/*` dan rute `/api/integrasi/ticket/*`, aplikasi eksternal dapat:
1. **Mengecek daftar SKU, sisa stok seluruh mode (barang standar `serial` / `quantity` maupun kabel `roll_meter`), ringkasan roll kabel (`cableSummary`), dan (opsional) daftar Serial Number fisik aktif secara real-time** (`GET /api/tickets/stock?includeSn=true`, `GET /api/integrasi/ticket/stock`, & `GET /api/integrasi/ticket/jenis-kabel`).
2. **Memotong stok gudang secara atomik dan idempoten saat tiket ditutup / diselesaikan teknisi** (`POST /api/tickets/consume`), mendukung item `serial` (SN wajib), `quantity`, maupun kabel **`roll_meter`** (potong meter desimal secara FIFO dari roll terbuka lalu roll utuh).
3. **Mencatat & memperbarui pemakaian kabel khusus tiket secara idempoten / upsert** (`POST /api/integrasi/ticket/pemakaian-kabel`) dengan pemotongan ulang otomatis bila nilai `meter` berubah.
4. **Mengembalikan / membatalkan pemakaian stok tiket secara atomik ke box atau roll asal** (`POST /api/tickets/refund` & `DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id`), otomatis memulihkan roll kabel asal (`HABIS → TERBUKA → UTUH`) tanpa menghapus catatan ledger.

---

## 1. Persiapan & Pembuatan API Key di FieldOps IT

1. Masuk ke aplikasi **FieldOps IT** menggunakan akun yang memiliki akses **Integrasi Tiket Eksternal** (`developer` atau `admin`).
2. Buka menu **Settings → Ticket Integration** (`TicketIntegrationHub`).
3. Pilih tab **API Keys**, lalu klik **Buat API Key Baru**.
4. Isi:
   - **Nama Aplikasi / Kunci**: misalnya `Portal Ticketing NOC` atau `Jira Production Webhook`.
   - **Target Sistem**: misalnya `Jira Service Management`, `Zendesk IT Helpdesk`, `GLPI IT Support`, atau `Custom Script / Web`.
   - **Masa Berlaku Token**: `Tanpa Batas Waktu`, `30 / 90 / 180 / 365 Hari`, atau pilih tanggal kedaluwarsa kustom (`expiresAt`).
   - **Rate Limit (Req / Menit)**: batas permintaan per menit per API Key (`1` s/d `5000`, default `60`).
   - **Izin Endpoint API Key**:
     - `tickets.consume`: mengizinkan pemotongan stok (`POST /api/tickets/consume`).
     - `tickets.refund`: mengizinkan pengembalian / pembatalan stok tiket (`POST /api/tickets/refund`).
     - `inventory.read`: mengizinkan pembacaan daftar stok (`GET /api/tickets/stock`).
5. Klik **Buat Kunci Sekarang**, lalu **segera salin token `fops_...`** yang muncul pada banner hijau.
   > **Keamanan Token**: Server FieldOps IT hanya menyimpan hash **SHA-256** (`api_keys.api_key_hash`). Token mentah tidak pernah disimpan dan tidak dapat ditampilkan kembali setelah banner ditutup.

### Kontrol Siklus Hidup & Pembatasan Laju API Key
- **Nonaktifkan Sementara / Aktifkan Kembali**: Klik status **`AKTIF`** / **`NONAKTIF`** pada tabel API Keys (`PATCH /api/tickets/keys/:id`). Saat nonaktif atau melewati `expires_at`, seluruh panggilan langsung ditolak (`HTTP 401`) dan dicatat ke log sebagai `AUTH_FAILED`.
- **Ubah Rate Limit & Kedaluwarsa**: Klik tombol edit (ikon pensil) pada baris API Key untuk memperbarui `rateLimitPerMin` dan `expiresAt` tanpa mengganti token.
- **Rate Limiting (`HTTP 429`)**: Server melacak panggilan dalam jendela geser 60 detik per API Key dan mengembalikan header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, serta `Retry-After` (detik) bila batas terlampaui (`RATE_LIMITED`).
- **Hapus Permanen**: Klik ikon tempat sampah dan konfirmasi penghapusan (`DELETE /api/tickets/keys/:id`).

---

## 2. Otentikasi & Header HTTP

Kirimkan API Key Anda pada salah satu header berikut (wajib dilakukan dari **backend/server** aplikasi eksternal Anda, jangan di kode browser publik):

- `X-API-Key: fops_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
- **atau** `Authorization: Bearer fops_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

Sertakan `Content-Type: application/json` untuk request `POST`.

---

## 3. Spesifikasi Endpoint API Eksternal

Ganti `<BASE_URL>` dengan alamat server FieldOps IT Anda (misal `http://192.168.1.50:3000` di LAN atau domain Cloudflare Tunnel `https://inventory.perusahaan-anda.com`).

### A. Cek Sisa Stok, Daftar SKU, & Serial Number Opsional (`GET /api/tickets/stock` & `GET /api/integrasi/ticket/stock`)
- **Izin Wajib**: `inventory.read`
- **Query Parameters (Opsional)**:
  - `search` *(string, alias: `q`)*: Pencarian bebas multi-token (dipisah spasi, `/`, `,`, `|`, `-`) sehingga kueri seperti `modem/zte` cocok lintas `sku`, `PROD-<id>`, `nama_produk` / `name`, `kategori`, `catatan` produk, kode `boxKode`, maupun Serial Number aktif (`kode_id`).
  - `sku` *(string)*: Filter presisi terhadap `prefix_id`, `PROD-<id>`, ID produk, `nama_produk`, atau SN aktif (case-insensitive).
  - `tracking` *(string, alias: `modeStok`, `mode_stok`, `mode`)*: Filter mode stok — mendukung `all` *(default)*, `standard` *(gabungan `serial` + `quantity`)*, `serial` / `per_id` / `sn`, `quantity` / `qty` / `jumlah`, atau `roll_meter` / `roll` / `kabel` (mendukung multi-nilai dipisah koma).
  - `jenisId` *(number, alias: `jenis_id`, `kategoriId`)* & `kategori` / `kategoriBarang`: Filter produk per kategori atau jenis barang (`Alat` / `Barang Habis Pakai`).
  - `stockStatus` *(string, alias: `status`)* & `inStockOnly` *(boolean `true` | `1`, alias: `onlyAvailable`)*: Menyaring produk berdasarkan status stok (`aman`, `menipis`, `habis`) atau hanya item dengan sisa stok `> 0`.
  - `includeSn` *(boolean `true` | `1`, default `false`)*: Bila diaktifkan, menyertakan daftar Serial Number fisik aktif non-`Rusak` (`availableSerialNumbers` + `availableSerialNumbersTotal`) per produk.
  - `snLimit` *(number, default `100`, maks `500`)*: Batas jumlah Serial Number per produk yang dikembalikan saat `includeSn=true`.
  - `limit` *(number | `"all"`, default `200`, maks `1000`)*: Jumlah data per respons (`limit=all` atau `limit=0` mengembalikan hingga `1000` produk sekaligus).
  - `offset` *(number, default `0`)*: Posisi awal paginasi (`hasMore: true` bila masih ada halaman berikutnya).

#### Contoh Respons `200 OK` (dengan `?search=modem/zte&includeSn=true`)
```json
{
  "ok": true,
  "total": 1,
  "limit": 200,
  "offset": 0,
  "hasMore": false,
  "includeSn": true,
  "items": [
    {
      "sku": "ONT-ZTE",
      "produkId": 1,
      "name": "ONT Dual Band ZTE F670L",
      "produkNama": "ONT Dual Band ZTE F670L",
      "kategoriNama": "Modem / ONT",
      "kategoriBarang": "Barang Habis Pakai",
      "unit": "unit",
      "tracking": "serial",
      "modeStok": "per_id",
      "prefixId": "ONT-ZTE",
      "available": 14,
      "reserved": 0,
      "damaged": 1,
      "stockStatus": "aman",
      "boxes": [
        { "boxKode": "BOX-A-01", "available": 14, "jumlah": 14 }
      ],
      "availableSerialNumbers": [
        { "kodeId": "ZTEGD1234567", "boxKode": "BOX-A-01", "kondisi": "Baru" }
      ],
      "availableSerialNumbersTotal": 14
    }
  ]
}
```

---

### B. Potong Stok Otomatis & Idempoten dari Tiket (`POST /api/tickets/consume`)
- **Izin Wajib**: `tickets.consume`
- **Request Body (`application/json`)**:

| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `ticketId` | `string` | Ya | Nomor/ID tiket unik dari aplikasi eksternal (contoh: `TCK-2026-9480`). Digunakan sebagai kunci idempotensi (`ticket_consumptions` & `ticket_idempotency`) serta `reference_number`. |
| `ticketTitle` | `string` | Ya | Judul atau ringkasan pekerjaan tiket. Dicatat ke catatan mutasi transaksi. |
| `systemName` | `string` | Tidak | Nama sistem sumber (bila kosong otomatis memakai `system_name` pada API Key). |
| `technicianName` | `string` | Tidak | Nama teknisi lapangan pelaksana (default: `"Teknisi Lapangan Tiket"`). |
| `boxKode` | `string` | Tidak | Kode Storage Box default (contoh: `"BOX-A-01"`) bila seluruh item berasal dari box tersebut. |
| `items` | `Array<{ sku, quantity, boxKode? }>` | Ya | Daftar barang yang dipakai (minimal 1 item). Field `kode_id` diterima sebagai alias `sku`, `qty` diterima sebagai alias `quantity` (bilangan bulat `>= 1`), dan `boxKode` / `boxId` per item memprioritaskan box tersebut. |

#### Aturan Resolusi `sku`, Serial Number Wajib, `boxKode`, & Idempotensi
1. **Idempotent Replay (`ticketId`)**: Jika `ticketId` sudah pernah berhasil dipotong sebelumnya (tercatat di `ticket_consumptions` maupun `ticket_idempotency`), server langsung mengembalikan `HTTP 200 OK` dengan `ok: true` dan `duplicate: true` **tanpa memotong stok kedua kali**, serta mencatat event `CONSUME_IDEMPOTENT`.
2. **Serial Number Fisik (`item.kode_id`)**: Jika `sku` cocok persis dengan `kode_id` unit ber-SN (misal `ZTEGD1234567`), unit tersebut langsung dikeluarkan (`status = 'keluar'`). **Wajib `quantity = 1`** (`SERIAL_QUANTITY_INVALID` bila `!== 1`), berstatus `'aktif'`, bukan `'Rusak'`, dan berada di `boxKode` yang diminta (jika diisi).
3. **Produk (`prefix_id` → `PROD-<id>` → `produk.nama`)**:
   - Pada produk **`tracking: "serial"` (`mode_stok = 'per_id'`)**, sistem eksternal **WAJIB** mengirimkan `kode_id` Serial Number fisik pada `sku`. Mengirimkan SKU produk generik pada item `serial` langsung ditolak dengan **`HTTP 400 SERIAL_REQUIRED`**.
   - Pada produk **`tracking: "quantity"` (`mode_stok = 'jumlah'`)**, memotong stok bebas (`jumlah - reserved_qty > 0`) dari `boxKode` yang diminta (atau otomatis lintas box bila kosong).
   - Pada produk **`tracking: "roll_meter"` (`mode_stok = 'roll_meter'`)**, `quantity` menerima panjang meter desimal (`> 0`, presisi 2 desimal), dipotong otomatis FIFO dari roll `TERBUKA` paling sedikit tersisa lalu roll `UTUH` terlama. Bila sisa total meter di gudang kurang, transaksi tetap tercatat (`stokMinus: true`, `deficitMeters`) serta memicu notifikasi WhatsApp & peringatan defisit di Dashboard.
4. Seluruh item divalidasi 2-fase sebelum mutasi dan dieksekusi dalam **1 transaksi database atomik** (gagal 1 item = rollback penuh).

#### Contoh Respons `200 OK`
```json
{
  "ok": true,
  "duplicate": false,
  "message": "Pemotongan stok otomatis untuk tiket \"TCK-2026-9480\" berhasil diproses.",
  "ticketId": "TCK-2026-9480",
  "ticketTitle": "Penggantian ONT Pelanggan NOC",
  "systemName": "Portal Ticketing NOC",
  "technicianName": "Budi Santoso",
  "source": "WEBHOOK",
  "activityIds": ["AKT-20261129-0014"],
  "processedItems": [
    {
      "sku": "ZTEGD1234567",
      "name": "ONT Dual Band - ZTE F670L",
      "deductedQty": 1,
      "remainingQty": 13,
      "unit": "unit",
      "boxKode": "BOX-A-01",
      "itemCodes": ["ZTEGD1234567"],
      "status": "NORMAL"
    }
  ],
  "lowStockAlerts": []
}
```
> Saat request ulang dengan `ticketId` yang sama dikirim, respons tetap `200 OK` dengan `"ok": true` dan `"duplicate": true`.

---

### C. Pengembalian / Pembatalan Stok Tiket (`POST /api/tickets/refund`)
- **Izin Wajib**: `tickets.refund`
- **Request Body (`application/json`)**:

| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `ticketId` | `string` | Ya | Nomor tiket yang dibatalkan / dikembalikan stoknya. Dijaga idempoten per operasi `REFUND`. |
| `reason` | `string` | Tidak | Alasan pengembalian stok (fallback: `ticketTitle` atau pesan default). |
| `systemName` | `string` | Tidak | Nama sistem sumber. |
| `technicianName` | `string` | Tidak | Nama teknisi pengembali barang. |
| `boxKode` | `string` | Tidak | Kode Storage Box tujuan default (jika kosong, mengacu pada box transaksi asal atau box aktif default). |
| `items` | `Array<{ sku, quantity, boxKode?, condition? }>` | Ya | Daftar barang dikembalikan. Nilai `condition` yang valid: `'Baru'`, `'Baik'` *(default)*, `'Perlu Perbaikan'`, atau `'Rusak'`. |

> **Catatan Refund Unit `serial` (SN) & `roll_meter`**:
> - Untuk unit **`serial`**, kirim `sku` berupa kode SN fisik (`ZTEGD1234567`, `quantity: 1`) atau gunakan SKU varian yang sama dengan transaksi `CONSUME` asal untuk memulihkan SN otomatis.
> - Untuk kabel **`roll_meter`**, server secara otomatis memulihkan meter dari catatan `cable_usage_entries` ke **roll asal** (`HABIS → TERBUKA → UTUH`) dan menandai transaksi asal `tx_status = 'DIBATALKAN'` saat seluruh meter transaksi tersebut dikembalikan.

#### Contoh Respons `200 OK`
```json
{
  "ok": true,
  "duplicate": false,
  "message": "Pengembalian stok otomatis untuk tiket \"TCK-2026-9480\" berhasil diproses.",
  "ticketId": "TCK-2026-9480",
  "reason": "Tiket dibatalkan oleh pelanggan",
  "systemName": "Portal Ticketing NOC",
  "technicianName": "Budi Santoso",
  "source": "WEBHOOK",
  "activityIds": ["AKT-20261129-0018"],
  "refundedItems": [
    {
      "sku": "ZTEGD1234567",
      "name": "ONT Dual Band - ZTE F670L",
      "refundedQty": 1,
      "remainingQty": 14,
      "unit": "unit",
      "boxKode": "BOX-A-01",
      "condition": "Baik",
      "itemCodes": ["ZTEGD1234567"]
    }
  ]
}
```

---

### D. Endpoint Integrasi Terpadu & Pemakaian Kabel (`/api/integrasi/ticket/*`)

Rute ini mendukung pembacaan **seluruh barang standar (`serial`/`quantity`) maupun kabel `roll_meter`** serta pelaporan pemakaian kabel per tiket (`ticket_id`, `jenis_kabel`, `meter`, `user`), menggunakan API Key yang sama (`X-API-Key` / `Authorization: Bearer`):

1. **`GET /api/integrasi/ticket/stock`** *(alias: `/barang`, `/produk` · Scope: `inventory.read`)*
   - Mengembalikan `{ ok: true, total, limit, offset, hasMore, items: [...] }` untuk seluruh produk aktif baik standar (`per_id`/`serial` dan `jumlah`/`quantity`) maupun kabel `roll_meter`. Mendukung seluruh filter `GET /api/tickets/stock` (`search`, `sku`, `tracking`/`mode_stok`, `jenisId`, `inStockOnly`, `includeSn`, `limit`, `offset`).
   - **Produk `Auto Generate SN` (`sumber_id = 'otomatis'`)**: Sejak penyederhanaan mode SN (`24_v151_simplify_sn_modes.sql`), produk ini dilaporkan dengan **`tracking: 'quantity'`** dan ikut terjaring oleh filter `?tracking=quantity` agar aplikasi eksternal dapat langsung memilih produk berdasarkan jumlah stok; pada `POST /consume` dan `POST /refund`, pencocokan kode produk mendukung `TRIM(UPPER(...))` serta ID numerik produk.
2. **`GET /api/integrasi/ticket/jenis-kabel`** *(Scope: `inventory.read`)*
   - Secara default mengembalikan `{ ok: true, items: [...] }` berisi seluruh produk kabel `mode_stok = 'roll_meter'` lengkap dengan `produk_id`, `kode`, `nama`, `roll_length_default`, `total_meter`, `roll_utuh`, `roll_terbuka`, `roll_habis`, dan `open_rolls`.
   - Mendukung parameter opsional `?include_all=true` atau `?mode_stok=standard|per_id|jumlah|all` bila aplikasi eksternal ingin membaca barang standar melalui endpoint ini.
3. **`POST /api/integrasi/ticket/pemakaian-kabel`** *(Scope: `tickets.consume`)*
   - Body: `{ "ticket_id": "TCK-9910", "jenis_kabel": "CBL-DC2C", "meter": 85.5, "user": "teknisi1", "catatan": "Opsional" }`. (`jenis_kabel` menerima `prefix_id`, `PROD-<id>`, atau `produk.nama`).
   - **Aktor = aplikasi pemanggil.** Untuk seluruh request API yang terautentikasi API Key, field aktor pada log integrasi mencatat **Nama Aplikasi / Kunci** dari API Key (mis. "Aplikasi Tiket"), bukan akun FieldOps yang sedang login atau membuat key. Field `user` adalah **label pengguna asli** dari aplikasi eksternal (wajib, maks. 128 karakter) dan **tidak divalidasi ke tabel `users`**, sehingga tidak perlu membuat akun di FieldOps. Pada pemakaian kabel, label ini tersimpan di `recipient_destination`, `recorded_by_nama` (`<nama API Key> -> <user>`), dan `technician_name` pada log integrasi. Aktivitas pengelolaan API Key dari menu FieldOps tetap mencatat akun yang melakukan aksi. `user` kosong mengembalikan `HTTP 400 VALIDATION_ERROR`.
   - Jika `(ticket_id, jenis_kabel)` sudah aktif dengan **meter sama** → mengembalikan `HTTP 200` `{ ok: true, idempotent: true, duplicate: true, updated: false }` tanpa memotong ulang.
   - Jika `(ticket_id, jenis_kabel)` sudah aktif dengan **meter berbeda** → server membatalkan potongan lama ke roll asal (`tx_status = 'DIBATALKAN'`) dan memotong ulang sesuai meter baru secara atomik, mengembalikan `HTTP 200` `{ ok: true, updated: true }`.
   - Pemakaian baru mengembalikan `HTTP 201` dengan rincian `deductions`, `stok_minus`, `deficit_meters`, dan `summary_after`.
4. **`DELETE /api/integrasi/ticket/pemakaian-kabel/:ticket_id`** *(Scope: `tickets.refund` atau `tickets.consume`)*
   - Opsional query `?jenis_kabel=...`. Membatalkan pemakaian kabel aktif untuk tiket tersebut, mengembalikan meter ke roll asal (`HABIS → TERBUKA → UTUH`), menandai `tx_status = 'DIBATALKAN'` tanpa menghapus baris transaksi, dan mengembalikan `reverted_count` + `reverted_transactions` (`404 NOT_FOUND` jika tidak ada pemakaian aktif).

---

## 4. Tabel Kode Status HTTP, Kode Error Semantik, & Retry

Setiap respons gagal selalu mengembalikan format JSON terstruktur:
```json
{
  "ok": false,
  "code": "OUT_OF_STOCK",
  "message": "Penjelasan error yang dapat ditampilkan ke operator.",
  "retryable": false
}
```

| Kode HTTP | `code` Semantik | `retryable` | Penyebab Umum & Tindakan |
| :--- | :--- | :--- | :--- |
| **`200 OK` / `201 Created`** | — | — | Sukses (`ok: true`), pemakaian kabel baru (`201` pada `/pemakaian-kabel`), retry idempoten (`duplicate: true`), atau pembaruan meter (`updated: true`). |
| **`400 Bad Request`** | `VALIDATION_ERROR`, `SERIAL_REQUIRED`, `SERIAL_QUANTITY_INVALID`, `INVALID_BOX`, `INVALID_CONDITION` | `false` | `ticketId`/field wajib kosong, varian `serial` dikirim tanpa SN fisik (`SERIAL_REQUIRED`), `quantity !== 1` pada SN fisik (`SERIAL_QUANTITY_INVALID`), `boxKode` tidak aktif, atau `condition` invalid. |
| **`401 Unauthorized`** | `UNAUTHORIZED` | `false` | Header `X-API-Key` / `Authorization: Bearer` kosong, salah, dihapus, `NONAKTIF`, atau melewati `expires_at`. |
| **`403 Forbidden`** | `FORBIDDEN` | `false` | API Key aktif tetapi tidak memiliki scope `inventory.read`, `tickets.consume`, atau `tickets.refund`. |
| **`404 Not Found`** | `SKU_NOT_FOUND`, `NOT_FOUND` | `false` | `sku` / `jenis_kabel` atau Serial Number tidak terdaftar/nonaktif, atau transaksi tiket kabel aktif tidak ditemukan saat pembatalan (`DELETE`). |
| **`409 Conflict`** | `OUT_OF_STOCK` | `false` | Stok bebas (`jumlah - reserved_qty`) kurang, atau SN fisik sudah `keluar` / `dipesan` / `Rusak`. |
| **`429 Too Many Requests`** | `RATE_LIMITED` | `true` | Melebihi `rate_limit_per_min`. Tunggu `retryAfterSeconds` / header `Retry-After` sebelum mencoba lagi. |
| **`500 Internal Server Error`** | `INTERNAL_ERROR` | `true` | Galat internal server; aman di-retry menggunakan `ticketId` yang sama. |

---

## 5. Contoh Kode Integrasi Siap Pakai

### A. cURL
```bash
# 1. Cek stok dengan kueri multi-token (?search=modem/zte) beserta daftar SN aktif
curl -X GET "https://inventory.perusahaan-anda.com/api/tickets/stock?search=modem/zte&includeSn=true&limit=100" \
  -H "X-API-Key: fops_isi_dengan_api_key_aktif_anda"

# 2. Potong stok otomatis (varian tracking='serial' wajib kirim kode SN fisik & quantity=1)
curl -X POST "https://inventory.perusahaan-anda.com/api/tickets/consume" \
  -H "Authorization: Bearer fops_isi_dengan_api_key_aktif_anda" \
  -H "Content-Type: application/json" \
  -d '{
    "ticketId": "TCK-2026-9480",
    "ticketTitle": "Penggantian ONT Pelanggan NOC",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01" }
    ]
  }'

# 3. Kembalikan stok jika tiket dibatalkan
curl -X POST "https://inventory.perusahaan-anda.com/api/tickets/refund" \
  -H "Authorization: Bearer fops_isi_dengan_api_key_aktif_anda" \
  -H "Content-Type: application/json" \
  -d '{
    "ticketId": "TCK-2026-9480",
    "reason": "Tiket dibatalkan oleh pelanggan",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01", "condition": "Baik" }
    ]
  }'
```

### B. Node.js / TypeScript
```typescript
const FIELDOPS_URL = process.env.FIELDOPS_URL!;
const FIELDOPS_API_KEY = process.env.FIELDOPS_API_KEY!;

export async function cekStokFieldOps(skuOrKeyword: string, includeSn = true) {
  const res = await fetch(
    `${FIELDOPS_URL}/api/tickets/stock?search=${encodeURIComponent(skuOrKeyword)}&includeSn=${includeSn}&limit=100`,
    { headers: { 'X-API-Key': FIELDOPS_API_KEY } }
  );
  if (!res.ok) throw new Error(`Gagal cek stok (${res.status})`);
  return res.json();
}

export async function potongStokDariTiket(payload: {
  ticketId: string;
  ticketTitle: string;
  technicianName: string;
  items: Array<{ sku: string; quantity: number; boxKode?: string }>;
}) {
  const res = await fetch(`${FIELDOPS_URL}/api/tickets/consume`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${FIELDOPS_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...payload,
      systemName: 'Portal Ticketing Perusahaan',
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.message || `FieldOps HTTP ${res.status}`);
  }
  return body; // berisi activityIds, processedItems (termasuk itemCodes), & duplicate
}

export async function kembalikanStokTiket(payload: {
  ticketId: string;
  reason: string;
  items: Array<{ sku: string; quantity: number; boxKode?: string; condition?: 'Baru' | 'Baik' | 'Perlu Perbaikan' | 'Rusak' }>;
}) {
  const res = await fetch(`${FIELDOPS_URL}/api/tickets/refund`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${FIELDOPS_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body?.message || `Refund gagal (${res.status})`);
  return body;
}
```

### C. PHP / Laravel
```php
<?php

$baseUrl = env('FIELDOPS_URL', 'http://192.168.1.50:3000');
$apiKey  = env('FIELDOPS_API_KEY');

$payload = json_encode([
    'ticketId'       => 'TCK-2026-9480',
    'ticketTitle'    => 'Penggantian Patchcord & ONT Pelanggan',
    'systemName'     => 'Ticketing Web Laravel',
    'technicianName' => 'Budi Santoso',
    'items'          => [
        ['sku' => 'ZTEGD1234567', 'quantity' => 1, 'boxKode' => 'BOX-A-01'],
        ['sku' => 'PROD-5', 'quantity' => 2, 'boxKode' => 'BOX-A-01'],
    ],
]);

$ch = curl_init("$baseUrl/api/tickets/consume");
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_POST           => true,
    CURLOPT_TIMEOUT        => 15,
    CURLOPT_POSTFIELDS     => $payload,
    CURLOPT_HTTPHEADER     => [
        "X-API-Key: $apiKey",
        'Content-Type: application/json',
    ],
]);

$rawResponse = curl_exec($ch);
$httpStatus  = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$data = json_decode($rawResponse, true);
if ($httpStatus !== 200 || empty($data['ok'])) {
    throw new RuntimeException(($data['code'] ?? 'ERROR') . ': ' . ($data['message'] ?? "Integrasi stok gagal ($httpStatus)"));
}
```

### D. Python
```python
import os
import requests

FIELDOPS_URL = os.environ["FIELDOPS_URL"]
API_KEY = os.environ["FIELDOPS_API_KEY"]

headers = {
    "X-API-Key": API_KEY,
    "Content-Type": "application/json",
}

# Cek sisa stok (mendukung pencarian multi-token seperti "modem/zte") beserta Serial Number
stock_resp = requests.get(
    f"{FIELDOPS_URL}/api/tickets/stock",
    headers=headers,
    params={"search": "modem/zte", "includeSn": "true", "limit": 100},
    timeout=15,
)
stock_resp.raise_for_status()
print(stock_resp.json())  # {"ok": True, "items": [...]}

# Potong stok saat tiket selesai (varian serial wajib SN fisik & quantity=1)
consume_resp = requests.post(
    f"{FIELDOPS_URL}/api/tickets/consume",
    headers=headers,
    json={
        "ticketId": "TCK-2026-9480",
        "ticketTitle": "Perbaikan Link Fiber Pelanggan",
        "systemName": "GLPI Automation",
        "technicianName": "Budi Santoso",
        "items": [{"sku": "ZTEGD1234567", "quantity": 1, "boxKode": "BOX-A-01"}],
    },
    timeout=15,
)
print(consume_resp.status_code, consume_resp.json())
```

---

## 6. Pengujian, Pemantauan Log Persisten, & Audit Ledger

- **Simulator Langsung (`POST /api/tickets/simulate` & `POST /api/tickets/simulate-refund`)**: Gunakan tab **Simulasi Langsung** di dalam menu **Integrasi Tiket Eksternal** untuk menguji pemotongan stok, pemilihan `boxKode`, retry idempoten (`Kirim Ulang Ticket ID Sama`), dan pengembalian stok (`Kembalikan Stok`) tanpa aplikasi eksternal.
- **Log Aktivitas Integrasi (`GET /api/tickets/logs`, maks 1.000 baris per query & retensi memori hingga 5.000 entri)**: Tab **Log Aktivitas** menyimpan secara persisten (tabel `ticket_integration_logs`) setiap:
  - Potong stok sukses/gagal/idempoten (`CONSUME_SUCCESS` / `CONSUME_FAILED` / `CONSUME_IDEMPOTENT`)
  - Pengembalian stok sukses/gagal/idempoten (`REFUND_SUCCESS` / `REFUND_FAILED` / `REFUND_IDEMPOTENT`)
  - Pembacaan stok eksternal (`STOCK_READ`)
  - Eksekusi simulator UI (`SIMULATOR`)
  - Percobaan otentikasi gagal/kedaluwarsa (`AUTH_FAILED`) serta penolakan rate limit (`RATE_LIMITED`, `429`)
  - Pembuatan, aktif/nonaktif, pembaruan konfigurasi, dan penghapusan API Key (`API_KEY_CREATED` / `API_KEY_TOGGLED` / `API_KEY_UPDATED` / `API_KEY_DELETED`)
- **Riwayat Transaksi & Laporan Mingguan**: Pemotongan yang berhasil tercatat di `transaksi` dengan `reference_type = 'EXTERNAL_TICKET'` (`KELUAR`), sedangkan pengembalian stok tercatat dengan `reference_type = 'EXTERNAL_TICKET_REFUND'` (`MASUK`).
