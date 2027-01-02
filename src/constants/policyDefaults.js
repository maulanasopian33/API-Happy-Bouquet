// Konten awal dari halaman toko. Tidak menimpa data tersimpan atau daftar kosong eksplisit.
const shipping = [
  {
    title: 'Kapan pesanan bisa dikirim?',
    content: 'Jadwalkan pengiriman mulai besok. Untuk pesanan pre-order, ikuti waktu persiapan terlama dalam keranjang Anda. Admin akan mengonfirmasi jadwal dan ongkir sesuai alamat tujuan.',
  },
  {
    title: 'Bagaimana jika pesanan berupa hadiah?',
    content: 'Isi nama dan nomor penerima di checkout. Bila penerima berhalangan, hubungi admin untuk menyepakati pengantaran kembali dan biayanya.',
  },
];

const returns = [
  {
    title: 'Bagaimana cara mengajukan klaim?',
    content: 'Untuk bunga segar, ajukan klaim paling lambat 2 jam setelah paket diterima.\n\n1. Jika ada kerusakan, foto buket sebelum dibuka atau diubah.\n2. Kirim nomor pesanan dan foto bukti melalui WhatsApp.\n3. Tim akan memeriksa klaim dan memberikan solusi dalam waktu maksimal 30 menit.',
  },
  {
    title: 'Pesanan seperti apa yang bisa dikembalikan?',
    content: 'Bunga layu saat diterima dapat diganti atau dikembalikan dananya. Jika barang tidak sesuai pesanan atau kami salah mengirim ke alamat lain, kami akan mengirim ulang.\n\nKlaim tidak berlaku jika pembeli berubah pikiran, memberikan alamat yang salah, atau tidak ada yang menerima pesanan.',
  },
  {
    title: 'Berapa lama pengembalian dana diproses?',
    content: 'Transfer bank atau dompet digital memerlukan 1–3 hari kerja. Kredit toko atau voucher langsung tersedia.',
  },
  {
    title: 'Bagaimana jika kurir terlambat?',
    content: 'Jika pengiriman terlambat lebih dari 2 jam dari batas slot waktu yang dipilih karena kendala operasional kami, kami akan memberikan voucher kompensasi atau diskon 20%.',
  },
  {
    title: 'Apakah biaya ongkir dikembalikan?',
    content: 'Untuk pengembalian dana penuh karena kesalahan kami, biaya ongkir akan dikembalikan sepenuhnya.',
  },
];

const terms = [
  {
    title: 'Keaslian & Variabilitas Produk',
    content:
      'Setiap buket bunga adalah karya tangan unik. Kami berupaya keras untuk mencocokkan desain dengan foto katalog.\n\n• Musiman: Jika bunga tertentu tidak tersedia, kami akan menggantinya dengan nilai yang setara atau lebih tinggi.\n• Visual: Warna bunga dapat sedikit berbeda karena pencahayaan atau resolusi layar Anda.',
  },
  {
    title: 'Ketentuan Pembayaran',
    content:
      'Pembayaran harus diselesaikan secara penuh sebelum pesanan diproses dan dikirim.\n\n• Harga: Semua harga yang tertera sudah termasuk pajak yang berlaku.\n• Voucher: Penggunaan kode promo hanya berlaku satu kali per transaksi kecuali dinyatakan lain.',
  },
  {
    title: 'Tanggung Jawab Akun',
    content:
      'Anda bertanggung jawab untuk menjaga kerahasiaan informasi akun dan kata sandi Anda.\n\n• Akurasi: Anda setuju untuk memberikan informasi yang akurat dan terkini untuk kemudahan pengiriman.\n• Penyalahgunaan: Kami berhak menonaktifkan akun yang terindikasi melakukan penipuan atau spam.',
  },
  {
    title: 'Hak Kekayaan Intelektual',
    content:
      'Seluruh konten dalam situs web (foto, teks, logo, desain) adalah milik eksklusif kami.\n\n• Larangan: Dilarang keras menggandakan atau menyebarluaskan konten tanpa izin tertulis.\n• Lisensi: Penggunaan logo kami oleh pihak ketiga hanya diperbolehkan untuk keperluan rujukan media resmi.',
  },
];

module.exports = {
  page_shipping_content: JSON.stringify(shipping),
  page_returns_content: JSON.stringify(returns),
  page_terms_content: JSON.stringify(terms),
};
