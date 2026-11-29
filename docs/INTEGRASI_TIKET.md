# Panduan Integrasi Tiket & REST API Eksternal — FieldOps IT (v1.3.0.1)

Dokumen ini ditujukan bagi tim pengembang dan administrator IT untuk menghubungkan aplikasi helpdesk, ticketing, atau portal web internal (seperti **Jira Service Management**, **Zendesk**, **GLPI**, **ServiceNow**, **Laravel/PHP**, **Node.js**, maupun skrip Python) ke **FieldOps IT**.

Melalui gateway `/api/tickets/*`, aplikasi eksternal dapat:
1. **Mengecek daftar SKU, mode pelacakan (`serial` vs `quantity`), dan sisa stok katalog secara real-time** (`GET /api/tickets/stock`).
2. **Memotong stok gudang secara atomik dan idempoten saat tiket ditutup / diselesaikan teknisi** (`POST /api/tickets/consume`) sambil mencatat referensi tiket pada ledger kanonik `AKT-YYYYMMDD-NNNN` serta **Log Aktivitas Integrasi** persisten.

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
   > **Keamanan Token**: Server FieldOps IT hanya menyimpan hash **SHA-256** (`api_keys.api_key_hash`) dan membandingkannya secara konstan (`crypto.timingSafeEqual`). Token mentah maupun fallback non-hash tidak pernah diterima.

### Kontrol Siklus Hidup API Key
- **Nonaktifkan Sementara / Aktifkan Kembali**: Klik status **`AKTIF`** / **`NONAKTIF`** pada tabel API Keys (`PATCH /api/tickets/keys/:id`). Saat nonaktif, seluruh panggilan menggunakan token tersebut langsung ditolak (`HTTP 401` · `INVALID_KEY`) dan dicatat ke log sebagai `AUTH_FAILED`.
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

### A. Cek Sisa Stok & Mode Pelacakan (`GET /api/tickets/stock`)
- **Izin Wajib**: `inventory.read`
- **Query Parameters (Opsional)**:
  - `search` *(string)*: Pencarian bebas terhadap SKU, nama produk, nama varian tipe, prefix ID, atau kategori.
  - `sku` *(string)*: Filter presisi terhadap `prefix_id`, `TIPE-<id>`, atau `nama_tipe` (case-insensitive).
  - `limit` *(number, default `50`, maks `200`)*: Jumlah data per respons.
  - `offset` *(number, default `0`)*: Posisi awal paginasi.

#### Contoh Respons Nyata `200 OK` (`curl`)
```json
{
  "ok": true,
  "total": 2,
  "limit": 2,
  "offset": 0,
  "items": [
    {
      "sku": "ONT-HG8245H",
      "name": "Router & Kabel Curl - ONT Huawei HG8245H",
      "unit": "pcs",
      "available": 1,
      "tracking": "serial",
      "stockStatus": "menipis",
      "tipeId": 8,
      "produkId": 5,
      "kategoriNama": "CurlCat",
      "kategoriBarang": "Barang Habis Pakai",
      "reserved": 0,
      "damaged": 0,
      "boxes": [
        { "boxKode": "BX-CURL-01", "jumlah": 1 }
      ]
    },
    {
      "sku": "KBL-UTP-CAT6",
      "name": "Router & Kabel Curl - UTP Cat6 305m",
      "unit": "pcs",
      "available": 10,
      "tracking": "quantity",
      "stockStatus": "aman",
      "tipeId": 7,
      "produkId": 5,
      "kategoriNama": "CurlCat",
      "kategoriBarang": "Barang Habis Pakai",
      "reserved": 0,
      "damaged": 0,
      "boxes": [
        { "boxKode": "BX-CURL-01", "jumlah": 10 }
      ]
    }
  ]
}
```
> **Penting**: Perhatikan field `tracking`:
> - `"serial"`: Barang dilacak per unit **Serial Number fisik**. Saat memanggil `POST /api/tickets/consume`, Anda **wajib** mengirimkan kode Serial Number fisik (`item.kode_id`, bukan SKU varian) dengan `quantity: 1`.
> - `"quantity"`: Barang dilacak secara **kuantitas** (`stok_jumlah`). Kirimkan SKU varian (`prefix_id` / `TIPE-<id>` / `nama_tipe`) beserta jumlah `quantity >= 1`.

---

### B. Potong Stok Otomatis dari Tiket (`POST /api/tickets/consume`)
- **Izin Wajib**: `tickets.consume`
- **Idempotensi (`ticketId` Unik)**:
  - Server menyimpan setiap transaksi sukses pada tabel `ticket_consumptions` (`ticket_id PRIMARY KEY`).
  - Pengiriman ulang `ticketId` yang sama (baik retry berurutan maupun request paralel bersamaan) dijamin mengembalikan **`HTTP 200 OK`** dengan **`"duplicate": true`** dan ringkasan respons awal **tanpa memotong stok lagi**.
- **Request Body (`application/json`)**:

| Field | Tipe | Wajib | Keterangan |
| :--- | :--- | :--- | :--- |
| `ticketId` | `string` | Ya | Nomor/ID tiket unik (maks. 128 karakter, misal `TCK-2026-9480`). Digunakan sebagai kunci idempotensi dan dicatat ke `reference_number`. |
| `ticketTitle` | `string` | Ya | Judul atau ringkasan pekerjaan tiket. Dicatat ke catatan mutasi transaksi. |
| `systemName` | `string` | Tidak | Nama sistem sumber (bila kosong otomatis memakai `system_name` pada API Key). |
| `technicianName` | `string` | Tidak | Nama teknisi lapangan pelaksana (default: `"Teknisi Lapangan Tiket"`). |
| `items` | `Array<{ sku, quantity }>` | Ya | Daftar barang yang dipakai (minimal 1 item). Mendukung alias `kode_id` untuk `sku` dan `qty` untuk `quantity`. |

#### Aturan Resolusi & Validasi Item
1. **Serial Number Fisik (`item.kode_id`)**: Jika `sku` cocok persis dengan `kode_id` unit ber-SN (misal `ONT-HG8245H-001`), unit tersebut dikeluarkan (`status = 'keluar'`). **Wajib `quantity === 1`** (`SERIAL_QUANTITY_INVALID` jika != 1) dan unit wajib berstatus `'aktif'` non-`'Rusak'` (`OUT_OF_STOCK` jika tidak).
2. **Varian Tipe (`prefix_id` → `TIPE-<id>` → `nama_tipe` → `produk.nama`)**:
   - Jika varian tersebut bertipe **`tracking: "serial"`**, server menolak dengan **`HTTP 400` (`SERIAL_REQUIRED`)** — pemanggil wajib mengirimkan kode Serial Number fisik secara eksplisit.
   - Jika varian tersebut bertipe **`tracking: "quantity"`**, server memotong dari storage box dengan stok bebas (`jumlah - reserved_qty > 0`) secara atomik; stok yang sedang di-reserve oleh request teknisi tidak pernah terpotong.
3. **Atomik Penuh 2-Fase**: Seluruh item dalam array `items` dikunci dan divalidasi terlebih dahulu sebelum mutasi diterapkan. Jika salah satu item gagal, **tidak ada pemotongan parsial**.

#### Contoh Respons Nyata `200 OK` (Eksekusi Pertama, `curl`)
```json
{
  "ok": true,
  "duplicate": false,
  "message": "Pemotongan stok otomatis untuk tiket \"TCK-2026-9480\" berhasil diproses.",
  "ticketId": "TCK-2026-9480",
  "ticketTitle": "Penggantian ONT & Tarik Kabel",
  "systemName": "Jira Service Management",
  "technicianName": "Budi Santoso",
  "source": "WEBHOOK",
  "activityIds": [
    "AKT-20261129-0009",
    "AKT-20261129-0010"
  ],
  "processedItems": [
    {
      "sku": "ONT-HG8245H-001",
      "name": "Router & Kabel Curl - ONT Huawei HG8245H",
      "deductedQty": 1,
      "remainingQty": 0,
      "unit": "pcs",
      "status": "OUT_OF_STOCK"
    },
    {
      "sku": "KBL-UTP-CAT6",
      "name": "Router & Kabel Curl - UTP Cat6 305m",
      "deductedQty": 3,
      "remainingQty": 7,
      "unit": "pcs",
      "status": "NORMAL"
    }
  ],
  "lowStockAlerts": [
    "Router & Kabel Curl - ONT Huawei HG8245H"
  ]
}
```

#### Contoh Respons Nyata `200 OK` — Tiket Duplikat / Retry (`curl`)
```json
{
  "ok": true,
  "duplicate": true,
  "message": "Pemotongan stok otomatis untuk tiket \"TCK-2026-9480\" berhasil diproses.",
  "ticketId": "TCK-2026-9480",
  "ticketTitle": "Penggantian ONT & Tarik Kabel",
  "systemName": "Jira Service Management",
  "technicianName": "Budi Santoso",
  "source": "WEBHOOK",
  "activityIds": [
    "AKT-20261129-0009",
    "AKT-20261129-0010"
  ],
  "processedItems": [
    {
      "sku": "ONT-HG8245H-001",
      "name": "Router & Kabel Curl - ONT Huawei HG8245H",
      "deductedQty": 1,
      "remainingQty": 0,
      "unit": "pcs",
      "status": "OUT_OF_STOCK"
    },
    {
      "sku": "KBL-UTP-CAT6",
      "name": "Router & Kabel Curl - UTP Cat6 305m",
      "deductedQty": 3,
      "remainingQty": 7,
      "unit": "pcs",
      "status": "NORMAL"
    }
  ],
  "lowStockAlerts": [
    "Router & Kabel Curl - ONT Huawei HG8245H"
  ]
}
```

---

## 4. Kontrak Error Semantik & Contoh Respons `curl`

Seluruh respons galat mengikuti skema terstruktur:
```json
{
  "ok": false,
  "code": "KODE_ERROR",
  "message": "Penjelasan galat yang dapat dibaca manusia.",
  "retryable": false
}
```

| HTTP Status | `code` | `retryable` | Contoh Respons Nyata (`curl`) |
| :--- | :--- | :--- | :--- |
| `400` | `SERIAL_REQUIRED` | `false` | `{"ok":false,"code":"SERIAL_REQUIRED","message":"Item \"Router & Kabel Curl - ONT Huawei HG8245H\" (ONT-HG8245H) dilacak berdasarkan Serial Number (tracking: serial). Wajib kirimkan Serial Number fisik dengan quantity = 1.","retryable":false}` |
| `400` | `SERIAL_QUANTITY_INVALID` | `false` | `{"ok":false,"code":"SERIAL_QUANTITY_INVALID","message":"SKU \"ONT-HG8245H-001\" adalah Serial Number unit tunggal. Kuantitas wajib tepat 1.","retryable":false}` |
| `400` | `VALIDATION_ERROR` | `false` | Payload `ticketId`/`ticketTitle`/`items` kosong atau `quantity <= 0` / bukan bilangan bulat. |
| `401` | `INVALID_KEY` | `false` | `{"ok":false,"code":"INVALID_KEY","message":"API Key tidak valid atau telah dicabut.","retryable":false}` |
| `403` | `FORBIDDEN` | `false` | API Key aktif tetapi tidak memiliki izin `inventory.read` atau `tickets.consume`. |
| `404` | `SKU_NOT_FOUND` | `false` | `{"ok":false,"code":"SKU_NOT_FOUND","message":"SKU / Serial Number \"TIDAK-ADA-99\" tidak ditemukan di master katalog.","retryable":false}` |
| `409` | `OUT_OF_STOCK` | `false` | `{"ok":false,"code":"OUT_OF_STOCK","message":"Stok \"Router & Kabel Curl - UTP Cat6 305m\" (KBL-UTP-CAT6) tidak mencukupi! Tersedia: 7, Diminta: 99.","retryable":false}` |
| `500` | `INTERNAL_ERROR` | `true` | Galat infrastruktur/database sementara; aman untuk di-retry karena pemotongan bersifat idempoten per `ticketId`. |

---

## 5. Contoh Kode Integrasi Siap Pakai

### A. cURL
```bash
# 1. Cek stok & mode tracking (serial vs quantity)
curl -X GET "https://inventory.perusahaan-anda.com/api/tickets/stock?search=ONT" \
  -H "X-API-Key: fops_isi_dengan_api_key_aktif_anda"

# 2. Potong stok otomatis (SN fisik wajib quantity = 1; non-SN pakai SKU varian)
curl -X POST "https://inventory.perusahaan-anda.com/api/tickets/consume" \
  -H "Authorization: Bearer fops_isi_dengan_api_key_aktif_anda" \
  -H "Content-Type: application/json" \
  -d '{
    "ticketId": "TCK-2026-9480",
    "ticketTitle": "Penggantian ONT & Tarik Kabel",
    "systemName": "Jira Service Management",
    "technicianName": "Budi Santoso",
    "items": [
      { "sku": "ONT-HG8245H-001", "quantity": 1 },
      { "sku": "KBL-UTP-CAT6", "quantity": 3 }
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
  const body = await res.json();
  if (!res.ok || !body?.ok) {
    throw new Error(`[${body?.code || res.status}] ${body?.message || 'Gagal cek stok'}`);
  }
  return body;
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
  if (!res.ok || !body?.ok) {
    throw new Error(`[${body?.code || res.status}] ${body?.message || 'Gagal memotong stok'}`);
  }
  return body; // berisi ok, duplicate, activityIds & processedItems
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
        ['sku' => 'ONT-HG8245H-001', 'quantity' => 1],
        ['sku' => 'KBL-UTP-CAT6', 'quantity' => 3],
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
    $code = $data['code'] ?? $httpStatus;
    throw new RuntimeException("[$code] " . ($data['message'] ?? 'Integrasi stok gagal'));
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

# Cek sisa stok & mode tracking (serial vs quantity)
stock_resp = requests.get(
    f"{FIELDOPS_URL}/api/tickets/stock",
    headers=headers,
    params={"sku": "KBL-UTP-CAT6"},
    timeout=15,
)
stock_resp.raise_for_status()
print(stock_resp.json())

# Potong stok saat tiket selesai (idempoten per ticketId)
consume_resp = requests.post(
    f"{FIELDOPS_URL}/api/tickets/consume",
    headers=headers,
    json={
        "ticketId": "TCK-2026-9480",
        "ticketTitle": "Perbaikan Link Fiber Pelanggan",
        "systemName": "GLPI Automation",
        "technicianName": "Budi Santoso",
        "items": [{"sku": "ONT-HG8245H-001", "quantity": 1}],
    },
    timeout=15,
)
print(consume_resp.status_code, consume_resp.json())
```

---

## 6. Pengujian, Pemantauan Log Persisten, & Audit Ledger

- **Simulator Langsung (`POST /api/tickets/simulate`)**: Gunakan tab **Simulasi Langsung** di dalam menu **Integrasi Tiket Eksternal**. Untuk item bertipe `serial`, simulator otomatis menampilkan pilihan Serial Number aktif dan mengunci kuantitas ke `1`; jika `ticketId` yang sama dikirim ulang, **Live Response Inspector** menandai `DUPLICATE · IDEMPOTENT`.
- **Log Aktivitas Integrasi (`GET /api/tickets/logs`)**: Tab **Log Aktivitas** menyimpan secara persisten (tabel `ticket_integration_logs`) setiap `CONSUME_SUCCESS`, `CONSUME_FAILED`, `STOCK_READ`, `AUTH_FAILED`, dan perubahan API Key. Retry duplikat idempoten tidak menciptakan baris `CONSUME_SUCCESS` ganda.
- **Riwayat Transaksi & Laporan Mingguan**: Pemotongan stok yang berhasil otomatis tercatat di tabel `transaksi` dengan `reference_type = 'EXTERNAL_TICKET'` dan nomor tiket di `reference_number`, sehingga ikut teraudit di halaman **Riwayat Barang Masuk & Keluar** dan **Laporan Mingguan**.
