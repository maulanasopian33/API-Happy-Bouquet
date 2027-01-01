# Matriks data produk

[Kembali ke rencana](README.md) · [Delapan field SEO](SEO.md) · [Acuan kode dan pengujian](BUKTI.md)

Analisis mencakup 20 atribut yang ditentukan model `Product`, dua timestamp Sequelize, isi kolom JSON yang digunakan aplikasi, relasi dan parameter integrasi. API menerima objek JSON longgar sehingga pengirim lama dapat memiliki kunci tambahan. Pemeriksaan data lama diperlukan sebelum membatasi bentuknya.

## Respons API yang benar-benar diterima klien

| Jalur | Pemakai | Perbedaan penting |
|---|---|---|
| `GET /api/products` tanpa paginasi | Daftar admin dan klien lama | Array seluruh produk yang diizinkan. Relasi kategori dan kanal, galeri, spesifikasi, kolom rating lama serta status Google Business ikut terkirim. Pada permintaan publik hanya produk aktif, tetapi field internal Google Business juga ada. |
| `GET /api/products?page=1&limit=12` | Katalog, kategori, favorit dan ekspor dengan limit berbeda | `rows, total, page, limit`. Memuat harga, opsi, stok, kategori dan SEO. Tanpa galeri, spesifikasi, agregat ulasan, kanal dan biaya. Pencarian, stok, urutan dan rentang harga diproses bila ada `page` atau `limit`. |
| `GET /api/products/slug/:slug` | Detail toko dan admin | Detail, kategori, kanal, `reviews`, agregat terbit, `related` dan `seo`. ID numerik serta alias lama dapat menunjuk produk yang sama. Storefront mengalihkan ke slug resmi. |
| `GET /api/products/slug/:slug?include_costs=true` | Detail dan Edit Lengkap pada panel | Template biaya hanya untuk admin berwenang. Respons publik uji tanpa parameter biaya tidak memiliki `costTemplates`. |
| `POST /api/products` dan `PUT /api/products/:id` | Kedua jalur editor | Panel memakai JSON dan URL media. Buat memakai skema lokal di controller. Ubah memproses badan permintaan dengan aturan berbeda. Biaya dan kanal disimpan melalui permintaan susulan. |

**Usulan kontrak.** Tentukan respons publik dan admin secara eksplisit. Pertahankan format lama selama migrasi pemakai. Di panel, tambahkan filter status, urutan terbaru, kolom ketersediaan dan ringkasan kelengkapan melalui API berhalaman. Pilih satu sumber harga awal yang dapat digunakan daftar, detail, filter, metadata dan pratinjau. Harga pemesanan tetap dihitung API dari ID pilihan.

## Atribut model

| Field | Panel | Storefront | Penilaian dan tindakan |
|---|---|---|---|
| `id` | Kunci edit, biaya, kanal dan SEO | Keranjang, favorit, pesanan, identitas schema | Terhubung. Pertahankan otomatis. ID saat ini juga dipakai sebagai `sku`. |
| `name` | Buat dan kedua jalur edit | Kartu, H1, keranjang, nama Product dan judul bawaan | Terhubung. Samakan aturan panjang dan spasi di API serta panel. |
| `slug` | Dipakai untuk navigasi. Tidak ada kolom pengubahan | URL, pengalihan, breadcrumb, canonical dan sitemap | Sebagian. POST mengabaikan slug masukan dan membentuknya dari nama. PUT menerima perubahan dan membuat alias. Tampilkan URL, salin tautan, cek benturan dan beri peringatan sebelum mengubahnya. |
| `description` | Editor teks | Isi detail, deskripsi bawaan, JSON-LD dan ringkasan LLM | Terhubung. FE menyaring dua teks uji tertentu, ekspor LLM memakai data mentah. Tinjau konten sebelum terbit dan gunakan aturan yang sama. |
| `price` | `sellingPrice`, ringkasan margin dan daftar | Harga dasar ditambah opsi awal, harga terpilih di keranjang | Sebagian. Panel menampilkan Rp100.000, pembeli melihat Rp125.000 karena Medium menambah Rp25.000. Beri label “Harga dasar” dan “Harga pilihan awal”. Jangan menyebutnya harga terendah tanpa membandingkan opsi. |
| `photo_url` | Pemilih media dan kartu. Saat edit, pratinjau awal memakai path mentah | Foto utama, sosial, Product dan sitemap | Sebagian. Path relatif gagal di pratinjau edit bila origin terpisah. Pakai `getMediaUrl` secara konsisten, sediakan peringatan foto rusak. |
| `category_id` | Pilihan kategori. Wajib di wizard, dapat dikosongkan di pengaturan | Kategori, filter, nama pilihan dan produk terkait | Sebagian. Selaraskan kewajiban saat publikasi. Gunakan tipe opsi eksplisit agar ganti nama kategori tidak mengubah aturan harga atau menyembunyikan opsi. |
| `type` | `ready` dan `preorder` | Label, filter, jadwal dan `Offer.availability` | Terhubung. Bedakan stok fisik, siap dipesan dan waktu merangkai. |
| `preorder_duration` | Diperiksa di wizard, pemeriksaan berbeda di Pengaturan | Hari persiapan, tanggal minimum, keranjang dan checkout | Sebagian. API uji menerima pre-order tanpa durasi. Wajibkan bilangan bulat positif untuk pre-order. Kosongkan untuk ready. |
| `is_active` | Aktif atau Draft. Default aktif | Produk nonaktif tidak tersedia dan tidak diekspor | Sebagian. Tipe UI mencantumkan lebih banyak status daripada boolean API. Usulkan draf awal, tampilkan perbedaan terbit dan dapat diindeks. |
| `gallery_urls` | Tambah dan hapus. Tidak ada pengurutan khusus atau alt per foto | Galeri detail dapat dipilih. Kartu daftar hanya menerima foto utama | Sebagian. Tanpa foto utama, galeri bisa menyelamatkan detail tetapi tidak kartu. Tambahkan aksi jadikan utama, susun urutan dan alt. |
| `variants` | Ukuran dan pembungkus | Ukuran, pembungkus, pelengkap dan harga | Berisiko hilang saat disimpan. Lihat rincian di bawah. |
| `specifications` | Komposisi dan dimensi | Komposisi, dimensi dan perawatan untuk bunga | Berisiko hilang saat disimpan. Jangan ganti field tersembunyi atau kosong dengan contoh. |
| `stock` | Angka absolut dikirim setiap kali edit | Ketersediaan, batas kuantitas dan penawaran | Kritis. Data lama dapat menimpa perubahan stok baru. Pisahkan koreksi stok dari edit konten dan tolak penulisan versi lama. |
| `rating`, `review_count` | Input manual dan antrean moderasi sekaligus | Detail memakai agregat ulasan yang diterbitkan. Kartu tidak menerima agregat | Dua sumber berbeda. Hapus input manual dari editor. Gunakan agregat terverifikasi, termasuk untuk kartu jika ditampilkan. Hindari nilai contoh saat jumlah nol. |
| `gbp_posted`, `gbp_posted_at` | Indikator dan waktu publikasi bila ada | Tidak dibutuhkan pembeli | Internal. Tampilkan status terkini dan kegagalan ke petugas. Keluarkan dari respons publik. |
| `gbp_post_name` | Didefinisikan dalam tipe, dipakai layanan saat memperbarui kiriman | Tidak dibutuhkan pembeli | Internal. Jangan membuat input ID kiriman untuk admin umum. |
| `gbp_location` | Pilihan lokasi di wizard jika Google Business terhubung. Ada informasi lokasi di detail | Tidak dipakai halaman produk | Sebagian. Bersama `gbp_post` dibentuk oleh wizard, tidak diteruskan oleh `useProduct`. Pisahkan lokasi publik toko dari ID lokasi integrasi. |
| `createdAt`, `updatedAt` | Informasi waktu dan urutan | `updatedAt` ikut menghitung `lastmod` lewat ekspor | Otomatis. Perubahan pada ulasan atau kebijakan yang mengubah halaman perlu ikut dipertimbangkan untuk tanggal publikasi. |

## Isi JSON dan relasi

| Data | Yang berfungsi | Kesenjangan dan tujuan |
|---|---|---|
| `variants.sizes[]` | `id`, `name`, `stems`, `diameter`, `priceModifier` di panel. FE dan API menerima `label` lama. | Gunakan ID stabil. Opsi pertama valid menjadi pilihan awal. Beri kontrol urutan dan pratinjau harga. Hindari mengisi jumlah tangkai otomatis pada produk nonbunga. |
| `variants.wrappings[]` | `name`, `color` dan ID yang dinormalisasi API. | FE memilih berdasarkan nama sebelum mencari ID. Dua nama sama dapat mengarah ke ID pertama. Gunakan ID sebagai nilai kontrol, tampilkan nama serta warna dan cek duplikasi. |
| `variants.addons[]` | `id`, `name`, `price` dipakai FE, keranjang dan perhitungan order. | Editor tidak memiliki pengelolaan pelengkap. Kedua jalur simpan membentuk ulang `variants` tanpa `addons`. Sediakan tambah, ubah, nonaktifkan serta pelestarian ID. |
| `specifications.composition[]` dan `dimensions[]` | `label` dan `value` tampil pada detail. | Contoh mawar, bahan pembungkus dan ukuran muncul pada wizard kosong. Mulai kosong, pilih templat hanya bila sesuai. |
| `specifications.careInstructions[]` | FE membaca `step`, `title`, `description` saat kategori mengandung kata “bunga”. | Tidak ada editor. Simpan saat ini dapat menghapus instruksi. Tambahkan daftar langkah berurutan dan opsi aktif sesuai jenis produk. |
| `category` dan `related` | Nama kategori, maksimum empat produk aktif satu kategori dengan stok positif. | Otomatis. Jangan memaksa admin memilih produk terkait satu per satu. Pertimbangkan pilihan manual hanya bila dibutuhkan. |
| `orderChannels`, `ProductOrderChannel.store_url` | API menyimpan pasangan ID dan URL. Tombol muncul untuk kanal aktif dengan URL yang didukung. WhatsApp menggunakan pengaturan toko. | Panel melewati daftar kosong. Validator meminta minimal satu kanal. Izinkan `[]` untuk melepas semua, bedakan dari tidak diubah dan tampilkan tautan akhir. Ikon kanal belum dipakai di tombol. |
| `costTemplates` | API mendukung `material`, `labor`, `overhead`. Checkout mengambil salinan biaya untuk pesanan baru. | Panel menafsirkan nama “Bahan xJumlah”, menggabungkan jasa dan melewatkan overhead. Sinkronisasi menghapus yang tidak dikenali. Simpan ID biaya, hubungan bahan dan jumlah secara eksplisit. Jangan hapus baris asing. Hitung semua komponen dan periksa hasil setiap operasi. |
| `reviews` | Admin memoderasi, detail menghitung seluruh ulasan terbit dan menampilkan maksimal 10 terbaru. | Antrean admin dibatasi 100 terbaru. Tambahkan paginasi dan filter menunggu bila volume meningkat. Jaga agar jumlah agregat tidak dibatasi 10. |
| `seo` | Dibaca bersama detail dan daftar berhalaman. Editor memakai endpoint tersendiri berdasarkan ID. | Sertakan status SEO di daftar admin. Tampilkan hasil akhir dan cegah kehilangan perubahan. [Analisis lengkap](SEO.md). |

## Data yang terlihat seolah tersedia

- `strike_price` dipetakan menjadi `originalPrice` dan elemen harga coret ada di kartu. Model produk ini tidak memasok `strike_price`. Tentukan kebutuhan diskon produk dahulu. Kupon saat checkout tidak otomatis berarti harga produk dicoret.
- `recipe`, `baseCost`, `laborCost` dan `sellingPrice` merupakan representasi panel. Biaya tersimpan dalam template, harga jual dasar di `price`. Hindari menambah kolom duplikat.
- `gbp_post` merupakan perintah integrasi pada simpan produk. Jalur pengelolaan Google Business terpisah perlu dibedakan dari perintah ini. Keberhasilan unggah langsung ke Google belum diuji.
- Ucapan, jumlah pembelian, tanggal dan slot pengiriman adalah pilihan pelanggan di keranjang. Nilainya tidak perlu disimpan sebagai atribut produk master.
- `SKU` bisnis, kode GTIN, stok per kombinasi, alt setiap foto, serta tanda “siap terbit” belum ada sebagai field khusus. Tambahkan sesuai kebutuhan riil. Jangan mengisi identitas dagang atau ulasan buatan.

## Validasi dan keandalan

Pengujian admin lokal menerima harga 0 serta stok −1 pada PUT dan menolak POST multipart berisi harga teks dengan 422. Jalur JSON normal panel berhasil. `src/validators/productValidator.js` mendefinisikan aturan lain, tetapi rute produk memanggil controller dengan skema buat tersendiri. Tetapkan satu skema buat dan satu turunan untuk pembaruan parsial, validasi kondisi akhir setelah penggabungan, dokumentasikan dukungan unggah, dan bedakan kesalahan input, konflik, data hilang dan kegagalan layanan.

Daftar admin saat ini mengunduh semua produk dan memotong halaman di browser. Pemanggil penghapusan massal menampilkan sukses sebanyak ID yang dipilih meski fungsi mengembalikan hasil campuran. Gunakan hasil per ID untuk menampilkan jumlah yang benar. Rute SPA produk tidak membatasi tombol seperti API yang mensyaratkan admin atau super_admin untuk menulis. Samakan tampilan dengan hak pengguna tanpa mengurangi pemeriksaan di server.
