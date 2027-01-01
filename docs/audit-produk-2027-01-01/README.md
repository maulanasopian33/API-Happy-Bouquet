# Audit produk HappyBouquet · 1 Januari 2027

**Keputusan yang disarankan — lindungi data saat admin menyimpan produk sebelum memperluas katalog atau mengoptimalkan pencarian.** Satu kali penyimpanan dari formulir lama mengembalikan stok dari 17 menjadi 20, menghapus pelengkap, panduan perawatan dan biaya listrik. Ini hasil uji lokal dengan data sintetis. Belum ada bukti bahwa insiden tersebut terjadi pada data toko.

[Perbandingan setiap field](MATRIKS.md) · [SEO, JSON-LD dan pencarian AI](SEO.md) · [Bukti uji dan acuan kode](BUKTI.md)

## Jawaban untuk pemilik toko

| Pertanyaan | Kesimpulan |
|---|---|
| Apakah data API terintegrasi? | Sebagian. Pembeli bisa memilih ukuran, pembungkus dan pelengkap, tetapi admin belum bisa mengelola seluruh pilihan itu dengan aman. Harga dasar di panel juga bisa berbeda dari harga awal yang dilihat pembeli. |
| Apakah semua field harus tampil? | Pisahkan data jual, data operasional dan hasil perhitungan. Pembeli perlu harga, foto, pilihan, stok dan waktu persiapan. Biaya, margin, identitas integrasi serta audit perubahan tetap internal. Rating harus berasal dari pembeli terverifikasi. |
| Apakah tampilannya profesional? | Storefront sudah konsisten secara visual. Di ponsel area beli bisa menutupi nama dan harga saat halaman dibuka. Panel perlu perbaikan cara menyimpan, aksesibilitas, kejelasan harga dan penanganan data kosong. |
| Apakah produk siap dicari? | Halaman detail menghasilkan HTML, metadata dan data terstruktur di server. Canonical yang keliru dan produk tanpa foto dapat mengurangi peluang tampil. Hasil penelusuran aktual belum diverifikasi. |
| Apakah pengaturan SEO nyaman? | Delapan field khusus produk berhasil disimpan. Dua tombol simpan yang terpisah menyebabkan perubahan SEO mudah hilang. Panel juga belum memperlihatkan data JSON-LD yang akan terbit. |

## Risiko yang berhasil diulang

| Langkah pada produk uji | Yang terjadi sesudah Simpan | Dampak bisnis |
|---|---|---|
| Buka Edit Lengkap saat stok 20. Ubah stok ke 17 lewat permintaan admin kedua. Lepas kanal terakhir, lalu simpan formulir pertama. | Stok kembali ke 20. Kanal Marketplace tetap terpasang. | Barang bisa dijual melebihi jumlah aktual. Pembeli masih diarahkan ke kanal lama. |
| Produk yang sama punya tambahan vas Rp30.000, petunjuk mengganti air dan biaya listrik Rp5.000. | Pelengkap dan petunjuk hilang. Panel mengirim permintaan hapus untuk biaya listrik. Sebelumnya panel menghitung HPP Rp0. | Pesanan berikutnya berisiko memakai biaya terlalu rendah. Pilihan pelanggan yang lama bisa ditolak saat checkout. |
| Edit produk tanpa opsi dan simpan tanpa mengubah isinya. | Panel menambah ukuran, pembungkus, komposisi dan dimensi contoh. | Pelanggan dapat memilih opsi atau membaca spesifikasi yang belum disetujui toko. |
| Buat produk hanya dengan nama, kategori dan harga. | Aktif, stok 20, 3 ukuran, 4 pembungkus, 4 komposisi, 4 dimensi, tanpa foto. Daftar API lama menyatakan 4,90 dan 128 ulasan. Detail publik menghitung 0 ulasan. | Data percobaan bisa terbit. Detail dan JSON-LD yang diuji tetap menyaring ulasan manual. |
| Ubah judul SEO, lalu tekan Simpan di kepala detail. | Produk tersimpan, editor termuat ulang dan judul yang diketik hilang. | Admin dapat mengira optimasi sudah terbit. |
| Arahkan canonical Pita ke Melati yang aktif tetapi `noindex`. | API menerima perubahan. Pita tidak lagi tercantum di sitemap dan `llms-full.txt`. `Offer.url` Pita mengarah ke Melati. | Mesin pencari menerima identitas produk yang bertentangan. |

**Tindakan sementara.** Bila versi ini dipakai toko, periksa salinan stok, biaya dan opsi sebelum mengedit massal. Untuk perubahan SEO saja gunakan **Simpan SEO khusus**, buka kembali detail dan periksa hasil publik. Biarkan canonical kosong untuk produk unik. Untuk data lama, tinjau kesesuaian dengan catatan toko sebelum mengoreksi angka atau menghapus contoh.

## Penilaian desain dan alur

### Panel admin

- **Pertahankan** pencarian, filter, tampilan kartu atau tabel, pemilih media, perhitungan margin, moderasi dan pratinjau. Editor SEO tersedia di detail produk. Formulir buat dan Edit Lengkap menempatkan pengaturan produk di jalur berbeda.
- **Sederhanakan pembuatan.** Pada lebar 360 px, langkah pertama produk baru memiliki konten utama setinggi 3.837 px sebelum admin mencapai harga pada langkah ketiga. Tampilkan nama, kategori, harga awal, stok, waktu persiapan dan foto dalam satu bagian inti. Buka varian, resep, kanal serta SEO sesuai kebutuhan. Tawarkan contoh melalui tindakan yang disengaja dan tampilkan pratinjau sebelum diisi.
- **Satukan cara menyimpan.** Gunakan satu sumber data untuk Ringkasan, Pengaturan dan Edit Lengkap. Tandai bagian yang belum tersimpan. Tawarkan Simpan draf, Lihat pratinjau dan Terbitkan. Jika SEO gagal setelah produk tersimpan, tampilkan bagian yang gagal, pertahankan isian dan izinkan mencoba lagi.
- **Perbaiki aksesibilitas.** Dalam langkah pertama Edit Lengkap, axe menemukan 9 tombol tanpa nama, 3 kontrol input dan 3 pilihan tanpa label yang dapat dikenali, serta 2 gambar tanpa alt. Saat validasi gagal, fokus tetap di Selanjutnya. Beri nama spesifik seperti “Hapus ukuran Medium”, hubungkan label dan pesan galat, lalu fokuskan kolom bermasalah pertama. Sediakan aksi hapus foto yang terlihat saat disentuh dan difokuskan.
- **Rapikan tampilan.** Ikon pencarian bertumpuk dengan teks, judul di bilah atas nyaris menyatu dengan latar terang dan tombol Hapus di detail memiliki kontras 4,36 banding 1. Samakan warna, istilah, jarak dan hierarki tombol di daftar dan editor. Pisahkan Hapus dari Simpan. Gunakan “Siap dipesan”, “Draf”, “Pembungkus” dan “Biaya produksi” dengan istilah konsisten.

### Storefront

- **Pertahankan** kisi 2, 3 dan 4 kolom, gambar 4:5, filter di server, tautan paginasi, breadcrumb, harga yang berubah saat pilihan berganti, kartu ucapan dengan pratinjau, informasi stok dan tombol pembelian nonaktif saat habis. Pilihan Besar dan Vas bisa ditambahkan lewat keyboard. Keranjang menyimpan harga Rp185.000 berikut ID opsi.
- **Utamakan informasi harga di ponsel.** Pada 360 × 780 px dengan satu foto, tombol beli menutupi judul dan navigasi bawah menutupi harga di posisi gulir awal. Keduanya dapat dibaca setelah menggulir. Dengan galeri, harga berada di bawah layar pertama. Letakkan nama dan harga sebelum galeri pada layar kecil, atau aktifkan bilah beli setelah harga pertama terlewati. Tampilkan total pilihan di dekat tombol.
- **Jaga pilihan tetap jelas.** Beri tahu pelanggan berapa lama persiapan dan kapan jadwal akan dikonfirmasi. Gunakan aturan jam tutup, kapasitas dan hari libur yang sama dengan checkout bila menjanjikan tanggal tertentu. Hindari menampilkan ukuran bunga pada kategori uang, camilan atau hampers. Sediakan foto dan alt sesuai sudut atau varian.
- **Bedakan status.** Pakai `aria-current="page"` untuk tautan kategori aktif. Pertahankan `aria-pressed` untuk tombol pilihan. Nama “Stok tersedia” kini hanya memfilter `ready`. Tawarkan “Semua yang tersedia” melalui `stock=available` dan pisahkan “Siap dipesan” dari “Pre-order”. Kategori yang hanya berisi barang habis masih dihitung aktif. Tambahkan hitungan ketersediaan untuk filter tanpa menghilangkan URL kategori yang masih berguna.

| Detail produk ponsel | Daftar panel | Detail dan SEO panel |
|---|---|---|
| ![Nama dan harga tertutup bilah bawah saat halaman dibuka](gambar/detail-ponsel.png) | ![Teks pencarian bertumpuk dengan ikon dan judul atas pucat](gambar/daftar-panel.png) | ![Simpan produk ada di atas dan Simpan SEO khusus di bawah isian](gambar/seo-panel.png) |

Ukuran 44–48 piksel adalah sasaran kenyamanan dalam panduan HappyBouquet. WCAG 2.2 AA menggunakan batas dasar 24 piksel dengan pengecualian, termasuk jarak antartarget. Untuk teks biasa, acuannya 4,5 banding 1. [W3C tentang ukuran target](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) · [W3C tentang kontras](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) · [W3C tentang label](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html)

## Rencana pengembangan dan kriteria penerimaan

Urutan ini mengutamakan dampak terhadap pesanan, lalu kemudahan kerja admin dan keterlihatan produk. Setiap baris adalah usulan pekerjaan yang belum diimplementasikan.

| Urutan | Penanggung jawab dan pekerjaan | Bukti selesai |
|---|---|---|
| P0.1 | **API dan panel** — kirim hanya perubahan yang disengaja. Lindungi stok dan perubahan paralel dengan pemeriksaan versi saat transaksi. Audit data lama sebelum mengubah format. | Formulir lama tidak mengembalikan 17 menjadi 20. Edit judul mempertahankan stok baru. Dua perubahan stok yang bertabrakan meminta konfirmasi ulang melalui konflik 409. |
| P0.2 | **API dan panel** — lindungi pelengkap, perawatan, resep, overhead dan kanal. Bedakan field yang tidak dikirim dari daftar kosong. Simpan perubahan bisnis yang saling bergantung dalam satu transaksi. | Uji kedua jalur edit. Simpan tanpa perubahan mempertahankan opsi, ID dan biaya. Hapus kanal terakhir benar-benar menghasilkan daftar kosong. Simulasi gagal simpan biaya tidak meninggalkan produk terbit sebagian. |
| P0.3 | **API dan panel** — satukan validasi buat dan ubah. Hilangkan isi contoh otomatis dan input rating manual. Usulkan draf sebagai status awal. | Harga jual efektif positif, stok bilangan bulat nonnegatif, durasi pre-order sah, ID opsi unik. Data salah menghasilkan 422 per kolom. Draf baru tanpa foto tidak muncul di katalog. |
| P0.4 | **API, panel dan storefront** — cegah kehilangan edit SEO dan canonical salah sasaran. Sediakan pemeriksaan untuk data yang sudah tersimpan. | Simpan umum memproses perubahan SEO atau memperingatkan sebelum memuat ulang. Target `noindex`, siklus dan produk berbeda ditolak. Harga, identitas dan URL penawaran cocok dengan produk yang bisa dibeli. |
| P1.1 | **Panel dan API** — satu editor dengan bagian opsional, foto relatif konsisten, pengurutan, pelengkap, perawatan, biaya lengkap, harga awal dan tautan toko. Perbaiki pengiriman pilihan Google Business. | Admin bisa membuat hingga menerbitkan produk bunga dan nonbunga tanpa menyentuh JSON. Pratinjau memuat foto dan harga yang sama dengan halaman publik. Kegagalan integrasi dilaporkan terpisah. |
| P1.2 | **Storefront dan panel** — perbaiki bilah beli, keterbacaan, fokus, nama kontrol, pilihan kategori, serta galat. Hapus pengiriman ganda analitik keranjang. | Uji 360, 768 dan 1440 px, zoom 200%, keyboard dan pembaca layar. Harga terlihat sebelum membeli. Satu penambahan berhasil mengirim tepat satu peristiwa. Ulangi uji axe pada semua bagian yang dibuka. |
| P1.3 | **Panel, API dan storefront** — tampilkan hasil akhir SEO, pratinjau JSON-LD, status kelayakan foto, URL, indeks dan data toko. | Bandingkan keluaran panel dengan HTML tanpa JavaScript, sitemap dan berkas LLM untuk produk tersedia, habis, pre-order, tanpa foto, draf dan `noindex`. Lakukan pemeriksaan Google pada lingkungan publik. |
| P1.4 | **API dan panel** — gunakan paginasi server untuk daftar admin, laporkan hasil per item untuk aksi massal dan selaraskan kontrol dengan hak akses. | Pada 5.000 produk, satu layar memuat satu halaman data. Pencarian, status draf, stok habis, pengurutan serta hasil hapus sebagian diuji tanpa memuat seluruh katalog. |
| P2 | **Pengembangan sesuai kebutuhan** — SKU dan stok per varian, URL pilihan yang bisa dibagikan, `ProductGroup`, kebijakan pengiriman dan retur terstruktur, pemecahan sitemap bila skala memerlukan. | Aktifkan per varian hanya jika toko mengelola unit jual terpisah. Setiap URL memilih kombinasi dan harga yang sama sampai checkout. Kebijakan sesuai operasional toko. |

**Urutan rilis yang disarankan.** Mulai dengan uji regresi P0 di salinan data. Rilis API yang kompatibel dengan klien lama, kemudian panel dan storefront. Pantau konflik stok, kegagalan penyimpanan, selisih harga, jumlah produk tanpa foto, URL tidak valid dan klik dari pencarian. Tentukan target bisnis setelah data awal tersedia.
