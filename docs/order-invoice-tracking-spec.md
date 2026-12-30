# Spesifikasi Invoice dan Pelacakan Order Manual

## Tujuan

Menerbitkan PDF invoice yang tetap berguna sebelum dan sesudah pembayaran, mendukung pesanan reguler maupun checkout publik, serta memungkinkan pelanggan melacak order manual tanpa membuka data hanya berdasarkan kode yang mudah ditebak.

## Temuan

- Tabel `Invoices` saat ini hanya menghubungkan order reguler, dan invoice/PDF baru dibuat setelah pembayaran lunas.
- `PublicOrders` menyimpan item, pembayaran DP, dan sisa pembayaran, tetapi belum memiliki relasi invoice.
- Tracking storefront hanya mengenali `HB-...`; kode order manual `ORD-...` tidak memenuhi pola FE maupun endpoint publik.
- Endpoint tracking publik dibatasi rate limiter. Kode order manual berurutan sehingga tidak boleh menjadi satu-satunya bukti untuk mengambil detail pesanan.
- PDF invoice disimpan di direktori privat dan diunduh melalui endpoint terautentikasi; sifat privat ini harus dipertahankan.

## Keputusan

- Satu nomor invoice dan satu PDF aktif dipakai per pesanan. Dokumen menampilkan tagihan belum lunas, DP/sebagian, lunas, atau dana dikembalikan sesuai data pembayaran terkini. PDF diperbarui ketika nominal atau status pembayaran berubah.
- Invoice publik dibuat saat panel meminta detail atau PDF, sehingga pesanan lama juga dapat dilayani. `Invoices` mendukung relasi tepat ke salah satu `Orders` atau `PublicOrders`; migrasi mempertahankan invoice lama sebagai lunas.
- `order_id` harus eksplisit nullable untuk invoice publik. Migrasi 000007 memperbaiki database yang sudah menandai migrasi 000006 selesai tetapi masih memiliki `order_id NOT NULL` atau constraint duplikat.
- PDF menampilkan rincian dan status pembayaran, namun secara eksplisit bukan Faktur Pajak dan tidak mengklaim memenuhi SPT atau dokumen fiskal resmi.
- Tracking manual memakai `POST /api/orders/track/:orderNumber` dan email pelanggan yang tersimpan sebagai verifikasi tambahan. `GET` tetap hanya untuk `HB-...`; kode dan email yang tidak cocok mendapat respons generik yang sama. Endpoint tetap dibatasi rate limiter.
- Data tracking manual dibatasi pada kode, nama yang disamarkan, status pengerjaan/pembayaran, dan ringkasan produk; email, telepon, alamat, dan nominal tidak pernah dikembalikan.
- Panel memandu tahap pengerjaan secara berurutan: konfirmasi pembayaran, mulai pengerjaan, lalu tandai selesai. Pembatalan ditawarkan hanya pada status yang diizinkan. Tidak dibuat histori transisi palsu.

## Cakupan

- API: migrasi invoice, model/service/controller/routes, dokumen PDF profesional, serta validasi dan pengujian pelacakan manual.
- Panel: invoice paid/unpaid/partial/refunded untuk semua jenis order, unduh PDF tersimpan, serta kontrol status pengerjaan yang jelas dan responsif.
- Storefront: menerima kode `ORD-...`, menampilkan verifikasi email hanya untuk order manual, menyajikan instruksi/error yang aksesibel, dan tetap memakai bukti checkout untuk order `HB-...`.

## Kriteria penerimaan

1. Order manual belum lunas dapat memiliki invoice tersimpan berstatus tagihan; setelah dibayar, nomor invoice tetap dan PDF berubah menjadi bukti lunas.
2. Order publik mendukung invoice yang menampilkan total, pembayaran DP/sisa, dan status terkini, termasuk pesanan lama yang belum mempunyai invoice.
3. Invoice PDF mudah dibaca, memakai data order aktual, tersimpan privat, dan tidak mengaku sebagai Faktur Pajak.
4. `ORD-YYYYMMDD-...` dapat dilacak di `/tracking`/`/lacak-pesanan` hanya dengan email yang cocok; kode saja atau email yang salah tidak mengungkap data.
5. Pelacakan `HB-...` dan checkout yang sudah ada tetap bekerja.
6. Panel hanya menawarkan langkah status yang valid, dengan penjelasan dan aksi sentuh yang nyaman pada layar ponsel.
7. Tidak menambah dependency; migrasi harus dijalankan sebelum deploy.

## Di luar cakupan

- Nomor Faktur Pajak, penghitungan PPN/PPh, e-Faktur, pelaporan SPT, pembayaran online, pengiriman email invoice, dan audit histori status.
- Mengubah aturan pembayaran, harga, stok, atau jurnal kas.
