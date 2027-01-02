# CR-0025 — Pembayaran dan invoice pesanan toko

## Alur
- Admin memilih jenis instruksi per metode di Ongkir & pembayaran. Kenali metode lama Bank Transfer. Hanya rekening aktif dengan bank, nomor dan nama pemilik yang lengkap dapat dipilih. Pertahankan angka nol di depan.
- Setelah validasi keranjang dan jadwal, tampilkan rekening, pemilik, nominal DP atau penuh dan tombol salin. Bila tidak ada rekening, arahkan ke metode lain atau bantuan toko. Jangan membuat pesanan transfer tanpa tujuan yang valid.
- Simpan referensi pilihan terverifikasi pada pesanan. Sesudah checkout Web buka halaman pembayaran. Pertahankan alur WhatsApp dan keputusan ongkir oleh admin.
- Halaman pembayaran dan invoice dapat dibuka kembali dari pelacakan pada perangkat pemesan. Tampilkan item, opsi, status, subtotal, promo, ongkir, total, pembayaran terverifikasi dan sisa dari API. Invoice dapat dicetak atau disimpan sebagai PDF. Gunakan nomor HB sebagai dasar nomor invoice, terpisah dari invoice manual ORD.
- Tidak ada konfirmasi otomatis dari pelanggan. Saat lunas, batal, kedaluwarsa, pengembalian dana, atau rekening sudah dinonaktifkan, jangan arahkan pembeli ke transfer. Setelah DP dikonfirmasi tagih hanya sisa.

## Batas akses dan pengujian
- Jangan publikasikan nomor melalui pengaturan umum atau pelacakan anonim. Hanya kirim rekening aktif pada estimasi transfer yang valid dan instruksi pesanan dengan bukti yang sesuai. Jangan taruh bukti di URL, log, analytics atau invoice. Jangan tampilkan data internal toko. Tidak ada indeks atau cache halaman privat.
- Uji metode lama, konfigurasi tidak lengkap, perubahan tujuan, nominal, pengiriman ulang, privasi dan status di API. Periksa panel, checkout, pemuatan ulang, tautan tanpa bukti, tombol salin serta hasil cetak pada data uji.
