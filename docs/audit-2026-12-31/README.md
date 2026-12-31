> **Pembaruan 31 Desember 2026** · Lihat [implementasi, hasil tes dan urutan rilis](IMPLEMENTASI.md). Temuan di bawah menggambarkan kondisi awal sebelum perbaikan.

# Audit HappyBouquet · 31 Desember 2026

**Rekomendasi rilis — tunda perluasan checkout Web dan promosi berbayar sampai hambatan P0 teratasi.** Pesanan pertama dapat dibuat. Masalah terbesar muncul ketika admin hendak memprosesnya, kurir baru dipilih, permintaan diulang, atau pelanggan kembali berbelanja.

Audit mencakup API Express/Sequelize, storefront Nuxt, dan panel admin Vue. Semua contoh pesanan, harga, alamat dan angka hasil simulasi memakai data sintetis. Tidak ada pesanan produksi, pengiriman pesan, perubahan aplikasi, atau perubahan konfigurasi produksi.

**Urutan baca** · [Risiko transaksi](#1-risiko-transaksi) · [Checkout](#2-checkout-dan-aksesibilitas) · [Fitur](#3-fitur-dan-skala) · [Halaman](#4-inventaris-seo) · [Panel dan DB](#5-pengelolaan-seo-dari-panel) · [Schema dan GEO](#6-json-ld-dan-geo) · [Crawler](#7-sitemap-robots-dan-llms) · [Verifikasi](#8-verifikasi-dan-batas-audit)

## 1. Risiko transaksi

P0 menghambat penjualan atau pemrosesan. P1 berisiko mengubah keputusan pembeli, data operasional atau visibilitas halaman. P2 diterapkan berdasarkan kebutuhan terukur. Nomor baris merujuk pada salinan kerja saat audit. Awalan API, FE dan Panel menunjukkan repo yang berbeda.

| Prioritas | Bukti dan dampak | Perbaikan dan uji penerimaan |
| --- | --- | --- |
| **P0 · Admin tidak bisa membuka pesanan publik** | API `src/services/orderService.js:98,136–165` mengirim ID berbentuk `HB-…`. Panel `src/views/order/OrderListView.vue:132` membuat tautan dari ID itu. `OrderDetailView.vue:306,344` mengubahnya dengan `Number()`. Hasilnya `NaN`, sehingga URL permintaan menjadi `/orders/NaN`. Dikonfirmasi melalui kode dan konversi ID uji. | Pertahankan ID rute sebagai string, pisahkan tampilan berdasarkan `is_public`, tampilkan seluruh item, kartu, kontak, alamat, jadwal, ongkir dan saldo. Uji dua jenis ID dari daftar sampai detail dan kembali. |
| **P0 · Bukti lama memblokir transaksi baru** | FE `components/CheckoutForm.vue:162–227,322,443–479` memulihkan bukti sampai tujuh hari, kemudian mendahulukan tampilan sukses. Setelah membeli Mawar, saya menambah Pita dan membuka checkout. Keranjang berisi Pita tetapi halaman menampilkan bukti Mawar tanpa formulir. Terjadi pada kedua kanal. | Dahulukan keranjang yang berisi barang. Tampilkan bukti sebelumnya sebagai tautan atau halaman terpisah. Tambahkan “Pesan lagi” dan “Salin nomor”. Uji pesanan kedua, muat ulang, dan bukti kedaluwarsa. Pastikan nomor kedua berbeda. |
| **P0 · Kurir tambahan gagal** | Panel `src/views/settings/StoreSettingView.vue:100` memakai `Date.now()`. API `migrations/20261221000001-add-public-order-checkout-fields.js:9` menyimpan `INTEGER`. ID uji 13 digit lolos validasi lalu MySQL 8.4 mode ketat menolak `shipping_option_id`. HTTP 500 terulang. ID 1 berhasil. | Pilih satu tipe ID. Paling ringan untuk data lama, migrasikan kolom ke BIGINT serta batasi API dan panel pada bilangan bulat positif yang aman di JavaScript. Validasi saat simpan pengaturan. Uji kurir lama dan baru hingga data tersimpan utuh. |
| **P0 · Pengulangan serentak bisa gagal** | API `tests/public_order.test.js:119–135` mendapat 201 dan 500 untuk dua permintaan identik. Log mencatat deadlock. `src/services/publicOrderService.js:184–230,290–295` mengunci pencarian kunci sebelum dan sesudah produk, lalu menangani konflik unik saja. Tidak ada bukti dua order berhasil dibuat. | Pertahankan batas unik dan sidik payload. Untuk deadlock, ulangi seluruh transaksi yang sudah dibatalkan secara terbatas, baca kembali hasil berdasarkan kunci, lalu verifikasi sidik payload. Uji paralel harus mengembalikan 201 dan 200, satu order dan satu pengurangan stok. Payload berbeda dengan kunci sama harus 409. |
| **P0 bila DP aktif · Pelunasan terputus** | API `src/routes/orderRoutes.js:41–45` menyediakan konfirmasi awal dan pelunasan. Panel `src/composables/useOrder.ts:49–66` dan `OrderDetailView.vue:164–195` hanya menangani konfirmasi awal. Status `partial` tidak punya aksi pelunasan. API melarang selesai sebelum lunas. | Sediakan aksi pelunasan untuk order publik parsial, status dan waktu bayar, serta pengaman klik ganda. Uji `unpaid → partial → paid`, produksi dan selesai. Selama belum siap, tawarkan pembayaran penuh saja jika sesuai keputusan toko. |
| **P1 · Daftar admin menghilangkan order** | API `src/services/orderService.js:66–132` menerapkan offset pada pesanan biasa saja, menggabungkan, lalu memotong lagi. Uji dua order publik dengan limit 1 memberi ID yang sama di halaman 1 dan 2, total 1. | Gabungkan ID dan waktu kedua sumber sebelum paginasi, gunakan urutan stabil saat waktu sama, hitung total kedua tabel. Uji data campuran lebih dari dua halaman tanpa duplikasi atau kehilangan. |
| **P1 · Nilai pembayaran dan laporan dapat berbeda** | API `src/services/orderService.js:179–205,313–317` keluar lebih awal untuk order publik. Cabang snapshot biaya dan kas order biasa tidak dijalankan. WhatsApp menyimpan ongkir nol, Web menyimpan estimasi. Rute admin belum menyediakan penetapan ongkir final atau pengisian alamat hasil chat. | Simpan kesepakatan akhir sebelum mencatat pembayaran, hitung ulang sisa, catat pembayaran dan jurnal sekali per transaksi. Rekonsiliasi total pesanan, penerimaan riil, pembatalan dan refund. Periksa bukti kas terpisah untuk DP dan pelunasan. |

**Yang sudah berjalan.** Checkout tamu, label isian, isi otomatis, validasi nomor Indonesia, pengaturan jadwal H+1 WIB, durasi pre-order terlama, cek stok antarvarian, perhitungan harga di server, transaksi stok, tanda terima, pelacakan dan batas permintaan sudah tersedia. API menjadwalkan pelepasan reservasi setelah 24 jam lewat `src/workers/publicOrderWorker.js`. Periksa eksekusi worker di hosting karena uji lokal memakai aplikasi Express langsung.

**Catatan pengujian DP.** Tes langsung ke service di `tests/public_order.test.js:213–225` mengharapkan `partial` tetapi mendapat `paid`. Pembuat data uji di baris 39–52 tidak memberi `channel`. Nilai bawaan `Web` ditambahkan oleh Zod di controller, sehingga pemanggilan langsung melewatkan pemilihan metode bayar. Pada uji HTTP dengan Web, subtotal Rp100.000 + ongkir Rp15.000 menghasilkan DP Rp57.500 dan sisa Rp57.500. Konfirmasi melalui service memberi `partial`, kemudian `paid` setelah pelunasan. Perjelas kontrak service dan perbaiki data uji tanpa melonggarkan aturan pembayaran.

## 2. Checkout dan aksesibilitas

**Alur sekarang** · Detail produk → tambah ke keranjang → lanjut ke checkout → pilih kanal. Web meminta lima isian, pilihan pengiriman dan pembayaran, kemudian konfirmasi. WhatsApp biasanya meminta dua isian, membuat order dan menahan stok sebelum pengguna membuka chat. Bila jadwal antarbarang berbeda, pengguna WhatsApp perlu menentukan satu jadwal. Keduanya masih menggunakan konfirmasi pembayaran manual.

| Konfirmasi pada 360 × 800 | Checkout setelah menambah barang baru |
| --- | --- |
| ![Navigasi bawah menutupi bagian tengah tombol pembuatan pesanan](konfirmasi-360.png) | ![Keranjang berisi satu barang tetapi halaman masih menampilkan tanda terima sebelumnya](keranjang-baru.png) |

**Temuan interaksi yang terukur**

- Pada posisi awal langkah ketiga di Chrome 360 × 800, tombol setinggi 48 px mulai di y=718. Pusat tombol mengenai tautan “Lacak” pada bilah tetap. Menggulir membuat tombol dapat digunakan. Nominal DP dan sisa ada sekitar y=1.145, setelah tombol. Sumber FE `components/CheckoutForm.vue:652–706` dan `components/header/MobileBottomBar.vue:9–35`. Sembunyikan bilah saat checkout atau gunakan satu area aksi yang memperhitungkan batas aman layar. Tempatkan total, nilai bayar sekarang dan sisa tepat sebelum aksi.
- Setelah Enter pada “Lanjut”, fokus tetap di tombol pada langkah dua, di y=830 saat tinggi layar 800. Tab berikutnya menuju “Ubah”, melewatkan kurir dan pembayaran. Setelah ganti langkah atau kembali, arahkan fokus ke judul langkah dengan `tabindex="-1"` atau isian pertama, umumkan perubahan dan pastikan kontrol terlihat. Saat formulir kosong, fokus sudah benar menuju nama. Rujukan [urutan fokus W3C](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) dan [pemberitahuan formulir](https://www.w3.org/WAI/tutorials/forms/notifications/).
- Pada langkah pertama tidak ditemukan luapan horizontal di lebar 320, 360, 768 dan 1.366 px. Font isian 16 px. Axe pada langkah ketiga menandai kecocokan nama tombol keranjang dan area di luar landmark. Periksa `HeaderMain.vue:69` saat jumlah barang tampil, gunakan nama seperti “Buka keranjang, 1 barang” dan tempatkan pengumuman dalam landmark. Ini sinyal untuk verifikasi manual.

### Alur sederhana yang disarankan

1. **Pilih buket.** Perlihatkan harga pilihan yang bisa dibeli, ketersediaan dan tanggal paling awal. Pertahankan kartu ucapan opsional. Jadwal awal boleh dipilih sekali dan dibawa ke checkout. Pertahankan “Tanya via WhatsApp” untuk konsultasi tanpa reservasi.
2. **Kontak dan pengiriman.** Minta nama pemesan dan WhatsApp. Beri pilihan “Kirim sebagai hadiah” untuk nama dan telepon penerima yang berbeda, tanpa meminta data yang sama dua kali. Gabungkan alamat, kurir, tanggal dan slot. Tampilkan “Sabtu, 9 Januari 2027” beserta WIB. Jika jadwal bertentangan, jelaskan di samping pemilih tanggal. Tampilkan ketidaktersediaan kurir sebelum pengguna mengetik panjang.
3. **Periksa dan buat pesanan.** Satukan pilihan DP atau penuh dengan ringkasan dan tautan ubah per bagian. Beri tahu sejak awal bahwa admin akan mengonfirmasi ongkir dan pembayaran di WhatsApp. Contoh teks untuk data uji, “Estimasi Rp115.000 · DP Rp57.500 · Sisa Rp57.500”. Tombol “Buat pesanan”. Bila harga atau ongkir berubah, perlihatkan selisih dan minta persetujuan baru.
4. **Bukti dan pelacakan.** Tampilkan “Menunggu pembayaran”, batas reservasi, salin nomor, lanjut ke chat dan lacak. Saat kembali, baca status terbaru. Pelacakan saat ini hanya menyajikan progres produksi, belum membedakan pembayaran parsial dan lunas (`src/controllers/publicOrderController.js:127–166`, FE `pages/tracking.vue:4–13`). Gunakan tautan privat atau verifikasi sebelum memperluas detail. Hindari mengirim nomor order dan query pelacakan ke analitik pihak ketiga (`plugins/ga-router.client.ts:65–71`).

Jalur cepat WhatsApp tetap dua isian dalam kondisi normal. Tulis “Buat pesanan lalu lanjut ke WhatsApp” dan jelaskan penahanan stok sebelum tombol. Pisahkan dari “Tanya admin”. Jika pengunjung belum siap memesan, jangan membuat reservasi dari konsultasi.

**Uji penerimaan UX.** Libatkan pembeli baru, orang berusia lanjut, pengguna keyboard dan pembaca layar. Minta mereka membeli hadiah, mengganti tanggal, memperbaiki nomor salah, mengulangi saat jaringan putus dan membeli lagi. Catat penyelesaian tanpa bantuan, waktu tiap tahap dan titik berhenti. Ulangi pada zoom 200%, jaringan lambat dan kondisi stok berubah. Jangan menyimpulkan kemudahan bagi semua kelompok dari skor otomatis saja.

## 3. Fitur dan skala

| Urutan | Fitur dan batas lingkup awal | Ukuran keberhasilan |
| --- | --- | --- |
| 1 · Operasi | Selesaikan P0. Satukan daftar order, bedakan publik dan internal. Beri filter “Menunggu konfirmasi”, “Perlu pelunasan”, “Kirim hari ini” dan “Reservasi hampir habis”. Catat siapa yang mengonfirmasi, waktu dan nominal. | Semua order bisa ditemukan, diproses dan direkonsiliasi tanpa membuka DB. |
| 2 · Pengiriman | Kelola zona, biaya, pickup bila tersedia, hari libur, batas waktu dan kapasitas per slot. Cek kuota di server saat membuat reservasi dan lepaskan saat batal. Mulai dari zona toko yang sudah disepakati. | Dua pembeli yang memilih slot terakhir tidak bisa sama-sama mendapat kepastian. Toko bisa menonaktifkan slot tanpa deploy. |
| 3 · Harga dan produk | Gunakan ID varian yang stabil, simpan nama dan harga saat transaksi sebagai bukti. FE `utils/checkout.ts:67–99` masih mengirim pilihan berdasarkan teks, dan API `publicOrderService.js:55–120` mencocokkan nama serta memisahkan pelengkap dengan koma. Dukung konfigurasi data lama sementara. | Ganti nama ukuran atau pelengkap tidak merusak pesanan lama. Perubahan harga meminta konfirmasi ulang. |
| 4 · Komunikasi | Tampilkan estimasi sebelum kirim, penanda ongkir belum final, instruksi pembayaran, pemberitahuan status dan pengingat menjelang kedaluwarsa bila pelanggan menyetujui. Promo saat ini berupa kode untuk admin di `pages/promo.vue`. Bila diskon otomatis dibutuhkan, hitung di API dan tampilkan sebelum DP. | Harga dan status sama di ringkasan, tanda terima, panel dan pelacakan. Satu kejadian hanya menghasilkan satu notifikasi. |
| 5 · Pertumbuhan | Tambahkan ulasan dari transaksi selesai dengan moderasi, halaman kategori atau momen yang punya koleksi nyata, lalu pencarian dan filter di API. Pertimbangkan pembayaran otomatis setelah pencatatan manual dan refund stabil. | Ulasan dapat ditelusuri ke transaksi. Katalog dan detail tetap ringan saat jumlah produk bertambah. |

**Skala katalog.** `composables/useProductDetail.ts:9–25` meminta seluruh katalog aktif sekaligus detail slug untuk memilih empat rekomendasi. `useProducts.ts`, halaman katalog, pemeriksaan ulang sebelum checkout, sitemap dan katalog LLM juga mengambil daftar penuh. API `src/services/productService.js:7–20` memakai `findAll` tanpa paginasi. Pisahkan kebutuhan secara bertahap.

- Sajikan detail beserta maksimum empat produk terkait, atau rute rekomendasi terbatas. Tambahkan opsi paginasi dan filter di server dengan kontrak yang tetap melayani klien lama. Berikan proyeksi ringkas untuk kartu dan sitemap. Jangan memotong sitemap atau validasi keranjang ketika menambah paginasi.
- Periksa hanya ID barang keranjang lewat perhitungan estimasi server. Pada submit, verifikasi kembali harga, tarif, pilihan, stok dan versi estimasi dalam transaksi. Jangan percaya nominal yang dikirim browser. Uji perubahan ongkir setelah pengguna membuka langkah terakhir.
- Jalankan uji katalog kecil dan besar. Catat jumlah query, ukuran respons dan persentil ke-95 waktu respons. Detail satu produk seharusnya tidak mengunduh semua produk. Tambahkan indeks hanya setelah memeriksa pola kueri dan rencana eksekusi.

**Analitik perlu dibersihkan sebelum dipakai menilai konversi.** API `src/controllers/analyticsController.js:399–404,464–481,575–619,665–717` mengisi sebagian data kosong dengan angka acak, menetapkan minimal 120 kunjungan, memakai contoh kampanye dan persentase kanal tetap, dan menjumlahkan nilai order tanpa memfilter status pembayaran. Nilai order yang dibatalkan bisa masuk ke pendapatan. Gunakan nol atau “Belum ada data”, pisahkan nilai pesanan, uang diterima, refund dan saldo. FE `checkout_complete` saat ini berarti order tercatat, bukan bukti uang diterima.

Ukur rasio sesi yang menambah barang → membuka checkout → berhasil membuat order → membayar. Pisahkan Web dan WhatsApp. Catat kesalahan per langkah, pengulangan, waktu konfirmasi, reservasi batal dan pembelian ulang. Gunakan identitas analitik internal yang tidak mengungkap nomor pelacakan, alamat, ucapan atau telepon. Kaitkan konversi pembayaran dengan pencatatan server.

## 4. Inventaris SEO

Pemeriksaan mencakup seluruh 19 berkas di `pages/`, alias pelacakan, variasi produk dan query. `composables/useSeo.ts:27–105` sudah menghasilkan title, description, canonical, robots, Open Graph, Twitter Card dan tag verifikasi lewat SSR. Pada data uji, **11 halaman yang boleh diindeks memakai deskripsi global persis sama**. Kolom “Global” berarti deskripsi mengikuti pengaturan toko. Judul umumnya tetap ditentukan di kode halaman.

| Rute | Respons atau metadata saat audit | Keputusan yang disarankan |
| --- | --- | --- |
| `/` | 200 · Global · Florist, LocalBusiness, Organization dan FAQPage | Indeks. Fokus toko, kategori unggulan, lokasi dan layanan yang terverifikasi. |
| `/products` | 200 · judul dan deskripsi khusus di kode | Indeks. Beri pengaturan panel sendiri dan tautan koleksi. |
| `/products?page=2` | 200 · isi berbeda, canonical ke halaman pertama | Pertahankan `page` pada canonical dan tambahkan nomor halaman pada judul. Gunakan tautan HTML berikut dan sebelumnya. |
| `/products?cat=…`, `q`, `sort`, `stock`, `min`, `max` | Filter di browser, canonical mengabaikan query | Koleksi bernilai tinggi mendapat URL mandiri. Pencarian dan kombinasi filter bebas dikeluarkan dari indeks. Pengurutan yang setara dapat memakai canonical bersih. |
| `/category/[id]` | 302 ke `/products?cat=…` tanpa halaman kategori sendiri | Jika ada konten unik, buat `/category/{slug}` SSR dengan H1, intro, daftar produk, breadcrumb, canonical dan tautan internal. Alihkan URL lama secara permanen. |
| `/products/[slug]` | 200 · nama, deskripsi, gambar dan stok dari produk · Product dan BreadcrumbList | Indeks produk aktif. Izinkan override metadata. Pertahankan produk habis sementara dengan status yang akurat. |
| `/products/1` | 200 · produk sama dengan slug tetapi canonical berbeda | Redirect 301 ke slug resmi. Tangani slug seluruhnya angka secara eksplisit. Simpan redirect saat nama berubah. |
| Produk nonaktif atau tidak dikenal | Uji menghasilkan 404 | Pertahankan 404 jika tidak ada pengganti. Pastikan gangguan DB/API memakai 5xx, karena `productController.js:66–73` mengubah semua kegagalan menjadi 404. |
| `/about` | 200 · Global · FAQPage | Indeks. Cerita dan bukti proses pembuatan lokal. |
| `/contact` | 200 · Global · StoreInfo | Indeks. Nama, petunjuk lokasi, jam, peta, kanal dan layanan konsisten dengan beranda. |
| `/faq` | 200 · Global · FAQPage | Indeks. Beri jawaban ringkas terkait waktu, DP, pengiriman dan pesanan kustom. |
| `/shipping` | 200 · Global | Indeks. Jelaskan zona, tarif, durasi, pengecualian dan batas waktu. |
| `/returns` | 200 · Global · belum di sitemap | Indeks setelah memverifikasi janji solusi 30 menit dan kompensasi 20% di isi halaman. Tambahkan ke sitemap. |
| `/privacy` dan `/terms` | 200 · Global · keduanya di sitemap | Tetap dapat ditemukan. Pisahkan deskripsi, tanggal berlaku dan penanggung jawab revisi. |
| `/promo` | 200 · Global · teks kosong bila tidak ada promo | Indeks bila ada manfaat berkelanjutan. Bila hanya keadaan kosong berkepanjangan, gunakan noindex dan keluarkan dari sitemap. |
| `/blog` | 200 · Global · “Artikel baru sedang disiapkan” | Noindex hingga artikel benar-benar tersedia. Dahulukan halaman layanan dan produk. |
| `/links` | 200 · Global · daftar kanal | Noindex bila hanya penghubung media sosial. Indeks hanya jika ada konten unik. |
| `/checkout`, `/account` | 200 · noindex, nofollow | Pertahankan dan kunci di sistem. Hindari cache bersama. |
| `/tracking`, `/lacak-pesanan` | 200 · alias · noindex, nofollow | Gunakan satu alamat utama. Pastikan kedua jalur tidak masuk sitemap, query order tidak masuk canonical atau analitik. |
| `/wishlist` | 200 · noindex, follow | Pertahankan untuk konten lokal personal. |
| `/maintenance` | 200 · noindex, nofollow · middleware memakai 302 saat pemeliharaan | Pertahankan halaman bantuan. Untuk pemeliharaan singkat, pertimbangkan respons 503 dan Retry-After pada URL asal. |

**Bukti teknis.** FE `pages/products/index.vue:17–37,136–161` memotong hasil per 12 item dan memakai tombol JavaScript. Fungsi `update()` menghapus `page` sebelum menggabungkan nilai baru, sedangkan `useSeo` selalu membangun canonical dari `route.path`. Uji 14 produk aktif membuktikan halaman kedua punya canonical ke halaman pertama. Lihat [panduan paginasi Google](https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading).

## 5. Pengelolaan SEO dari panel

**Sudah tersimpan di DB.** Tabel `StoreSettings` memakai key unik dan value teks. API `GET /api/settings` dapat dibaca publik dan `PUT /api/settings` dibatasi admin/super admin. Controller dan service mengizinkan sembilan kunci SEO. Panel `src/views/settings/StoreSettingView.vue:673–708` hanya menampilkan empat input SEO, yaitu judul, deskripsi, URL dasar canonical dan gambar OG. Kata kunci, kode verifikasi Google/Bing, arahan robots dan ringkasan LLM ada di kontrak, tetapi tidak ada input masing-masing di tab itu. `seo_llms_summary` tidak dibaca oleh kedua generator LLM.

**Belum tersedia.** Tidak ditemukan penyimpanan override SEO per rute, produk atau kategori, maupun profil lokasi terstruktur. Mengubah nama dan deskripsi barang saat ini mengubah konten dagang sekaligus metadata. Mengetik judul langsung pada halaman Nuxt mengalahkan nilai global. Menambah input saja tidak cukup karena Zod dan `src/services/settingService.js:7–43` membatasi key.

### Desain minimum yang disarankan

| Sumber | Data dan aturan | Pemakaian |
| --- | --- | --- |
| `StoreSettings` yang sudah ada | Nama merek, origin HTTPS resmi, pola judul, deskripsi dan gambar bawaan, verifikasi, ringkasan LLM, profil lokasi tervalidasi | Dipakai ulang untuk beranda dan nilai bawaan. Jangan simpan salinan metadata setiap produk di satu blob. |
| Tabel baru `SeoEntries` | `scope` = page, product atau category. `target_key` = kunci rute stabil seperti `shipping` atau ID entitas dalam bentuk string. Keduanya wajib dan unik sebagai pasangan. Kolom opsional `title`, `description`, `og_title`, `og_description`, `og_image`, `image_alt`, `index_policy`, `canonical_path`, `updated_by`, `updated_at`. | Nilai kosong mewarisi bawaan. API memvalidasi keberadaan entitas saat simpan dan menangani entri saat dihapus. Gunakan ID tetap agar penggantian slug tidak menghilangkan SEO. |
| Data produk dan kategori | Harga aktif, varian, stok, foto, kategori, masa produksi dan ulasan terverifikasi | Satu perhitungan untuk kartu, detail, JSON-LD dan ekspor. Jangan minta admin mengetik ulang harga atau rating di tab SEO. |
| Riwayat URL | Jalur lama unik dan tujuan resmi selama perubahan slug diizinkan | Redirect 301 satu langkah. Cegah tujuan yang melingkar. API `src/services/productService.js:100–105` sekarang dapat menghitung ulang slug saat nama berubah. |

**Kontrak usulan.** Tambahkan metadata terbit pada respons detail produk dan kategori. Sediakan pembacaan berdasarkan kunci halaman statis, misalnya `GET /api/seo/pages/shipping`. Untuk pengeditan, `PUT /api/admin/seo/:scope/:key` dengan otorisasi admin, validasi input, pratinjau, simpan dan reset ke bawaan. Kunci halaman sistem tidak bisa diubah menjadi index. Batasi canonical manual ke jalur situs yang valid dan hindari HTML atau skrip mentah dari panel.

**Urutan nilai.** Aturan halaman sistem → override entitas → pola judul dan deskripsi dari data entitas → nilai global. Untuk judul lengkap dari admin, jangan menambahkan merek dua kali. Normalisasi URL menggunakan satu origin produksi dan jalur resmi. Jalur produk, kategori, gambar, sitemap dan LLM harus menggunakan pembentuk URL yang sama.

**Penerbitan.** Tambahkan tab “SEO & pratinjau” pada edit produk dan kategori, daftar halaman di pengaturan dan satu formulir “Profil toko & area layanan”. Tunjukkan dari mana setiap nilai diwarisi. Pratinjau hasil pencarian dan kartu berbagi adalah perkiraan. Simpan pengaturan per bagian agar data contoh rekening, testimoni dan lokasi tidak ikut tersimpan saat editor hanya mengubah judul (`StoreSettingView.vue:55–89,148–160`).

**Pemisahan data.** Respons publik pengaturan saat ini masih membawa JSON rekening lengkap bila tersimpan. Pada uji lokal nomor sintetis ada di respons HTTP sebelum FE menyaring ke nama bank. Pisahkan data admin dari proyeksi publik di API. Jangan menaruh nomor rekening, kredensial, kontak pelanggan atau catatan internal di metadata, cache publik, sitemap atau dokumen LLM.

**Cache.** `nuxt.config.ts:41–85` mengatur SWR beranda 24 jam, produk 1 jam, banyak halaman 7 hari. Belum ditemukan invalidasi otomatis yang terhubung ke simpan produk/pengaturan. Setelah transaksi berhasil, invalidasi hanya halaman terdampak beserta sitemap dan dokumen LLM yang relevan. Perubahan stok juga harus memicu pembaruan. Pertahankan Upstash. Uji dari sesi anonim baru tanpa deploy, termasuk kasus kegagalan invalidasi dan pemulihan. Tentukan target waktu publikasi bersama pengelola.

## 6. JSON-LD dan GEO

GEO di sini mencakup dua kebutuhan, yaitu **pencarian lokal** dan **kemudahan menemukan serta mengutip informasi toko melalui mesin pencari generatif**. Keduanya membutuhkan fakta publik yang konsisten.

| Sinyal | Bukti | Tindakan |
| --- | --- | --- |
| Harga dan varian | Pada Buket Pita sintetis, harga dasar Rp100.000 dan satu ukuran wajib menambah Rp25.000. SSR detail, keranjang, serta order WhatsApp menyebut Rp125.000. Kartu, `Product.offers.price` dan `llms-full.txt` menyebut Rp100.000. FE `ProductDetailPage.vue:11–23,128–141`, `ProductCard.vue:24`, `useSeo.ts:144–169`. | Pakai penawaran yang dapat dibeli dan sama dengan pilihan awal di halaman. Untuk beberapa ukuran, tampilkan “Mulai dari” hanya bila harga terendah tersedia. Jika varian punya identitas dan URL stabil, pertimbangkan [ProductGroup dan hasVariant](https://developers.google.com/search/docs/appearance/structured-data/product-variants). |
| Stok, rating dan gambar | Detail membuat Product, Offer dalam IDR dan BreadcrumbList. Uji mencakup ready, pre-order, habis dan tanpa foto. Produk tanpa foto memakai `/default.png` sebagai OG dan gambar schema. Rating tampil jika nilai dan jumlah positif. Field rating dan jumlah ulasan bisa diisi saat pembuatan produk. | Gunakan foto produk asli dalam URL absolut. Bila foto tidak ada, tandai produk untuk dilengkapi dan hindari menyatakan gambar generik sebagai foto barang. Tampilkan rating yang dapat dibuktikan dan sama dengan konten halaman. Beri identitas tetap untuk produk dan penjual. Lihat [pedoman penawaran produk](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing). |
| Lokasi dan jam | `useSeo.ts:112–141` memakai Florist, LocalBusiness dan Organization dengan satu ID. Jam JSON-LD selalu 08.00–21.00 setiap hari meski DB uji menampilkan Senin–Jumat 09.00–17.00. Kecamatan, provinsi dan kode pos tertulis langsung dalam kode. `useStoreSettings.ts` mengganti alamat yang tidak mengandung “Leuwiliang”. Panel memiliki nilai contoh Jakarta yang dapat ikut tersimpan. | Satu profil toko yang disetujui pemilik untuk footer, kontak, schema, LLM dan Google Business Profile. Simpan alamat terstruktur, zona waktu Asia/Jakarta, jam per hari dan libur, tautan peta, koordinat terverifikasi, area kirim dan profil resmi. Gunakan `Florist` dengan `@id` stabil, `PostalAddress`, `geo`, `openingHoursSpecification`, `hasMap`, `areaServed` dan `sameAs` sesuai fakta. Jangan menebak koordinat atau membuka alamat privat. [Pedoman bisnis lokal Google](https://developers.google.com/search/docs/appearance/structured-data/local-business). |
| Tautan Google Business Profile | Cabang opsional API `src/services/productService.js:70–73,114–116` membentuk `/produk/{slug}` dan memakai domain lama bila `APP_URL` kosong. Uji `/produk/buket-mawar` menghasilkan 404, sedangkan `/products/buket-mawar` 200. Tidak dilakukan pengiriman posting. | Pakai pembentuk URL resmi yang sama. Tambahkan 301 untuk tautan lama yang sudah terbit. Periksa tujuan CTA dan gambar sebelum publikasi. |
| FAQ dan isi halaman | FAQPage terbentuk pada beranda, tentang dan FAQ. FAQ beranda membatasi empat pertanyaan sesuai tampilan. Google mengumumkan penghentian tampilan hasil kaya FAQ dalam [pembaruan dokumentasi Search](https://developers.google.com/search/updates). | Pertahankan tanya jawab yang membantu pembeli. Pusatkan schema pada FAQ yang benar-benar terlihat dan terpelihara. Prioritaskan produk, breadcrumb dan data toko. |

**Konten lokal yang berguna.** Mulai dengan satu halaman pengiriman dan kontak yang menjawab wilayah mana yang dilayani, kapan buket siap, cara menghitung ongkir, cara memesan hadiah, serta kebijakan saat penerima tidak ada. Kaitkan ke produk yang tersedia. Tulis halaman wilayah tambahan bila ada perbedaan layanan, bukti dan konten yang nyata. Hindari membuat banyak halaman yang hanya mengganti nama kota.

**Contoh pengisian panel untuk ditinjau pemilik**

| Target | Judul | Deskripsi |
| --- | --- | --- |
| Beranda | HappyBouquet — Buket untuk Wisuda dan Hadiah di Leuwiliang, Bogor | Pilih buket, tulis kartu ucapan dan tentukan jadwal pengiriman. Pesan tanpa akun dan konfirmasikan ongkir melalui WhatsApp. |
| Pengiriman | Jadwal dan Ongkir Buket dari Leuwiliang — HappyBouquet | Lihat pilihan pengiriman dan waktu persiapan setiap buket. Untuk beberapa produk, jadwal mengikuti waktu persiapan terlama. |
| Produk | {Nama produk} — HappyBouquet | {Ciri produk yang benar} untuk {momen yang sesuai}. Lihat pilihan ukuran, harga dan tanggal paling awal sebelum memesan. |

Render contoh dengan data aktual. Hilangkan bagian yang kosong dan pastikan merek tidak ditambahkan dua kali. Cantumkan tanggal perubahan yang nyata pada kebijakan. Nilai keberhasilan dari kueri relevan dan pesanan terkonfirmasi, tanpa menjanjikan posisi atau kutipan AI.

## 7. Sitemap, robots dan LLMs

### Sitemap

1. **Satu origin resmi.** Di `server/routes/{sitemap.xml,robots.txt,llms.txt,llms-full.txt}.ts` origin dibuat dari header permintaan. Di `useSeo.ts:31–36` origin berasal dari pengaturan. Pada uji lokal canonical menuju domain toko sedangkan sitemap dan LLM menuju host lokal dengan HTTPS. Normalisasi origin per lingkungan, satu garis miring dan URL gambar absolut. Daftarkan satu domain resmi untuk produksi.
2. **Perbaiki gambar.** `server/routes/sitemap.xml.ts:25–33` menambahkan `/uploads/` pada path yang sudah memuat `public/uploads/`. Hasil uji `/uploads/public/uploads/products/buket.png`. Penggantian string `/api` juga dapat memotong awalan host `https://api.…`. Gunakan fungsi URL seragam seperti `composables/useProducts.ts:70–76` serta escape XML untuk semua URL dan teks.
3. **Isi yang stabil.** Uji menghasilkan 22 URL dari delapan halaman tetap dan 14 produk aktif. Tambahkan `/returns` dan kategori yang siap. Singkirkan redirect, noindex dan data uji sebelum publikasi. `lastmod` statis sekarang selalu waktu permintaan. Gunakan waktu perubahan bermakna atau hilangkan. Jika API katalog gagal, generator sekarang menghasilkan sitemap 200 tanpa seluruh produk. Simpan salinan terakhir yang valid, catat kegagalan, atau kembalikan 503 bila belum ada salinan. [Panduan sitemap Google](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).
4. **Uji regresi.** Parse XML sungguhan. Untuk setiap URL, periksa status akhir 200, satu canonical yang sesuai, indexability dan gambar yang bisa dimuat. Coba nama dengan karakter khusus, penghapusan produk dan kegagalan API.

### Robots dan kebijakan crawler

- `server/routes/robots.txt.ts:11–21` memblokir `/tracking` dan `/maintenance` yang juga memakai noindex. `/checkout/` serta `/account/` tidak sama dengan rute tanpa garis miring. Alias pelacakan tidak tercakup. Untuk halaman publik yang harus dikeluarkan dari indeks, izinkan crawler membaca noindex. Lindungi data pribadi melalui kontrol akses. [Penjelasan Google tentang noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing).
- Aturan khusus GPTBot, ChatGPT-User, PerplexityBot dan beberapa bot lain berisi `Allow: /`. Grup khusus tidak otomatis mewarisi pembatasan grup umum. Hapus grup berulang bila kebijakan sama atau tulis ulang batas yang diperlukan dalam masing-masing grup. Cek aset yang dibutuhkan untuk render sebelum memblokir `/api/`. [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html).
- **Keputusan pemilik yang perlu dicatat.** Pisahkan izin penelusuran dari penggunaan untuk pelatihan. OAI-SearchBot mengikuti grup umum jika tidak diberi grup tersendiri. GPTBot saat ini diizinkan secara eksplisit. Jika toko menginginkan pencarian saja, pengelola dapat mengizinkan OAI-SearchBot dan menolak GPTBot. Jangan mengubah kebijakan tanpa keputusan pemilik. [Dokumentasi crawler OpenAI](https://developers.openai.com/api/docs/bots).
- Verifikasi produksi melalui inspeksi URL langsung di Search Console dan log CDN untuk crawler terverifikasi. Periksa beranda, produk, gambar, robots dan sitemap. Dari koneksi audit, tujuh URL menerima tantangan HTTP 403. Hasil ini tidak membuktikan Googlebot diblokir. Hindari membuka seluruh proteksi situs untuk mengatasi satu pengujian.

### llms.txt dan llms-full.txt

Keduanya sudah tersedia sebagai Markdown dinamis di FE. Profil, kontak, klaim legalitas, area pengiriman, kategori dan jam masih ditulis langsung di kode. Dokumen lengkap mengambil harga dasar dan stok dari API serta memakai cache satu jam. Dokumen ringkas dan robots memiliki cache satu hari. Klaim “real-time” perlu disesuaikan. Teks ringkasan yang dimasukkan ke DB uji tidak muncul pada keduanya.

- Gunakan `seo_llms_summary` yang ditinjau admin sebagai ringkasan, lalu ambil profil terverifikasi, tautan canonical, pengiriman, retur, FAQ dan katalog. Tinjau klaim NIB, jangkauan kurir, QRIS dan garansi sebelum ditampilkan. Pastikan tautan kategori benar-benar berisi produk.
- Buat dokumen lengkap dari proyeksi data produk publik yang sama dengan SSR. Cantumkan kapan harga diperbarui, status pre-order dan rujukan ke halaman harga terkini. Batasi ke entitas yang sengaja diterbitkan. Jangan memuat data transaksi. Periksa tautan dan karakter Markdown setelah edit.
- `llms.txt` adalah [usulan format](https://llmstxt.org/). Google menjelaskan bahwa [penelusuran dan fitur generatifnya tidak memerlukan berkas khusus](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide). Utamakan halaman HTML yang terbaca, tepat dan bisa dirayapi. Jangan menjadikan ketersediaan berkas sebagai jaminan kutipan.

## 8. Verifikasi dan batas audit

**Cakupan 31 Desember 2026 WIB.** Graf Graphify menjadi peta awal, lalu kode dan salinan kerja aktual menjadi dasar temuan. API `f9c7e3f`, FE `3fe03eb`, Panel `0dc95f7` adalah commit dasar. Ada perubahan lokal dan berkas belum terlacak, termasuk empat migrasi PublicOrders, service, worker dan utilitas Google Business panel. Kesimpulan berlaku untuk salinan kerja tersebut. API yang dijalankan menggunakan CommonJS `.js` sesuai `package.json`.

| Pemeriksaan | Hasil |
| --- | --- |
| API dan DB | Build lulus dengan konfigurasi uji. Seluruh **35 migrasi** berhasil pada DB MySQL 8.4 kosong terpisah. Pada pemeriksaan awal tanpa Redis, 181/189 tes lulus. Setelah Redis lokal aktif, **187/189 tes** lulus dalam 25 dari 26 suite, dijalankan dengan `npm test -- --runInBand`. Dua kegagalan checkout dijelaskan di bagian 1. |
| Storefront | **36/36 tes** lulus dan build Nuxt berhasil. Untuk browser, salinan aplikasi terhubung ke Express dan MySQL lokal dengan 14 produk aktif dan satu nonaktif. Upstash produksi tidak dihubungkan. SWR, invalidasi dan waktu propagasi aktual belum dibuktikan. |
| Panel | Build gagal TS2345 di `src/lib/googleBusinessPost.ts:105` pada `startDate.year` yang bisa bernilai undefined. Perbaiki penyempitan tipe dan uji tanggal kosong. Pada Node 26.13.1, tes awal 18/30 karena `localStorage.clear()` tidak tersedia. Dengan `NODE_OPTIONS=--no-experimental-webstorage` seluruh **30/30 tes** lulus. Pemeriksaan panel dilakukan dari kode, build dan pengujian, tanpa login sebagai admin. |
| Browser dan HTTP | Chrome melalui Playwright, keyboard, axe, 34 URL lokal termasuk seluruh template, alias, kondisi error dan berkas crawler. HTML awal dan blok JSON-LD diperiksa terpisah dari DOM setelah JavaScript. Web dan WhatsApp menghasilkan HTTP 201 lokal. Chat tidak dikirim dan pembayaran riil tidak dilakukan. |
| Produksi | GET ke `/`, `/products`, `/checkout`, `/robots.txt`, `/sitemap.xml`, `/llms.txt` dan `/llms-full.txt` dari jaringan audit menerima 403 “Just a moment…”. Status indeks, akses bot terverifikasi, data Search Console, kelayakan hasil kaya dan Core Web Vitals pengguna riil belum diketahui. |

**Lighthouse mobile, satu pengukuran lokal per rute setelah Redis aktif**

| Rute | Performa | Aksesibilitas | Praktik terbaik | SEO | LCP | TBT | CLS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Beranda | 61 | 100 | 100 | 100 | 8,0 dtk | 290 ms | 0 |
| Produk uji dengan ukuran wajib | 68 | 100 | 100 | 100 | 5,3 dtk | 240 ms | 0,001 |
| Checkout kosong | 95 | 100 | 100 | 69 | 1,4 dtk | 210 ms | 0,077 |

Nilai SEO checkout turun karena noindex yang memang dikehendaki. Pengujian otomatis pada checkout kosong tidak menjangkau masalah fokus, DP, tombol dan pembelian ulang. Skor SEO 100 pada produk tetap meloloskan beda harga. Gambar uji sekitar 688 KB dan ikon sekitar 133 KB. FE `components/product/ProductPhoto.vue:16–26` memakai sumber gambar tunggal. Uji ukuran responsif, kompresi, gambar utama prioritas tinggi, serta pengaruh skrip pihak ketiga dengan foto dan jaringan aktual sebelum menetapkan sasaran performa.

**Catatan analitik.** Plugin `plugins/ga.client.ts` tetap memuat Google Analytics pada salinan lokal. Jejak jaringan Lighthouse menunjukkan permintaan `/g/collect` menerima 204 pada ketiga halaman. Trafik uji dari host `127.0.0.1` mungkin muncul di properti toko. Pisahkan hostname produksi dari pengujian pada laporan dan aktifkan ID analitik hanya pada lingkungan yang sesuai. Tidak ada akses ke dasbor untuk memastikan event yang diproses.

### Urutan pelaksanaan

1. **Sebelum rilis checkout.** Selesaikan build panel, identitas pesanan, keranjang baru, ID kurir, retry serentak dan konfirmasi pembayaran. Verifikasi order biasa dan publik dari browser hingga panel. Pastikan reservasi dan pembukuan dapat direkonsiliasi.
2. **Sebelum kampanye.** Perbaiki posisi tombol dan fokus, selaraskan harga, matikan angka simulasi, verifikasi crawler produksi, perbaiki canonical, sitemap dan profil lokasi. Uji satu produk nyata dengan [Rich Results Test](https://search.google.com/test/rich-results) serta [Schema Markup Validator](https://validator.schema.org/).
3. **Pengembangan berikutnya.** Susun spesifikasi panel SEO, migrasi dan kontrak API. Uji alur edit → terbit → invalidasi → SSR → sitemap → LLM dari sesi anonim. Setelah itu ukur kebutuhan kuota pengiriman, ulasan dan paginasi berdasarkan transaksi nyata.

Laporan ini merupakan hasil audit. Rancangan tabel, endpoint, teks dan urutan implementasi masih berupa usulan.
