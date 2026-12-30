# Knowledge Base — Dokumentasi API Route Happy Bouquet v2.0

Dokumen ini mendokumentasikan seluruh rute API backend pada Happy Bouquet v2.0, mencakup modul core dan modul baru (Reseller, Invoice, dan Notifikasi).

---

## 1. STANDAR HEADER & RESPONSE

### Standar Header
* **Content-Type**: `application/json` (atau `multipart/form-data` untuk upload file)
* **Authorization**: `Bearer <JWT_ACCESS_TOKEN>` **ATAU** cookie httpOnly `hb_token` (dual-mode). Storefront/API client memakai Bearer; panel admin memakai cookie. CSRF: request mutasi (POST/PATCH/PUT/DELETE) wajib menyertakan header `X-Requested-With: XMLHttpRequest` (dipakai panel & util `apiFetch`).

### Standar Response Sukses (Format Umum)
```json
{
  "status": true,
  "message": "Pesan deskripsi keberhasilan operasi.",
  "data": { ... } // Berupa objek detail atau array list data
}
```

## Modul Keuangan (Admin)

Semua endpoint di bawah hanya dapat diakses role `admin` dan `super_admin`. Respons memakai format standar pada bagian 1.

### Daftar transaksi
* **URL**: `/api/financial/transactions`
* **Method**: `GET`
* **Query**: `page` (default 1), `limit` (default 20, maksimum 100), `from`, `to` (`YYYY-MM-DD` inklusif), `fund_account_id`, `type` (`credit`/`debit`), `category`, dan `q` (deskripsi/nomor referensi).
* **Data**: `transactions`, `total`, `page`, `limit`, `totalPages`. Item transaksi mencakup akun kas, kategori, tanggal transaksi, metode pembayaran, nomor bukti, dan referensi sumber.

### Ringkasan arus kas
* **URL**: `/api/financial/cash-flow?from=2026-12-01&to=2026-12-31`
* **Method**: `GET`
* **Query**: `from` dan `to` wajib menggunakan format `YYYY-MM-DD`; rentang tanggal inklusif.
* **Data**: `period`, `cash_in`, `cash_out`, `net_cash_flow`, dan `by_category`.
* **Catatan**: laporan menjumlahkan baris ledger yang ditandai sebagai pergerakan kas. Alokasi dana internal dan cadangan upah tidak dihitung sebagai arus kas; laporan ini belum menjadi laporan SPT atau neraca akuntansi tervalidasi.

### Analisis penjualan produk
* **URL**: `/api/reports/products?from=2026-12-01&to=2026-12-31&limit=20`
* **Method**: `GET`
* **Data**: produk terlaris berdasarkan omzet, unit terjual, jumlah order lunas, nilai order rata-rata, HPP, biaya tenaga kerja, laba kotor/bersih, dan margin.
* **Catatan**: hanya order lunas dalam periode yang dipilih; margin tergantung kelengkapan biaya order.

### Catat transaksi manual
* **URL**: `/api/financial/transactions`
* **Method**: `POST`
* **Payload wajib**: `fund_account_id` (integer), `amount` (angka positif), `type` (`credit`/`debit`), `description` (3–1000 karakter).
* **Payload opsional**: `transaction_date` (`YYYY-MM-DD`), `category`, `payment_method`, `reference_number`. Metadata opsional menjaga kompatibilitas klien lama; kategori yang tidak dikirim disimpan sebagai `lainnya`, tanggal memakai tanggal WIB hari ini.

### Ubah atau batalkan transaksi manual
* **URL**: `PATCH /api/financial/transactions/:id` untuk memperbarui satu atau lebih kolom metadata transaksi; baris sumber otomatis tidak dapat diubah.
* **URL**: `DELETE /api/financial/transactions/:id` untuk membalik transaksi manual. Payload opsional: `{ "reason": "Alasan koreksi" }`.
* **Catatan**: perubahan manual menyimpan snapshot nilai sebelum perubahan dan actor. Pembatalan membuat baris pembalikan tertaut dan menyesuaikan saldo dalam transaksi database; baris asal tidak dihapus. Transaksi yang sudah dibalik tidak dapat diedit atau dibalik ulang.

### Standar Response Error (Format Umum)
```json
{
  "status": false,
  "message": "Deskripsi kesalahan yang terjadi.",
  "data": null,
  "error": {
    "code": "ERROR_CODE", // e.g., VALIDATION_ERROR, UNAUTHORIZED, NOT_FOUND
    "message": "Deskripsi kesalahan yang terjadi.",
    "details": [] // Detail error validasi field (opsional)
  }
}
```
> Catatan: seluruh kode di bawah ditulis dengan format respons TERBARU (`status`/`message`/`data`).

---

## 2. MODUL AUTENTIKASI & AKUN

### 2.1 Register Reseller Baru
* **URL**: `/api/reseller/register`
* **Method**: `POST`
* **Auth**: Tidak Butuh (Public)
* **Payload**:
```json
{
  "name": "Sari Flower Shop",
  "email": "sari@flower.com",
  "password": "securepassword123",
  "whatsapp_number": "081234567890",
  "slug": "sari-flower",
  "shop_name": "Toko Bunga Sari",
  "shop_bio": "Penyedia Bouquet Premium di Kota Jakarta"
}
```
* **Respon Sukses (201 Created)**:
```json
{
  "status": true,
  "message": "Pendaftaran reseller berhasil. Akun Anda sedang dalam peninjauan admin.",
  "data": {
    "id": 5,
    "user_id": 12,
    "slug": "sari-flower",
    "shop_name": "Toko Bunga Sari",
    "whatsapp_number": "081234567890",
    "status": "pending_review",
    "tier": "silver"
  }
}
```

### 2.2 Login (Multi-Role)
* **URL**: `/api/auth/login`
* **Method**: `POST`
* **Auth**: Tidak Butuh (Public)
* **Payload**:
```json
{
  "email": "admin@happybouquet.com",
  "password": "password123"
}
```
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Login berhasil",
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MSwicm9sZSI6ImFkbWluIi...",
    "user": {
      "id": 1,
      "name": "Admin User",
      "email": "admin@happybouquet.com",
      "role": "admin"
    }
  }
}
```

---

### 2.3 Pelacakan Order
* **URL**: `/api/orders/track/:orderNumber`
* **Method**: `GET` atau `POST`; endpoint dibatasi rate limiter.
* **Order online (`HB-...`)**: `GET` menampilkan status ringkas; `POST` memerlukan token bukti checkout.
* **Order manual (`ORD-YYYYMMDD-...`)**: hanya `POST`, payload `{ "email": "email-pelanggan@example.com" }`. Email harus cocok dengan email akun pelanggan yang terkait order. Kode/email yang tidak cocok mendapat respons 404 generik.
* **Privasi**: respons manual hanya memuat kode, nama tersamarkan, status, dan ringkasan produk; tidak mengembalikan email, telepon, alamat, atau nominal.

## 3. MODUL INVOICE

### 3.1 Ambil Data Invoice
* **URL**: `/api/invoices/:orderId` (`:orderId` berupa ID numerik order reguler atau kode `HB-...` order publik)
* **Method**: `GET`
* **Auth**: Role `admin` atau `super_admin`
* **Efek**: invoice dibuat saat pertama diminta, lalu PDF/status diperbarui ketika nominal atau status pembayaran berubah.
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Invoice berhasil diambil",
  "data": {
    "id": 1,
    "invoice_number": "INV-2026-06-0001",
    "order_id": 15,
    "public_order_id": null,
    "payment_status": "unpaid",
    "total_amount": 150000.00,
    "pdf_file_path": "storage/invoices/INV_2026_06_0001.pdf",
    "issued_at": "2026-06-13T13:00:00.000Z",
    "createdAt": "2026-06-13T13:00:00.000Z"
  }
}
```

### 3.2 Unduh File PDF Invoice
* **URL**: `/api/invoices/:orderId/download`
* **Method**: `GET`
* **Auth**: Role `admin` atau `super_admin`
* **Respon Sukses (200 OK)**:
  * Mengembalikan file physical binary PDF attachment dengan nama `INV-YYYY-MM-xxxx.pdf` untuk langsung diunduh oleh browser client.
* **Status dokumen**: `unpaid`, `partial`, `paid`, atau `refunded`. Satu nomor invoice dipertahankan per order; PDF menampilkan data pembayaran terbaru dan disimpan privat di `storage/invoices`.
* **Catatan**: dokumen adalah invoice/bukti pembayaran operasional, bukan Faktur Pajak atau hasil pelaporan SPT. Jalankan migrasi `20261231000006-add-invoice-lifecycle.js` sebelum rilis.

---

## 4. MODUL NOTIFIKASI

### 4.1 Ambil Log Notifikasi User
* **URL**: `/api/notifications`
* **Method**: `GET`
* **Auth**: Butuh (Semua User)
* **Query Params**:
  * `page` (default: `1`)
  * `limit` (default: `20`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Notifikasi berhasil diambil",
  "data": {
    "logs": [
      {
        "id": "1",
        "user_id": 5,
        "recipient": "customer@test.com",
        "channel": "in_app",
        "template_code": "order_confirmed",
        "subject": null,
        "body": "Pembayaran untuk pesanan ORD-20260613-001 telah dikonfirmasi.",
        "status": "sent",
        "sent_at": "2026-06-13T13:02:15.000Z",
        "createdAt": "2026-06-13T13:02:15.000Z"
      }
    ],
    "total": 1,
    "page": 1,
    "totalPages": 1
  }
}
```

---

## 5. MODUL LOGS (ADMIN ONLY)

### 5.1 Daftar File Log
* **URL**: `/api/logs`
* **Method**: `GET`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Daftar file log berhasil diambil",
  "data": [
    { "name": "2026-06-13.log", "date": "2026-06-13", "size": 2410 },
    { "name": "2026-06-12.log", "date": "2026-06-12", "size": 850 }
  ]
}
```

### 5.2 Baca Isi File Log per Tanggal
* **URL**: `/api/logs/:date`
* **Method**: `GET`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Path Params**: `date` (format `YYYY-MM-DD`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Isi file log berhasil diambil",
  "data": [
    { "level": "info", "message": "Server started", "timestamp": "2026-06-13T13:00:00.000Z" },
    { "level": "error", "message": "DB connection failed", "stack": "...", "timestamp": "2026-06-13T13:00:05.000Z" },
    { "message": "raw line yang tidak ter-parse", "raw": true }
  ]
}
```

### 5.3 Kirim Log Client (Publik — Rate Limit 300/min)
* **URL**: `/api/logs`
* **Method**: `POST`
* **Auth**: Tidak Butuh (Public)
* **Payload**:
```json
{
  "level": "error",
  "message": "Gagal memuat data pada halaman checkout",
  "meta": { "path": "/checkout", "user_agent": "..." }
}
```

---

## 6. PANEL ADMIN — KELOLA KEMITRAAN RESELLER

### 5.1 Daftar Semua Reseller
* **URL**: `/api/admin/resellers`
* **Method**: `GET`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Query Params**:
  * `status` (e.g. `pending_review`, `active`, `suspended`, `rejected`)
  * `tier` (e.g. `silver`, `gold`, `platinum`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Daftar reseller berhasil diambil",
  "data": [
    {
      "id": 1,
      "user_id": 5,
      "slug": "mawar-indah",
      "shop_name": "Mawar Indah Toko",
      "whatsapp_number": "08123456789",
      "tier": "silver",
      "status": "pending_review",
      "user": {
        "name": "Reseller Mawar",
        "email": "reseller@mawar.com",
        "phone": "08123456789"
      }
    }
  ]
}
```

### 5.2 Setujui (Approve) Reseller
* **URL**: `/api/admin/resellers/:id/approve`
* **Method**: `PATCH`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Akun reseller berhasil disetujui",
  "data": {
    "id": 1,
    "status": "active",
    "approved_at": "2026-06-13T13:04:00.000Z"
  }
}
```

### 5.3 Tolak (Reject) Reseller
* **URL**: `/api/admin/resellers/:id/reject`
* **Method**: `PATCH`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Payload**:
```json
{
  "rejection_reason": "Nomor WhatsApp tidak valid atau tidak aktif."
}
```
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Pendaftaran reseller ditolak",
  "data": {
    "id": 1,
    "status": "rejected",
    "rejection_reason": "Nomor WhatsApp tidak valid atau tidak aktif."
  }
}
```

### 5.4 Detail Reseller
* **URL**: `/api/admin/resellers/:id`
* **Method**: `GET`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Detail reseller berhasil diambil",
  "data": {
    "id": 1,
    "user_id": 5,
    "slug": "mawar-indah",
    "shop_name": "Mawar Indah Toko",
    "whatsapp_number": "08123456789",
    "tier": "silver",
    "status": "active",
    "total_orders": 3,
    "rejection_reason": null,
    "user": { "name": "Reseller Mawar", "email": "reseller@mawar.com", "phone": "08123456789" }
  }
}
```

### 5.5 Suspend Reseller
* **URL**: `/api/admin/resellers/:id/suspend`
* **Method**: `PATCH`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Akun reseller disuspensi",
  "data": { "id": 1, "status": "suspended" }
}
```

### 5.6 Ganti Tier Reseller
* **URL**: `/api/admin/resellers/:id/tier`
* **Method**: `PATCH`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Payload**:
```json
{
  "tier": "gold"
}
```
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Tier reseller berhasil diubah",
  "data": { "id": 1, "tier": "gold" }
}
```

### 5.7 Konfigurasi Harga Berjenjang Produk (Tier Price)
* **URL**: `/api/admin/reseller-tier-prices`
* **Method**: `POST`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Payload**:
```json
{
  "product_id": 2,
  "prices": [
    { "tier": "silver", "reseller_price": 135000 },
    { "tier": "gold", "reseller_price": 120000 },
    { "tier": "platinum", "reseller_price": 110000 }
  ]
}
```
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Harga tier reseller berhasil disimpan"
}
```

### 5.8 Toggle Visibilitas Produk Reseller
* **URL**: `/api/admin/products/:id/resellable`
* **Method**: `PATCH`
* **Auth**: Butuh (Role: `admin`, `super_admin`)
* **Payload**:
```json
{
  "is_resellable": true
}
```
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Otorisasi visibilitas produk reseller berhasil diperbarui."
}
```

---

## 7. PANEL RESELLER — TOKO & PELANGGAN

### 6.1 Ambil Statistik Dashboard Reseller
* **URL**: `/api/reseller/dashboard`
* **Method**: `GET`
* **Auth**: Butuh (Role: `reseller`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Dashboard statistik berhasil diambil",
  "data": {
    "shop_name": "Toko Bunga Indah",
    "tier": "silver",
    "status": "active",
    "total_orders": 14,
    "earnings": {
      "earned": 450000,
      "pending": 90000,
      "total": 540000
    },
    "recent_orders": [ ... ]
  }
}
```

### 6.2 Buat Client CRM Baru
* **URL**: `/api/reseller/clients`
* **Method**: `POST`
* **Auth**: Butuh (Role: `reseller`)
* **Payload**:
```json
{
  "name": "Budi Santoso",
  "phone": "085234567890",
  "email": "budi@gmail.com",
  "address": "Jl. Melati No. 45",
  "city": "Bandung",
  "notes": "Pelanggan loyal, suka buket mawar merah"
}
```
* **Respon Sukses (201 Created)**:
```json
{
  "status": true,
  "message": "Client berhasil ditambahkan",
  "data": {
    "id": 8,
    "reseller_id": 2,
    "name": "Budi Santoso",
    "phone": "085234567890",
    "total_orders": 0
  }
}
```

### 6.3 Buat Order Reseller ke Admin
* **URL**: `/api/reseller/orders`
* **Method**: `POST`
* **Auth**: Butuh (Role: `reseller`)
* **Payload**:
```json
{
  "product_id": 2,
  "quantity": 1,
  "client_id": 8, // opsional jika menggunakan database client CRM
  "client_name": "Budi Santoso",
  "client_phone": "085234567890",
  "client_address": "Jl. Melati No. 45",
  "reseller_notes": "Mohon pita buket diganti dengan warna biru tua",
  "notes": "Pesanan client Budi"
}
```
* **Respon Sukses (201 Created)**:
```json
{
  "status": true,
  "message": "Order reseller berhasil dibuat",
  "data": {
    "id": 25,
    "order_code": "ORD-20260613-025",
    "total_price": 120000.00, // Harga snapshot sesuai tier reseller
    "status": "pending",
    "payment_status": "unpaid"
  }
}
```

### 6.4 Upload Bukti Pembayaran Order Reseller
* **URL**: `/api/reseller/orders/:id/upload-payment`
* **Method**: `POST`
* **Auth**: Butuh (Role: `reseller`)
* **Headers**: `Content-Type: multipart/form-data`
* **Body Form-Data**:
  * `payment_proof`: (File Gambar, Max 5MB)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Bukti pembayaran berhasil diunggah",
  "data": {
    "id": 25,
    "payment_proof_url": "/uploads/payments/pay_ORD_20260613_025_171828.png"
  }
}
```

### 6.5 Ambil Laporan Komisi/Earning Reseller
* **URL**: `/api/reseller/earnings`
* **Method**: `GET`
* **Auth**: Butuh (Role: `reseller`)
* **Query Params**:
  * `status` (e.g. `pending`, `earned`, `cancelled`)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Daftar perolehan margin laba berhasil diambil",
  "data": [
    {
      "id": 1,
      "order_id": 25,
      "reseller_price": "120000.00",
      "public_price": "150000.00",
      "margin_per_unit": "30000.00",
      "total_margin": "30000.00",
      "status": "pending",
      "earned_at": null
    }
  ]
}
```

---

## 8. KATALOG PUBLIK RESELLER (PUBLIC — NO AUTH)

### 7.1 Ambil Detail Toko & Katalog
* **URL**: `/api/catalog/:slug`
* **Method**: `GET`
* **Auth**: Tidak Butuh (Public)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Katalog berhasil diambil",
  "data": {
    "reseller": {
      "shop_name": "Toko Bunga Indah",
      "shop_bio": "Spesialis karangan bunga segar",
      "whatsapp_number": "08123456789",
      "catalogSetting": {
        "accent_color": "#FF6B9D",
        "custom_cta_text": "Pesan via WhatsApp",
        "announcement_text": "Diskon 10% untuk pemesanan pertama!",
        "is_closed": false
      }
    },
    "products": [
      {
        "id": 2,
        "name": "Buket Mawar Premium",
        "price": 150000.00, // Menampilkan harga publik eceran untuk customer
        "photo_url": "/uploads/products/rose.jpg"
      }
    ]
  }
}
```

### 7.2 Ambil Tautan Template WhatsApp Generator
* **URL**: `/api/catalog/:slug/whatsapp-link/:productId`
* **Method**: `GET`
* **Auth**: Tidak Butuh (Public)
* **Respon Sukses (200 OK)**:
```json
{
  "status": true,
  "message": "Link WhatsApp berhasil dibuat",
  "data": {
    "whatsapp_url": "https://wa.me/628123456789?text=Halo+kak+Toko+Bunga+Indah%2C+saya+ingin+pesan%3A%0A%F0%9F%8C%B8+Buket+Mawar+Premium%0A%F0%9F%92%B0+Rp+150.000",
    "message_preview": "Halo kak Toko Bunga Indah, saya ingin pesan:\n🌸 Buket Mawar Premium\n💰 Rp 150.000",
    "reseller_phone": "628123456789"
  }
}
```
