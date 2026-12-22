# DOKUMEN ARSITEKTUR SISTEM (ARCHITECTURE.MD)
**Aplikasi**: FieldOps IT Inventory (Rilis v1.5.0)  
**Database Mesin**: MariaDB 11.4 LTS (Server Lokal On-Premises, UTC)  
**Arsitektur**: Decoupled Monorepo (`frontend/` React 19 SPA + `backend/` Express 5 REST API) dengan Model Data Kanonik Produk-Only  
**Status**: Rilis v1.5.0 Terverifikasi Penuh

> **Pembaruan Arsitektur v1.4.0, v1.4.1, & v1.5.0**: Sejak `v1.4.0`, lapisan dan tabel **`Tipe Varian` (`tipe`, `tipe_nilai`)** serta tabel legacy **`request`** dihapus permanen (`19_v140_remove_tipe_variant.sql`) sehingga aturan ID, `mode_stok`, `roll_meter`, dan integrasi tiket berada langsung pada level **`produk`**, dilengkapi dropdown 3 kartu kondisi, layar stok produk 3-tab (`ProductStockDetailScreen.tsx`), konsistensi kabel **Masuk = Roll** / **Keluar = Roll Utuh vs Meter FIFO**, serta startup database bersih (`is_demo = 0`). Pada **`v1.4.1`**, antarmuka diperbarui dengan tema gelap **Slate Charcoal** (`#181d26`–`#3a465c`), sudut konsentris bersarang (`--radius-inner`), isolasi splash screen pra-login `1,3 detik`, `SlidingTabs` + `TabSlideView`, navigasi **`Home`** berbahasa Inggris, stagger `SettingsHub`, dan validasi formulir global (`formValidation.ts`). Pada **`v1.5.0`**, sistem warna dikonsolidasikan ke satu sumber **OKLCH 60-30-10** (`frontend/src/theme/palette.ts` + `lint:colors` + `check:contrast` + `verify:dist`), seluruh primitif UI bersama disatukan, keamanan sesi diperkuat (access token 15 menit, idle 6 jam, absolut 12 jam, kuota 2 perangkat), serta versi `/api/health` dan `BackupService` dinaikkan ke **`1.5.0`**.

---

## 🏛️ 1. Diagram Arsitektur Sistem

```mermaid
flowchart TD
    subgraph Klien["Perangkat Pengguna (Desktop & Mobile PWA)"]
        BrowserTech["Teknisi Lapangan (technician)"]
        BrowserAdmin["Admin Operasional (admin)"]
        BrowserDev["Developer Sistem (developer)"]
    end

    subgraph JaringanAkses["Akses Jaringan & Reverse Proxy"]
        LocalLAN["LAN Kantor (HTTP :3000)"]
        RemoteAccess["Akses Luar Kantor (Cloudflare Tunnel HTTPS)"]
    end

    subgraph FrontendSPA["React 19 SPA (frontend/)"]
        Contexts["AuthContext • InventoryContext (Global Search) • ToastContext • ThemeContext"]
        UIViews["5 Menu: Home • Catalog • Bag Check • Reports & Activity (2 Tab) • Settings (+ Mobile Input Tengah)"]
    end

    subgraph BackendApp["Express 5 API Server (backend/src/server.ts, TZ=UTC)"]
        SecurityMW["Security Headers (SEC-05) • Rate Limit • authenticate • requireFeature"]
        
        subgraph ModulBackend["Layanan Inti Backend"]
            AuthSvc["AuthService • SessionService • ConfirmationService • SettingService"]
            CatalogSvc["CatalogService (Jenis & Produk) + SNPatterns"]
            StockSvc["StockService • CableStockService (Roll Utuh / Meter FIFO) • BagService"]
            LedgerSvc["ActivityLogService (Append-Only AKT-) • TrashService (14 Hari)"]
            ExtSvc["WhatsappAlertService • TicketIntegration • CableTicketIntegration • BackupService"]
        end
    end

    subgraph StorageLayer["MariaDB 11.4 LTS (On-Premises, UTC)"]
        DbAuth[("Akun & Keamanan:\nusers • sesi • pengaturan\ntoken_konfirmasi • sampah_hapus")]
        DbCanon[("Katalog Produk-Only, Stok & Operasional:\njenis • produk • box • item\nstok_jumlah • cable_usage_entries\ntransaksi • transaksi_detail • checklists")]
        DbExt[("Notifikasi & Integrasi:\napi_keys • ticket_consumptions • ticket_idempotency\nticket_integration_logs • wa_* • audit_logs")]
    end

    subgraph LayananLuar["Integrasi Eksternal"]
        FonnteAPI["Fonnte WhatsApp Gateway API"]
        ExternalHelpdesk["Sistem Tiket Eksternal (/api/tickets/* & /api/integrasi/ticket/*)"]
    end

    BrowserTech --> LocalLAN
    BrowserAdmin --> LocalLAN
    BrowserDev --> RemoteAccess
    LocalLAN --> FrontendSPA
    RemoteAccess --> FrontendSPA
    FrontendSPA -->|REST JSON + Cookie HttpOnly| SecurityMW
    SecurityMW --> ModulBackend
    ModulBackend --> StorageLayer
    ExtSvc -.->|HTTPS Outbound (Cooldown 15m)| FonnteAPI
    ExternalHelpdesk -.->|X-API-Key / Bearer| ExtSvc
```

---

## 🗄️ 2. Pengelompokan Domain Data & Isolasi File

Sesuai prinsip pemisahan keamanan repositori, data autentikasi/kredensial akun dipisahkan dari data bisnis inventaris maupun ekspor cadangan JSON (*Zero Account Leakage*):

1. **Domain Autentikasi, Sesi & Keamanan (`01_auth_schema.sql`, `04_v2_foundation_schema.sql`, `14`)**:
   - `users`: Profil internal, `feature_permissions` (JSON override slider ON/OFF), dan hash PBKDF2 100k iterasi + 16-byte salt (3 peran kanonis: `developer`, `admin`, `technician`).
   - `sesi`: Sesi cookie server-authoritative dengan `refresh_hash`, `device_id_hash`, `kedaluwarsa_mutlak`, dan pencabutan anti-replay.
   - `pengaturan`: Parameter sistem dinamis (masa sesi 30 hari, `CONFIRMATION_TIERS`, `REAUTH_MENIT`, `RETENSI_SAMPAH_HARI`, `SN_PATTERNS`, serta `REPORT_APPROVAL_CONFIG` untuk Kop Surat & Lembar Pengesahan laporan).
   - `token_konfirmasi`: Token sekali pakai TTL 120 detik untuk verifikasi Tingkat 2 dan 3 (`"delete"` untuk penghapusan).
   - `sampah_hapus`: Snapshot JSON penghapusan permanen kategori/produk/box/akun dengan retensi 14 hari sebelum pemusnahan otomatis.
2. **Domain Katalog Produk-Only, Stok Fisik, Roll Kabel, Checklist Tas, & Ledger (`05`–`08`, `12`–`19` SQL migrations + `checklists`)**:
   - Katalog Produk-Only & Impor (`ImportService`): `jenis` → `produk` (`kategori_barang`, `tipe_stok`, `sumber_id`, `mode_stok`: `per_id` | `jumlah` | `roll_meter`, `prefix_id`, `pola_id`, `roll_length_default`, `id_dikunci`). Klik produk menampilkan 3 kartu kondisi (*Total*, *Baru/Normal*, *Rusak*) yang membuka layar daftar stok 3-tab (`ProductStockDetailScreen.tsx`).
   - Stok, Roll Kabel & Box: `box` (box campuran) → `item` (unit ber-ID unik dengan `produk_id`, `status`, & `kondisi`, serta `length_initial`/`length_remaining`/`roll_status` untuk roll kabel), `cable_usage_entries` (jejak potongan meter per roll untuk audit & refund), dan `stok_jumlah` (`(produk_id, box_id)` untuk mode `tanpa_id`).
   - Checklist Isi Tas (`BagService`): `checklists` menyimpan hasil pengecekan keberangkatan/kepulangan (`KEBERANGKATAN`/`KEPULANGAN`/`TOOLKIT_CHECK`) serta definisi Multi-Tas Kerja Kantor (`BAG_TEMPLATE` berbasis `produk_id`) tanpa memotong stok gudang.
   - Ledger Append-Only: `transaksi` & `transaksi_detail` (`produk_id`, `cable_produk_id`) dengan ID aktivitas harian `AKT-YYYYMMDD-NNNN`, pemisahan `actor_id` vs `recorded_by_id`, `occurred_at` UTC, `stok_minus` / `deficit_meters`, `tx_status`, dan `correction_of_id`. Aksi user (`USER_ACTIVITY_ACTIONS`) disaring otomatis dari feed mutasi barang.
3. **Domain Integrasi Eksternal, Dual WA Gateway, Startup Bersih & Demo (`02`, `03`, `09`, `13`–`19`)**:
   - `api_keys`, `ticket_consumptions`, `ticket_idempotency`, & `ticket_integration_logs` untuk integrasi helpdesk (`/api/tickets/*` & `/api/integrasi/ticket/*`).
   - `wa_config` (4 slot bersaklar ON/OFF + `gateways_json` Dual Gateway khusus `developer`), `wa_thresholds` (per `produk_id` / global, menilai Roll aktif `UTUH + TERBUKA` untuk kabel), `wa_alert_status`, `wa_delivery_logs`, & `audit_logs`.
   - Pada database baru (`is_demo = 0`), hanya `pengaturan`, `wa_config`, dan 4 akun awal yang di-seed; contoh data berada di `DemoDataService` (`is_demo = 1`). *(Tabel `tipe`, `tipe_nilai`, & `request` telah dihapus oleh migrasi `19_v140_remove_tipe_variant.sql`).*

---

## 🔒 3. Desain Autentikasi, Otorisasi, & Zona Waktu

1. **Otentikasi Cookie `HttpOnly`**:
   - `POST /api/auth/login` memverifikasi kata sandi PBKDF2 SHA-256 (100.000 iterasi) dan menerbitkan cookie `fieldops_access`, `fieldops_refresh`, `fieldops_device`, dan `fieldops_session` (`HttpOnly; SameSite=Lax`, ditambah `Secure` di produksi).
   - `authenticate` di Express memvalidasi sesi langsung dari database setiap request—peran tidak pernah dipercaya dari klien maupun `localStorage`.
2. **Penegakan Konfirmasi Bertingkat & Proteksi Hapus**:
   - Operasi destruktif pada Katalog & Stok (`delete_kind`, `delete_product`, `delete_type`, `delete_box`, `delete_item`, `delete_stok_jumlah`) menolak penghapusan di backend apabila masih ada stok aktif/dipesan/rusak (kecuali hapus kategori mode `move_products` yang memindahkan produknya lebih dulu), lalu mewajibkan token konfirmasi Tingkat 3 (`"delete"`). Penyesuaian stok roll kabel (`1` atau `2+` roll) mewajibkan token Tier-2 (`"approve"`).
3. **Kebijakan Zona Waktu (UTC Penyimpanan ↔ WIB Tampilan & Laporan)**:
   - Backend selalu mengunci `process.env.TZ = 'UTC'` dan menyimpan kolom datetime dalam UTC.
   - Seluruh tampilan aplikasi, penomoran harian `AKT-YYYYMMDD-NNNN`, batasan minggu laporan (**Senin 00:00:00.000 WIB – Minggu 23:59:59.999 WIB**), dan serial wall-clock ekspor ExcelJS dikonversi secara deterministik melalui utilitas `timezone.ts` ke `Asia/Jakarta` (WIB).

---

## 🏷️ 4. Siklus Status Barang, Roll Kabel, & Mutasi

### A. Status Unit Item Fisik (`item.status` & `item.kondisi`)
- **Status Unit (`item.status`)**:
  1. `aktif`: Barang tersedia di dalam `box` gudang.
  2. `keluar`: Barang telah diserahkan ke teknisi/pelanggan/keluar gudang atau terpakai lewat integrasi tiket.
  3. *(Nilai historis `dipesan` hanya tersisa untuk kompatibilitas data arsip; tidak lagi dipakai sejak penghapusan fitur `Request` pada `v1.3.5`).*
- **Kondisi Fisik (`item.kondisi`)**: `Baru`, `Baik`, `Perlu Perbaikan`, atau `Rusak`. Item berkondisi `Rusak` tetap tercatat di box namun **dikecualikan** dari hitungan stok tersedia maupun alokasi tiket.

### B. Status Roll Kabel (`roll_meter`) & Konsumsi FIFO
1. `UTUH`: Roll baru masuk (`length_remaining === length_initial`).
2. `TERBUKA`: Roll sudah terpotong sebagian (`0 < length_remaining < length_initial`); diprioritaskan paling pertama (**sisa terkecil dulu**) saat pemakaian FIFO agar sisa roll terbuka habis lebih dahulu sebelum membuka roll `UTUH` terlama.
3. `HABIS`: Sisa roll mencapai `0 m`. Jika terjadi pembatalan/refund tiket, `revertCableUsage` otomatis memulihkan roll asal dari `HABIS → TERBUKA → UTUH` sesuai `cable_usage_entries`. Jika pemakaian melebihi stok gudang, sistem mencatat defisit (`stok_minus = 1`, `deficit_meters`) pada `transaksi` agar muncul di Panel Defisit Dashboard Admin/Developer.

---

## 🌐 5. Pilihan Akses Jarak Jauh (Remote Access)

| Parameter | Opsi A: Cloudflare Tunnel (Direkomendasikan) | Opsi B: VPN Kantor (WireGuard / Tailscale) |
| :--- | :--- | :--- |
| **Kebutuhan IP Publik** | **Tidak Perlu IP Publik** (berjalan mulus di balik CGNAT ISP) | Memerlukan IP publik statis atau server relay VPN |
| **Konfigurasi Port** | **Nol Port Forwarding** di router kantor | Port VPN dibuka di firewall router kantor |
| **Keamanan Database** | MariaDB tetap terisolasi di jaringan internal container | Klien VPN berpotensi menjangkau subnet lokal bila tidak di-isolasi |
| **Sertifikat SSL/HTTPS** | Otomatis HTTPS dari Cloudflare (mendukung kamera scanner & PWA) | Memerlukan sertifikat SSL lokal / self-signed CA |
| **Kemudahan Pengguna** | Cukup buka URL domain HTTPS dari browser/HP mana saja | Wajib menginstal dan mengaktifkan aplikasi VPN sebelum login |
