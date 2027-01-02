# CR-0027 — Audit dan pengembangan Analitik Web

## Temuan dan prioritas
1. Laporan trafik memakai jumlah sesi sebagai jumlah pengunjung. Pisahkan tampilan, sesi, dan browser terukur dengan ID acak anonim di sisi browser tanpa menebak dari IP. Cantumkan cakupan, lokasi perkiraan, sumber dan konten populer.
2. Kolektor menghapus metric dan value. Halaman performa mendapat daftar kosong dan angka cache konstan. Kumpulkan Web Vitals nyata, hitung persentil ke-75 per perangkat dan halaman dengan jumlah sampel. Hilangkan klaim cache yang belum diukur.
3. Durasi pendek hilang saat keluar. Pertahankan pengukuran akhir dan bedakan rasio sesi satu halaman dari definisi GA4. Kaitkan checkout dan pesanan lunas dengan sesi nyata. Pisahkan bot dan kunjungan manusia.
4. GA4 baru mengirim tampilan dari storefront. Panel belum membaca Data API atau Search Console. Kelompokkan menurut sumber dengan tanggal, peringatan ketersediaan, pemilihan rentang dan tautan pengaturan. Tampilkan klik, tayangan, CTR dan posisi, kueri, halaman dan perangkat dari Search Console. Tampilkan pengguna, sesi, interaksi, tampilan dan sumber dari GA4.
5. Jangan gunakan angka contoh ketika data kosong atau penyedia gagal. Kegagalan satu sumber tidak boleh menghilangkan laporan lain.

## Akses dan operasional
- Hanya admin dan super admin boleh membuka laporan dan mengelola properti Google. Gunakan kredensial server dengan hak baca minimum, tanpa menyalin kunci ke browser atau database. Jangan menerima URL penyedia dari klien. Batasi pengumpulan, jangan simpan parameter URL, nomor pesanan, email atau nilai formulir sebagai metrik.
- Gunakan skema log dan pengaturan yang tersedia. Bila pengunjung menolak penyimpanan, angka pengunjung unik tidak mencakup browser tersebut. Data historis yang belum diukur tetap kosong.
- Uji API, pengumpulan browser, kontrol akses, tampilan seluler, validasi properti, kondisi kosong, kegagalan Google, dan pemetaan respons. Uji langsung properti Google hanya jika sudah ada akses.
- Pengembangan berikutnya sesuai volume data dapat meliputi agregasi harian, ekspor laporan terjadwal, peringatan penurunan konversi, dan metrik cache berdasarkan log infrastruktur.
