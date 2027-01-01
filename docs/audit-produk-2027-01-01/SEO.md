# SEO produk, metadata, JSON-LD dan pencarian AI

[Kembali ke rencana](README.md) · [Matriks produk](MATRIKS.md) · [Skenario uji](BUKTI.md)

**Fondasi teknis sudah berfungsi di lingkungan lokal.** HTML awal detail memuat nama, deskripsi, pilihan, harga, satu canonical, aturan indeks, Open Graph, Twitter Card, `Product` dengan `Offer` dan `BreadcrumbList`. Katalog menghasilkan `ItemList`. Risiko terbesar ada pada kualitas data yang diterbitkan dan ketepatan pratinjau admin.

## Dari panel ke HTML

Alur yang diuji adalah **Produk → Detail → SEO dan pratinjau → Simpan SEO khusus**. Panel memakai `GET`, `PUT` dan `DELETE /api/admin/seo/product/:id`. API menyimpan `SeoEntries` dengan pasangan unik `scope=product` dan `target_key` berupa ID, sehingga perubahan slug tidak mengganti identitas entri. Detail publik menyertakan `seo`. Nuxt membentuk metadata dari data produk dan pengaturan toko.

| Isian admin | Hasil uji dan perilaku saat kosong | Perbaikan |
|---|---|---|
| `title` | Mengganti judul lengkap. Saat kosong, nama produk memakai pola judul dan merek kecuali nama sudah memuat merek. | Tampilkan judul akhir beserta merek. Peringatkan judul duplikat dan jelaskan kapan pola diterapkan. |
| `description` | Mengganti meta description. Detail memakai deskripsi produk atau kalimat pendek dari nama produk ketika kosong. | Beri contoh isi konkret, penghitung panjang sebagai saran dan pesan duplikat. Hindari menjanjikan potongan teks yang pasti tampil di Google. |
| `og_title` | Menjadi judul Open Graph dan Twitter. Bawaan mengikuti judul akhir halaman. | Tampilkan asal nilai dan pratinjau berbagi yang sama dengan keluaran SSR. |
| `og_description` | Dipakai Open Graph dan Twitter. Bawaan mengikuti meta description. | Tampilkan teks efektif saat belum diisi. |
| `og_image` | URL HTTPS khusus mengubah kartu sosial dan saat ini juga menggantikan foto di sitemap. Foto Product tetap dari produk. | Sediakan pemilih media, pratinjau saat kosong dan uji keterjangkauan. Pisahkan gambar sosial dari foto dagang di sitemap. |
| `image_alt` | Menjadi `og:image:alt`. Alt galeri tetap nama produk dan nomor foto. Belum ada `twitter:image:alt` khusus. | Beri nama “Deskripsi gambar berbagi”. Tambahkan alt yang menjelaskan isi tiap foto, termasuk tampak samping atau isi rangkaian. |
| `canonical_path` | Mengganti canonical, `og:url` dan `Offer.url`. Jika berbeda dari path produk, URL sumber keluar dari sitemap dan ekspor LLM. | Gunakan URL sendiri secara otomatis. Letakkan penggantian di bagian lanjutan, beri validasi lintas target dan pratinjau dampak. Batas panel 255 karakter, API 500. |
| `index_policy` | Ikuti global, index atau noindex. Global noindex tetap menang. Produk aktif noindex masih bisa dibuka dan dibeli. | Tampilkan keputusan akhir dan alasannya. Bedakan privasi, status jual, akses crawler dan izin indeks. |

**Hasil penyimpanan.** Kedelapan nilai yang dimasukkan melalui panel muncul di hasil baca ulang API. Contoh judul “Judul penelusuran Pita” tampil di HTML, sedangkan “Pita berbagi” tampil di Open Graph dan Twitter. Setelah reset melalui API, judul menjadi “Buket Pita — HappyBouquet”. Pratinjau bawaan panel hanya memakai nama produk. Nilai contoh URL kartu menggunakan domain simulasi. Keberhasilan unduh gambar tersebut tidak diuji.

**Kenyamanan editor.** Field berada di satu blok lipat, ada pratinjau sederhana, reset dengan konfirmasi dan coba lagi. Namun perubahan SEO hilang jika admin memilih Simpan umum. Kesalahan validasi hanya ditampilkan sebagai pesan umum. Editor belum tersedia di alur buat produk. Admin perlu membuka kembali detail setelah menyimpan.

**Usulan urutan kerja.** Sediakan tab SEO pada editor produk dengan pratinjau otomatis sejak draf. Kelompokkan Judul dan deskripsi, Kartu berbagi, lalu Pengaturan lanjutan. Tampilkan nilai bawaan sebagai pratinjau tanpa menyalinnya menjadi nilai khusus di database. Sertakan status perubahan, kesalahan per kolom, URL akhir, sumber nilai, tombol salin tautan, serta ringkasan sebelum terbit. Pertahankan nilai yang belum tersimpan bila salah satu permintaan gagal.

## Identitas URL dan publikasi

1. **Canonical salah sasaran teruji.** Produk Pita aktif menerima canonical `/products/melati-3` yang aktif tetapi noindex. HTML tetap bertuliskan Pita dengan harga Rp125.000 dan `Offer.url` Melati. Pita hilang dari sitemap dan daftar LLM, sementara Melati sudah dikecualikan. Google menggunakan canonical untuk salinan atau halaman yang sangat serupa. [Panduan canonical Google](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
2. **Aturan yang disarankan.** Simpan canonical kosong untuk URL bawaan agar mengikuti perubahan slug. Tolak target yang tidak dapat diindeks, jenis halaman berbeda, jalur berlebih, pengalihan berantai, siklus dan produk yang tidak ekuivalen. Tampilkan produk tujuan sebelum menetapkan pengecualian. `Offer.url` harus membawa pembeli ke penawaran yang benar. Periksa ulang referensi saat slug, visibilitas atau kebijakan indeks berubah.
3. **Status halaman.** Uji lokal menghasilkan 301 untuk ID numerik dan slug lama, 404 untuk produk nonaktif, 200 untuk produk habis dengan `OutOfStock`, dan 200 dengan `noindex, follow` untuk produk yang dikecualikan. Pencarian berfilter memakai noindex. Halaman kedua memiliki canonical `?page=2`. Pertahankan perilaku ini dalam uji regresi.
4. **Ekspor.** Sitemap dan LLM memfilter produk aktif berdasarkan izin indeks dan canonical. Sumber foto sitemap mendahulukan gambar berbagi. Gunakan foto nyata yang dapat diakses dan tampil di halaman. Periksa perubahan signifikan seperti moderasi ulasan atau penghapusan penyesuaian SEO karena `lastmod` saat ini hanya membandingkan waktu produk dan entri SEO yang masih ada. Setiap ekspor membaca katalog per 100 produk secara berurutan. Bahkan `llms.txt` singkat membaca seluruh produk sebelum menyaringnya. Hindari pembacaan ini untuk versi singkat dan ukur latensi sebelum menambahkan cache.
5. **Ketahanan pengaturan.** Kode storefront menyediakan nilai toko bawaan jika pengaturan gagal diambil. Uji kegagalan khusus endpoint pengaturan saat detail produk tetap sehat. Hindari terbit dengan aturan indeks atau domain bawaan yang keliru. Periksa juga kebijakan cache CDN di luar Nuxt.

## Data terstruktur

| Komponen | Yang ditemukan | Rekomendasi |
|---|---|---|
| `Product` | `@id` dari ID produk, nama, satu foto bila tersedia, deskripsi asli, `sku` dari ID, merek dan kategori. | Gunakan identitas stabil. Tampilkan SKU internal jika memang digunakan toko. Tambahkan foto galeri yang representatif. Jangan mengarang GTIN, MPN atau sertifikasi. |
| `Offer` | Harga pilihan awal, IDR, kondisi baru, penjual dan ketersediaan dinamis. Pita pada halaman awal, schema dan LLM sama-sama Rp125.000. | Jaga harga, status dan tujuan beli sesuai halaman. Pastikan harga efektif tetap positif untuk penawaran yang dipasarkan. Bedakan pemilihan tambahan oleh pengguna dari penawaran bawaan. |
| `AggregateRating` | Hanya disisipkan jika rating dan jumlah ulasan terbit tersedia. Tanpa ulasan tidak ada agregat. | Pertahankan perhitungan dari ulasan terverifikasi. Hapus input manual yang menyesatkan. Uji terbit, tolak dan tarik kembali ulasan. |
| `BreadcrumbList` dan `ItemList` | Beranda → Katalog → Produk. Katalog mencantumkan nama, URL dan posisi mengikuti halaman. | Pertahankan kesesuaian dengan tautan yang terlihat. Tambahkan kategori bila benar-benar membantu navigasi dan tampilkan juga di halaman. |
| `Florist` dan `WebSite` | Profil lengkap berasal dari pengaturan toko di beranda dan kontak. `WebSite` di beranda. `Offer.seller` mereferensikan identitas toko. | Pastikan nama, alamat, jam, area, nomor telepon dan koordinat telah diverifikasi. Teks “Leuwiliang, Bogor” di detail masih ditulis langsung. Ambil dari profil yang sama untuk mencegah perbedaan saat data berubah. |

**Kelayakan Google.** Produk tanpa foto pada uji tetap mendapat `index, follow` dan masuk sitemap, sedangkan `Product.image` kosong. Menghindari foto generik di data terstruktur sudah tepat. Foto produk yang bisa dirayapi dan harga positif dibutuhkan untuk pengalaman merchant listing. Persyaratan product snippet berbeda. Peringatkan admin sebelum menerbitkan barang tanpa foto dan periksa halaman pada kedua jenis laporan Google. [Merchant listing](https://developers.google.com/search/docs/appearance/structured-data/merchant-listing) · [Product snippet](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)

**Pengaturan JSON-LD yang disarankan.** Beri panel pratinjau baca-saja yang menunjukkan nama, foto, harga awal, status, penjual, rating, URL dan asal setiap nilai. Sediakan tampilan JSON untuk pemeriksaan teknis dan tautan ke [Rich Results Test](https://search.google.com/test/rich-results) serta [Schema Markup Validator](https://validator.schema.org/). Pertahankan harga, stok dan ulasan sebagai hasil data operasional. Hanya masukkan ketentuan retur dan ongkir yang telah disetujui dan ditampilkan kepada pelanggan. [Kebijakan data terstruktur Google](https://developers.google.com/search/docs/appearance/structured-data/sd-policies)

**Varian.** Model saat ini memakai harga dasar ditambah opsi dan stok bersama. `Product` dengan satu `Offer` mewakili pilihan awal. Jika ukuran atau warna benar-benar menjadi unit jual terpisah, sediakan SKU unik, stok dan URL pemilihan langsung yang memuat foto, harga, ketersediaan dan pilihan keranjang yang tepat sebelum memakai `ProductGroup`. Vas tambahan serta kartu ucapan tetap pelengkap. [Panduan varian Google](https://developers.google.com/search/docs/appearance/structured-data/product-variants)

## Pencarian AI dan lokal

- **Google.** Prioritaskan halaman yang dapat dirayapi, deskripsi orisinal, informasi yang terlihat dan tautan internal. Google menjelaskan bahwa berkas `llms.txt` tidak memengaruhi kemunculan di pencarian Google maupun fitur AI-nya. [Panduan Google Search untuk AI](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)
- **ChatGPT Search.** `robots.txt` lokal mengizinkan akses umum ke produk, mengecualikan `/api/` dan mencantumkan sitemap. Kontrol `seo_training` menambahkan larangan GPTBot bila dipilih. OAI-SearchBot mengikuti aturan umum. Periksa respons CDN dan firewall untuk perayap pencarian secara terpisah dari preferensi pelatihan. [Dokumentasi crawler OpenAI](https://developers.openai.com/api/docs/bots)
- **Berkas LLM.** `llms.txt` memuat identitas, tautan halaman dan tautan katalog lengkap. `llms-full.txt` berisi judul SEO atau nama, URL, harga awal, status dan deskripsi mentah. Tambahkan nama asli jika judul berbeda, kategori, durasi pre-order dan opsi yang benar-benar tersedia. Bedakan informasi toko dan batas pengiriman per produk. Jangan menambahkan rincian biaya internal.
- **Konten yang menjawab pertanyaan pembeli.** Untuk setiap produk, isi bahan atau isi paket, ukuran, acara yang cocok, yang sudah termasuk harga, biaya tambahan, durasi pembuatan, ketentuan penggantian bahan dan area yang telah dikonfirmasi. Tautkan informasi pengiriman yang relevan. Jangan menyalin spesifikasi bunga ke buket uang, camilan atau hampers.

## Verifikasi setelah rilis

Pilih contoh produk siap, pre-order, habis, tanpa foto, berubah slug dan noindex. Periksa HTTP, HTML awal, canonical yang dipilih Google, foto yang dapat dirayapi, hasil pengujian terstruktur, serta laporan Product snippets dan Merchant listings di Search Console. Ukur jumlah produk layak indeks, rasio yang terindeks, tayangan dan klik per URL, rujukan pencarian AI yang teramati dan konversi. Bandingkan periode yang setara serta catat promosi dan musim wisuda. Audit lokal tidak membuktikan peringkat, indeksasi, atau kutipan AI.
