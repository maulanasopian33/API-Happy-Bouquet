# Known Issues & Tech Debt

- [CR-0027] Audit trafik, pengukuran performa, konversi, serta integrasi GA4 dan Search Console.

- [CR-0025] Validasi rekening pilihan terhadap estimasi dan pembayaran, lalu sertakan tagihan dan referensi invoice pada pelacakan dengan bukti.

- [CR-0025] Rancang pilihan rekening transfer, pembayaran terverifikasi dan invoice pesanan toko.

- [CR-0023] Hormati pilihan ukuran dan tangkai dari panel pada harga katalog dan checkout serta hanya tampilkan kanal aktif pada detail publik.

- [CR-0023] Simpan mode toko dan pesan, batasi peresmian ke admin, cegah konflik serta hentikan checkout publik saat situs tutup.

- [CR-0023] Tentukan status toko, izin peresmian dan kontrak pilihan produk.

- [CR-0018] Sediakan contoh tiga kebijakan pada respons admin tanpa mengubah teks toko yang sudah tersimpan.

- [CR-0018] Validasi daftar FAQ dan empat kebijakan, sajikan teks awal dari satu sumber, serta gabungkan tanggal per halaman dalam transaksi.

- [CR-0018] Tetapkan kontrak isi dan tanggal per kebijakan toko.

- [CR-0016] Pulihkan GET daftar dan detail di lingkungan lokal dengan migrasi editor yang tertunda serta restart Nuxt. Dokumentasikan perbedaan respons paginasi dan cara memeriksa 503 API serta 500 esbuild.

- [CR-0016] Cegah penimpaan stok ukuran saat total sama, jaga nominal bahan, periksa data lama dengan SELECT, cari SKU, dan samakan respons publik alamat lama.

- [CR-0016] Pemeriksaan judul produk yang sama khusus admin dan pengaturan opsional tarif kirim serta batas retur yang berlaku di toko.

- [CR-0016] Transaksi produk, kanal, biaya dan SEO, konflik stok dan revisi, SKU dan stok varian, foto, harga awal, filter admin dan moderasi. Terapkan migrasi 20270101000001 sebelum rilis panel.

- [CR-0016] Isolasi baca, tulis dan pembersihan Media Creator dalam direktori sementara per pengujian. Sebelas pengujian lulus dan berkas lokal terverifikasi tetap utuh.

- [CR-0016] Tetapkan kontrak perubahan produk, perlindungan data dan kriteria penerimaan editor serta SEO.

- [Terbuka · 1 Januari 2027] Uji produk lokal menemukan stok tertimpa, pelengkap, petunjuk perawatan dan overhead terhapus saat edit, serta kanal terakhir tetap terpasang. Lindungi data di kedua jalur editor dan samakan validasi API.
- [Terbuka · 1 Januari 2027] Simpan produk dapat membuang perubahan SEO. Canonical dapat mengarah ke produk noindex dan bilah beli menutupi harga di ponsel. Lihat docs/audit-produk-2027-01-01/README.md untuk langkah uji dan prioritas.

- [CR-0014] Verifikasi staging, konfigurasi bisnis dan izin indeks sebelum rilis. Rincian di docs/audit-2026-12-31/IMPLEMENTASI.md.

- [CR-0014] Invoice memperlihatkan subtotal, ongkir, promo, jumlah direfund dan saldo. Uji promo 10%, DP serta refund lulus bersama 29 kasus pesanan pada salinan kode Git.

- [CR-0014] Jadwal terpisah per hari, tanggal berlaku kebijakan, URL kategori resmi dan harga Google Business dari pilihan awal. Uji pengaturan dan produk lulus 14 kasus.

- [CR-0014] Simpan estimasi biaya produksi per item, batasi pemberitahuan baru ke admin dan catat antrean pengingat satu jam sebelum kedaluwarsa hanya dengan persetujuan. Tes paralel lulus.

- [CR-0014] Perintah build memuat aplikasi Express dan menutup koneksi Redis setelah pemeriksaan. Tidak ada dependensi baru.

- [CR-0014] Analitik aktual tanpa nilai contoh dengan sesi anonim, tahapan pembelian, kas bersih dan refund. Uji tanpa trafik menghasilkan nol. Seluruh 210 uji API lulus.

- [CR-0014] Moderasi ulasan per produk dan transaksi lunas yang selesai. Rating publik dihitung dari persetujuan admin. Sinkronkan catatan invoice 57–58. Uji gabungan pesanan lulus 27 kasus.

- [ ] Laporan arus kas yang baru memakai baris `FundTransactions`; saldo `FundAccounts` adalah bucket alokasi, bukan rekonsiliasi rekening bank. Saldo historis awal/akhir belum tersedia, dan pesanan publik belum seluruhnya tercatat di ledger. Rekonsiliasi dengan rekening dan akuntan sebelum memakai data sebagai bahan final SPT.

- [ ] Fitur persiapan SPT memerlukan migrasi 000005 setelah migrasi ledger, `ENCRYPTION_KEY` produksi 32 karakter, serta backup privat `storage/finance-evidence`. Klasifikasi dan ringkasan bukan penentuan pajak/e-filing; periksa CSV bank dan hasil OCR secara manual.

- [ ] Jalankan migrasi 000006 dan 000007 sebelum rilis agar order_id invoice nullable dan constraint order tidak terduplikasi.

- [CR-0014] Migrasi 000003 sebelum rilis. Filter harga memakai JSON_TABLE MySQL 8. Atur API_PUBLIC_URL untuk foto relatif di Google Business.

- [CR-0014] Estimasi dan transaksi menghitung ulang harga serta promo di server. Kuota slot terkunci saat reservasi, bukti privat melindungi nominal dan pengaturan publik menyaring rekening.

- [CR-0014] Jalankan migrasi 000002 dan pastikan kas capital tersedia. Dana ditransfer secara manual sebelum admin mencatat refund.

- [CR-0014] Tuntaskan CR-0013 dengan reservasi 24 jam, retry transaksi, ID kurir BIGINT dan paginasi gabungan. Dua puluh tes pesanan lulus. Jalankan migrasi sebelum rilis.

- [CR-0014] Tetapkan spesifikasi lintas repo serta kriteria penerimaan checkout, jurnal, SEO, GEO dan pengujian. Catatan CR-0013 sebelumnya tetap dipertahankan.

- [RESOLVED] CR-0014 memperbaiki retry, ID kurir, paginasi campuran, detail HB, pelunasan dan checkout kedua.
- [RESOLVED] CR-0014 menyelaraskan harga, profil, metadata per target, canonical, sitemap, LLM dan analitik. Lihat [hasil implementasi](../docs/audit-2026-12-31/IMPLEMENTASI.md).

- [RESOLVED] (Audit 2026-10-30) File invoice PDF tersimpan di direktori publik dan dapat diakses siapa saja via URL tanpa login. (Dipindahkan ke storage privat storage/invoices/ dan hanya dapat diakses melalui handler terautentikasi GET /api/invoices/:orderId/download).
- [RESOLVED] (Audit 2026-10-30) Notifikasi realtime sebelumnya menggunakan WebSocket tanpa otentikasi. (Diganti menggunakan Server-Sent Events (SSE) terisolasi per-user di GET /api/notifications/stream; Socket.io analytics kini dilindungi JWT).
- [RESOLVED] (Audit 2026-10-30) Parameter include_costs=true membocorkan HPP dan margin ke publik. (Dibatasi hanya untuk role admin/super_admin).
- [RESOLVED] (Audit 2026-10-30) Upload file menerima file SVG (vektor XSS) dan ekstensi sewenang-wenang. (Dibatasi hanya untuk ekstensi gambar JPG, PNG, WEBP dengan MIME type yang valid).
- [RESOLVED] (Audit 2026-10-30) Workflow deploy CI/CD gagal karena missing npm run build dan folder dist/. (Disinkronkan dengan struktur CommonJS src/; build memuat route graph API dan CI menjalankan Jest.)

- [RESOLVED] Deploy CI masih pakai FTP. (Menggantikan ke SSH rsync `easingthemes/ssh-deploy@v5.1.0` via cPanel SSH Access port 3759 — upload lebih cepat.)

- [RESOLVED] Rate Limit di `app.ts` (Backend) masih dinonaktifkan. (Sudah diaktifkan kembali di `app.ts` dengan trust proxy).
- [RESOLVED] Belum ada file `.env.example` di backend maupun frontend. (Sudah dibuat beserta Redis URL).
- [RESOLVED] Sync worker `syncAnalyticsToDB` di backend masih berupa placeholder TODO dan belum menyimpan logs ke database SQL secara permanen. (Sudah diimplementasikan dengan membuat model AnalyticsLog dan menyimpan data mentah dari Redis ke MySQL).
- [ ] Storefront Nuxt `happybouquet` belum mengirimkan request tracking ke `/collect`, sehingga analytics dashboard admin masih mengandalkan mock data.
- [RESOLVED] Modul panel reseller di frontend belum dibuat (baru diimplementasikan di backend API). (Phase F: halaman `/admin/resellers` sudah ada di panel.)
- [RESOLVED] Detail error validasi hilang karena controller memakai `err.errors` (dihapus di Zod v4). (Diganti `err.issues` + kode `VALIDATION_ERROR` di 14 controller, commit `f20a7b2`.)
- [ ] TikTok belum terintegrasi API resmi — masih mock, diblokir 403 di production (`bfa43f3`). Perlu integrasi OAuth/publish nyata bila fitur dipakai produksi.
- [ ] Media Kreator: `jimp` belum diuji di Passenger/shared hosting produksi. Risiko RAM < 256 MB saat render 2048 px; uji setelah deploy dan turunkan batas ukuran bila perlu.
- [ ] Jurnal pembayaran tamu dan refund sudah tersedia. Biaya produksi masih berupa estimasi template. Rekonsiliasi biaya aktual dan transaksi lama sebelum laporan final.
- [RESOLVED] Repo panel admin tersedia dan mendukung kode order publik `HB-...`, konfirmasi pelunasan, serta invoice publik; invoice order kini mengikuti lifecycle pembayaran.
- [RESOLVED] Build, Jest serial, kedua klien, migrasi MySQL bersih dan checkout lintas repo lulus lokal. Rilis produksi terpisah.
- [RESOLVED] Mock analytics di `socket.ts` bocor ke production. (Kini produksi baca data nyata Redis, mock hanya dev, commit `878c03a`.)
- [RESOLVED] Banyak `(req as any)` di controller. (Dihilangkan via `AuthRequest.reseller` + `req.reseller!.id`, commit `9a84a49`.)
- [RESOLVED] `console.log` sisa di redis/tiktok/encryption. (Diganti logger winston, commit `3e25ec1`.)
- [RESOLVED] Test flaky: `beforeAll` (sync `{force:true}` + setup) kalah timeout 5s Jest saat suite penuh. (Fix `testTimeout: 30000` di `jest.config.js`; 35/35 stabil 2x berturut-turut.)
- [ ] Panel register publik (`/register`) dihapus — pembuatan akun staf lewat `/users`. Storefront Nuxt bebas membuat akun customer sendiri.
- [RESOLVED] Halaman Logs (admin) di panel belum ada — API `/logs` sudah siap. (Phase F: halaman `/logs` sudah ada di panel.)
