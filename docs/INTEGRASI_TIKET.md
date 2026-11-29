# Panduan Integrasi Tiket & REST API Eksternal — FieldOps IT (v1.2.10)

Dokumen ini ditujukan bagi tim pengembang dan administrator IT untuk menghubungkan aplikasi helpdesk, ticketing, atau portal web internal (seperti **Jira Service Management**, **Zendesk**, **GLPI**, **ServiceNow**, **Laravel/PHP**, **Node.js**, maupun skrip Python) ke **FieldOps IT**.

Melalui gateway `/api/tickets/*`, aplikasi eksternal dapat:
1. **Mengecek daftar SKU dan sisa stok katalog secara real-time** (`GET /api/tickets/stock`).
2. **Memotong stok gudang secara atomik otomatis saat tiket ditutup / diselesaikan teknisi** (`POST /api/tickets/consume`) sambil mencatat referensi tiket pada ledger kanonik `AKT-YYYYMMDD-NNNN` serta **Log Aktivitas Integrasi** persisten.

---

## 1. Persiapan & Pembuatan API Key di FieldOps IT

1. Masuk ke aplikasi **FieldOps IT** menggunakan akun yang memiliki akses **Integrasi Tiket Eksternal** (`developer` atau `admin`).
2. Buka menu **Setting → Integrasi Tiket Eksternal** (`TicketIntegrationHub`).
3. Pilih tab **API Keys**, lalu klik **Buat API Key Baru**.
4. Isi:
   - **Nama Aplikasi / Kunci**: misalnya `Portal Ticketing NOC` atau `Jira Production Webhook`.
   - **Target Sistem**: misalnya `Jira Service Management`, `Zendesk IT Helpdesk`, `GLPI IT Support`, atau `Custom Script / Web`.
   - **Izin Endpoint API Key**:
     - `tickets.consume`: mengizinkan pemotongan stok (`POST /api/tickets/consume`).
     - `inventory.read`: mengizinkan pembacaan daftar stok (`GET /api/tickets/stock`).
5. Klik **Buat Kunci Sekarang**, lalu **segera salin token `fops_...`** yang muncul pada banner hijau.
   > **Keamanan Token**: Server FieldOps IT hanya menyimpan hash **SHA-256** (`api_keys.api_key_hash`). Token mentah tidak pernah disimpan dan tidak dapat ditampilkan kembali setelah banner ditutup.

### Kontrol Siklus Hidup API Key
- **Nonaktifkan Sementara / Aktifkan Kembali**: Klik status **`AKTIF`** / **`NONAKTIF`** pada tabel API Keys (`PATCH /api/tickets/keys/:id`). Saat nonaktif, seluruh panggilan menggunakan token tersebut langsung ditolak (`HTTP 401`) dan dicatat ke log sebagai `AUTH_FAILED`.
- **Hapus Permanen**: Klik ikon tempat sampah dan konfirmasi penghapusan (`DELETE /api/tickets/keys/:id`).
- **Rotasi Token**: Buat API Key baru terlebih dahulu, perbarui konfigurasi di aplikasi eksternal Anda, pastikan panggilan baru berhasil di tab **Log Aktivitas**, lalu nonaktifkan atau hapus token lama.

---

## 2. Otentikasi & Header HTTP

Kirimkan API Key Anda pada salah satu header berikut (wajib dilakukan dari **backend/server** aplikasi eksternal Anda, jangan di kode browser publik):

- `X-API-Key: fops_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
- **atau** `Authorization: Bearer fops_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

Sertakan `Content-Type: application/json` untuk request `POST`.

---

## 3. Spesifikasi Endpoint API Eksternal

Ganti `<BASE_URL>` dengan alamat server FieldOps IT Anda (misal `http://192.168.1.50:3000` di LAN atau domain Cloudflare Tunnel `https://inventory.perusahaan-anda.com`).

### A. Cek Sisa Stok & Daftar SKU Katalog (`GET /api/tickets/stock`)
- **Izin Wajib**: `inventory.read`
- **Query Parameters (Opsional)**:
  - `search` *(string)*: Pencarian bebas terhadap SKU, nama produk, nama varian tipe, prefix ID, atau kategori.
  - `sku` *(string)*: Filter presisi terhadap `prefix_id`, `TIPE-<id>`, atau `nama_tipe` (case-insensitive).
  - `limit` *(number, default `50`, maks `200`)*: Jumlah data per respons.
  - `offset` *(number, default `0`)*: Posisi awal paginasi.

#### Contoh Respons `200 OK`
```json
{
  "success": true,
  "total": 2,
  "limit": 50,
  "offset": 0,
  "items": [
    {
      "sku": "ONT-ZTE",
      "tipeId": 1,
      "produkId": 1,
      "produkNama": "ONT Dual Band",
      "namaTipe": "ZTE F670L",
      "kategoriNama": "Modem / ONT",
      "kategoriBarang": "Barang Habis Pakai",
      "unit": "unit",
      "modeStok": "per_id",
      "prefixId": "ONT-ZTE",
      "stokTersedia": 14,
      "stokDipesan": 2,
      "stokRusak": 1,
      "statusStok": "aman",
      "sebaranBox": [
        { "boxKode": "BOX-A-01", "jumlah": 14 }
      ]
    }
  ]
}
```

---

### B. Potong Stok Otomatis dari Tiket (`POST /api/tickets/consume`)
- **Izin Wajib**: `tickets.consume`
- **Request Body (`application/json`)**:

| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `ticketId` | `string` | Ya | Nomor/ID tiket unik dari aplikasi eksternal (contoh: `TCK-2026-9480`, `INC-1042`). Dicatat ke `reference_number`. |
| `ticketTitle` | `string` | Ya | Judul atau ringkasan pekerjaan tiket. Dicatat ke catatan mutasi transaksi. |
| `systemName` | `string` | Tidak | Nama sistem sumber (bila kosong otomatis memakai `system_name` pada API Key). |
| `technicianName` | `string` | Tidak | Nama teknisi lapangan pelaksana (default: `"Teknisi Lapangan Tiket"`). |
| `items` | `Array<{ sku, quantity }>` | Ya | Daftar barang yang dipakai (minimal 1 item). Field `kode_id` juga diterima sebagai alias `sku`. |

#### Aturan Resolusi `sku` (Berurutan)
1. **Serial Number Fisik (`item.kode_id`)**: Jika `sku` cocok persis dengan `kode_id` unit ber-SN (misal `ZTEGD1234567`), unit tersebut langsung dikeluarkan (`status = 'keluar'`). **Wajib `quantity = 1`** dan unit harus berstatus `'aktif'` serta kondisi bukan `'Rusak'`.
2. **Prefix Varian (`tipe.prefix_id`)**: Cocok case-insensitive (misal `ONT-ZTE`).
3. **ID Kanonik Varian (`TIPE-<id>`)**: Cocok case-insensitive (misal `TIPE-1`).
4. **Nama Varian (`tipe.nama_tipe`)** atau **Nama Produk (`produk.nama`)**: Cocok case-insensitive.

Pada mode **non-SN (`stok_jumlah`)**, sistem memotong dari storage box yang memiliki stok bebas (`jumlah - reserved_qty > 0`) secara atomik dalam 1 transaksi database—stok yang sedang dipesan oleh request teknisi tidak pernah terpotong. Pada mode **per-ID (`item`)** bila `sku` berupa kode varian (bukan SN spesifik), sistem memilih unit `aktif` non-`Rusak` sejumlah `quantity`. Jika salah satu item di array `items` gagal validasi atau stoknya kurang, **seluruh transaksi di-rollback atomik** (tidak ada potongan parsial).

#### Contoh Respons `200 OK`
```json
{
  "success": true,
  "message": "Pemotongan stok otomatis untuk tiket \"TCK-2026-9480\" berhasil diproses.",
  "ticketId": "TCK-2026-9480",
  "ticketTitle": "Penggantian ONT Pelanggan NOC",
  "systemName": "Portal Ticketing NOC",
  "technicianName": "Budi Santoso",
  "source": "WEBHOOK",
  "activityIds": ["AKT-20261129-0014"],
  "processedItems": [
    {
      "sku": "ONT-ZTE",
      "name": "ONT Dual Band - ZTE F670L",
      "deductedQty": 1,
      "remainingQty": 13,
      "unit": "unit",
      "status": "NORMAL"
    }
  ],
  "lowStockAlerts": []
}
```
> Nilai `processedItems[i].status` bernilai `"OUT_OF_STOCK"` jika sisa stok `0`, `"LOW_STOCK"` jika `<= 3`, dan `"NORMAL"` jika `> 3`.

---

## 4. Tabel Kode Status HTTP & Penanganan Error

| Kode HTTP | Arti | Penyebab Umum & Tindakan |
| :--- | :--- | :--- |
| **`200 OK`** | Sukses | Stok berhasil dibaca atau dipotong atomik; simpan `activityIds` pada catatan tiket Anda. |
| **`400 Bad Request`** | Payload / Stok Tidak Valid | `ticketId`/`ticketTitle`/`items` kosong, `sku` tidak ditemukan, stok bebas kurang, unit sudah `keluar`/`Rusak`, atau `quantity !== 1` untuk SN fisik. |
| **`401 Unauthorized`** | API Key Ditolak | Header `X-API-Key` / `Authorization: Bearer` kosong, token salah, sudah dihapus, atau status API Key sedang `NONAKTIF`. |
| **`403 Forbidden`** | Izin Kurang | API Key aktif tetapi tidak mencentang izin `inventory.read` atau `tickets.consume` saat dibuat. |
| **`500 Internal Server Error`** | Galat Server | Periksa log server FieldOps IT dan database MariaDB. |

---

## 5. Contoh Kode Integrasi Siap Pakai

### A. cURL
```bash
# 1. Cek stok sebelum menutup tiket
curl -X GET "https://inventory.perusahaan-anda.com/api/tickets/stock?search=ONT" \
  -H "X-API-Key: fops_isi_dengan_api_key_aktif_anda"

# 2. Potong stok otomatis
curl -X POST "https://inventory.perusahaan-anda.com/api/tickets/consume" \
  -H "Authorization: Bearer fops_isi_dengan_api_key_aktif_anda" \
  -H "Content-Type: application/json" \
  -d '{
    "ticketId": "TCK-2026-9480",
    "ticketTitle": "Penggantian ONT Pelanggan NOC",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ONT-ZTE", "quantity": 1 }
    ]
  }'
```

### B. Node.js / TypeScript
```typescript
const FIELDOPS_URL = process.env.FIELDOPS_URL!;
const FIELDOPS_API_KEY = process.env.FIELDOPS_API_KEY!;

export async function cekStokFieldOps(skuOrKeyword: string) {
  const res = await fetch(
    `${FIELDOPS_URL}/api/tickets/stock?search=${encodeURIComponent(skuOrKeyword)}`,
    { headers: { 'X-API-Key': FIELDOPS_API_KEY } }
  );
  if (!res.ok) throw new Error(`Gagal cek stok (${res.status})`);
  return res.json();
}

export async function potongStokDariTiket(payload: {
  ticketId: string;
  ticketTitle: string;
  technicianName: string;
  items: Array<{ sku: string; quantity: number }>;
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
  return body; // berisi activityIds & remainingQty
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
        ['sku' => 'ONT-ZTE', 'quantity' => 1],
        ['sku' => 'TIPE-5', 'quantity' => 2],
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
if ($httpStatus !== 200 || empty($data['success'])) {
    throw new RuntimeException($data['message'] ?? "Integrasi stok gagal ($httpStatus)");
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

# Cek sisa stok SKU tertentu
stock_resp = requests.get(
    f"{FIELDOPS_URL}/api/tickets/stock",
    headers=headers,
    params={"sku": "ONT-ZTE"},
    timeout=15,
)
stock_resp.raise_for_status()
print(stock_resp.json())

# Potong stok saat tiket selesai
consume_resp = requests.post(
    f"{FIELDOPS_URL}/api/tickets/consume",
    headers=headers,
    json={
        "ticketId": "TCK-2026-9480",
        "ticketTitle": "Perbaikan Link Fiber Pelanggan",
        "systemName": "GLPI Automation",
        "technicianName": "Budi Santoso",
        "items": [{"sku": "ONT-ZTE", "quantity": 1}],
    },
    timeout=15,
)
print(consume_resp.status_code, consume_resp.json())
```

---

## 6. Pengujian, Pemantauan Log Persisten, & Audit Ledger

- **Simulator Langsung (`POST /api/tickets/simulate`)**: Gunakan tab **Simulasi Langsung** di dalam menu **Integrasi Tiket Eksternal** untuk menguji pemotongan stok tanpa aplikasi eksternal. Simulator menggunakan engine transaksi atomik yang sama persis dengan `/api/tickets/consume`.
- **Log Aktivitas Integrasi (`GET /api/tickets/logs`)**: Tab **Log Aktivitas** di dalam fitur **Integrasi Tiket Eksternal** menyimpan secara persisten (tabel `ticket_integration_logs`) setiap:
  - Panggilan webhook pemotongan stok sukses/gagal (`CONSUME_SUCCESS` / `CONSUME_FAILED`)
  - Pembacaan stok eksternal (`STOCK_READ`)
  - Eksekusi simulator UI (`SIMULATOR`)
  - Percobaan otentikasi gagal/izin ditolak (`AUTH_FAILED`)
  - Pembuatan, aktif/nonaktif, dan penghapusan API Key (`API_KEY_CREATED` / `API_KEY_TOGGLED` / `API_KEY_DELETED`)
  
  Log ini mendukung filter **Sumber**, filter **Status HTTP** (`Sukses` / `Gagal`), kotak **Pencarian** (nomor tiket, API Key, ID aktivitas `AKT-...`, SKU, pesan), dan paginasi `10 / 25 / 50 / 100`.
- **Riwayat Transaksi & Laporan Mingguan**: Pemotongan stok yang berhasil otomatis tercatat di tabel `transaksi` dengan `reference_type = 'EXTERNAL_TICKET'` dan nomor tiket di `reference_number`, sehingga ikut teraudit di halaman **Riwayat Barang Masuk & Keluar** dan **Laporan Mingguan**.
