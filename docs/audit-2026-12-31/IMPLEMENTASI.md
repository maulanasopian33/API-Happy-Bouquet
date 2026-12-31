# Hasil implementasi CR-0014

31 Desember 2026 · [Audit awal](README.md) · [Spesifikasi](../specs/CR-0014.md)

## Status

Perubahan telah diuji di lingkungan lokal. Belum ada tag deploy, migrasi pada basis data produksi, pengiriman pesan kepada pelanggan, transaksi uang, atau publikasi Google Business.

| Bagian | Hasil yang dapat diperiksa |
| --- | --- |
| Checkout | Dua tahap Web, jalur cepat WhatsApp dan konsultasi terpisah. Keranjang baru mengalahkan bukti lama. Ada pilihan penerima hadiah, pickup, promo dan jadwal WIB. Aplikasi menyimpan maksimum 20 bukti per perangkat selama tujuh hari. |
| Transaksi | POST /api/orders/quote menghitung pilihan dan harga tanpa reservasi. POST /api/orders/public memeriksa ulang versi estimasi, stok gabungan, jadwal, kuota dan kunci idempotensi. Konfirmasi nominal baru memerlukan tinjauan ulang. |
| Panel pesanan | Nomor HB dan ID numerik memiliki detail masing-masing. Filter dan paginasi bekerja pada kedua sumber. Admin menyepakati ongkir, memeriksa pembayaran, mengonfirmasi DP dan pelunasan, mencatat refund dan memilih pengembalian stok. |
| Keuangan | Kredit atau debit kas, waktu dan pelaku tersimpan dalam transaksi order. Invoice merinci ongkir, promo dan pengembalian. Biaya produksi adalah salinan estimasi saat checkout. Biaya aktual dan saldo bank tetap perlu rekonsiliasi. |
| Pengingat | Worker setiap menit menangani kedaluwarsa dan membuat notifikasi internal satu jam sebelum batas bayar untuk pelanggan yang menyetujui. Admin mengirim WhatsApp secara manual dan menandainya di panel. |
| Pelacakan dan ulasan | Pelacakan tamu tanpa bukti tidak memberi rincian pembayaran. Token dikirim di badan POST. Pembeli terverifikasi bisa mengulas satu kali per produk pada pesanan selesai dan lunas. Admin meninjau dari detail produk. Hanya publikasi yang dihitung dalam rating. |
| Katalog | Gunakan parameter page dan limit (maksimum 100), q, category_id, stock, min, max, sort dan ids. Respons berpaginasi berisi rows, total, page dan limit. Detail slug menyertakan maksimal empat rekomendasi dan sepuluh ulasan terbaru. |
| SEO | Panel Pengaturan → SEO mengatur halaman statis dan profil lokasi. Detail produk dan edit kategori memuat editor tersendiri. GET, PUT dan DELETE /api/admin/seo/{scope}/{key} membaca, memperbarui dan mereset metadata. Hak akses admin diperlukan. |
| Penerbitan | HTML SSR, metadata sosial, JSON-LD, sitemap, robots dan Markdown memakai data toko dan kebijakan indeks yang sama. Noindex untuk halaman privat, pencarian dan filter. Blog, tautan sosial, promo dan pengembalian secara bawaan menunggu pilihan indeks dari pengelola. |
| Analitik | Periode menurut WIB, tahapan berdasarkan sesi yang bisa dikaitkan, konversi lunas dan penerimaan setelah pengembalian. Metrik per kanal menggunakan kelompok pesanan menurut tanggal dibuat. Tidak ada nilai minimum atau skor contoh. Pengukuran Web Vitals dan hit cache aktual memerlukan instrumentasi di hosting. |

## Verifikasi

- MySQL 8.4.3 terisolasi, Redis lokal dan Node 26.13.1. Semua 43 migrasi berhasil dari basis data kosong sampai migrasi 20261231000008. Uji peningkatan salinan basis data produksi masih diperlukan untuk menilai variasi skema dan data lama.
- API pada commit 4cdd1cc lulus build dan 198 tes di 25 suite dari arsip Git. Setelah perincian PDF di 0470f47, build dan dua suite terkait lulus 29 tes termasuk promo, pelunasan dan refund. Jest berjalan serial. Angka kedua mencakup tes yang dijalankan ulang.
- Panel 0923f62 lulus build dan 41 tes. Storefront 710b1cc lulus build dan 40 tes. Build menggunakan dependensi lokal yang tersedia, tanpa deploy. Peringatan ukuran chunk panel dan sourcemap tidak menggagalkan build.
- Chrome desktop dalam emulasi ponsel 360 × 750. Checkout Web memakai ID pengiriman 13 digit dan checkout WhatsApp berikutnya menghasilkan dua nomor berbeda. Halaman pulih setelah reload. Fokus berada pada H2 tahap kedua. Lebar dokumen 360 piksel. Pelacakan bukti transaksi pertama masih berfungsi setelah pembelian kedua.
- Sesi admin simulasi membuka pesanan numerik serta HB dari daftar, menerima DP dan pelunasan, memulai produksi, menyelesaikan pesanan, memoderasi ulasan dan mengubah judul SEO. Ulasan, rating dan judul baru tampil di HTML anonim. Judul baru tampil di llms-full.txt.
- Sitemap XML berhasil diparsing. Semua 22 URL pada data simulasi memberi HTTP 200, tepat satu canonical yang cocok dan index. Satu gambar unik berhasil dimuat. Produk dengan varian awal Rp125.000 menampilkan nilai yang sama pada halaman, penawaran JSON-LD dan Markdown. Produk nonaktif atau noindex tidak tercantum. Jalur /produk lama, ID produk dan kategori numerik memberi 301. Slug tak dikenal memberi 404. Saat API dihentikan, empat berkas crawler dan detail produk memberi 503.
- Pengujian memakai endpoint Upstash tiruan tanpa layanan cloud aktif. Log mencatat kegagalan baca cache. HTML diuji dengan pengambilan data baru. SMTP tidak diaktifkan. Tidak ada uji akses pembaca layar atau studi pembeli lintas usia.

## Pengukuran katalog

Supertest pada aplikasi lokal dengan MySQL, satu pemanasan dan 20 permintaan serial per skenario. P95 adalah hasil ke-19 setelah pengurutan. Ukuran adalah byte badan respons. Angka ini tidak memperhitungkan jaringan produksi, latensi penyimpanan gambar atau beban serentak.

| Produk | Permintaan | Kueri SQL | Byte | p95 |
| ---: | --- | ---: | ---: | ---: |
| 20 | Halaman pertama, 12 item | 3 | 5.997 | 9,8 ms |
| 5.000 | Halaman pertama, 12 item | 3 | 5.999 | 32,2 ms |
| 20 | Minimum Rp90.000, harga naik | 3 | 5.997 | 10,8 ms |
| 5.000 | Minimum Rp90.000, harga naik | 3 | 5.999 | 112,3 ms |
| 20 | Detail dan rekomendasi | 5 | 2.147 | 10,8 ms |
| 5.000 | Detail dan rekomendasi | 5 | 2.147 | 16,3 ms |

Pengurutan harga menggunakan JSON_TABLE. Jika trafik filter harga bertambah, periksa EXPLAIN pada data produksi sebelum menambah indeks atau kolom harga terhitung. Ekspor katalog membaca data per 100 item dan masih merangkai berkas di memori.

## Urutan rilis

1. Buat cadangan basis data dan storage privat. Pastikan MySQL mendukung JSON_TABLE. Uji migrasi dan pencatatan kas pada salinan staging. Cek seeder akun capital, pemetaan keuangan dan skema invoice. Jangan melakukan rollback yang mengecilkan ID kurir atau membuang bukti pembayaran yang sudah ada.
2. Jalankan migrasi yang tertunda melalui Sequelize CLI dengan konfigurasi produksi yang diverifikasi. Startup API tidak menjalankan migrasi otomatis. Rilis API terlebih dahulu, kemudian panel dan storefront. Bangun artefak Sharp pada platform hosting.
3. Verifikasi origin HTTPS resmi, API_PUBLIC_URL untuk gambar relatif Google Business, NUXT_API_URL, CORS, kredensial Upstash, worker, pengaturan kas, dan akun admin. Jangan salin nilai simulasi ke produksi.
4. Atur profil toko, koordinat, jam per hari, zona tarif, hari libur, batas waktu, kuota slot dan metode pembayaran yang sudah disepakati. Konfirmasi ketentuan pengembalian yang saat ini memuat 30 menit dan 20% sebelum memilih index. Isi tanggal kebijakan yang benar. Periksa jalur dan gambar Google Business sebelum menerbitkan.
5. Periksa dari sesi anonim dan perangkat nyata. Lakukan uji keyboard, pembaca layar dan pembeli lintas usia. Ukur cache, gambar dan Web Vitals di hosting. Verifikasi URL produksi dengan Search Console, Rich Results Test dan Schema Markup Validator setelah rilis. Pengindeksan dan pengutipan oleh mesin pencari tetap ditentukan masing-masing layanan.
