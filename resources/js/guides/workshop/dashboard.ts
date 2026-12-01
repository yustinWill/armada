import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Ringkasan Bengkel WSTA: apa yang ada di bengkel sekarang, siapa mengerjakan apa, dan penjualan periode yang dipilih. Buka tiap pagi atau sebelum rapat.',
  who: 'Semua peran di Bengkel (Kepala, Admin, Kasir), Akuntan dan Pemilik. Komisi dan laba bersih hanya untuk yang boleh melihat laporan.',
  tasks: [
    {
      title: 'Melihat kendaraan dan mekanik hari ini',
      steps: [
        'Lihat bagian **Saat ini**: ketiga kotak tidak tergantung periode.',
        'Di tabel **Di bengkel sekarang**, kendaraan paling lama masuk ada di atas. Klik plat untuk membuka work order-nya.',
        'Tulisan **Menunggu** berarti belum ada mekanik. Klik **Papan mekanik** untuk menugaskan.',
      ],
      result: 'Kendaraan yang tinggal lebih dari 3 hari berwarna kuning di kolom **Masuk**.',
    },
    {
      title: 'Melihat penjualan satu periode',
      steps: [
        'Di bagian **Periode**, pilih periode atau bulan lewat pemilih di kanan atas.',
        'Baca empat kotak, lalu grafik **Penjualan per hari** dan daftar **Terlaris**.',
        'Klik kotak **Penjualan**, tombol **Detail** atau judul **Terlaris** untuk membuka work order selesai yang membentuk angkanya.',
      ],
    },
    {
      title: 'Membereskan peringatan',
      can: 'entry',
      steps: [
        'Bila ada strip **Perlu dibereskan**, klik barisnya.',
        'Daftar **Barang & Stok** terbuka dengan filter barang tanpa harga beli. Isi harga belinya (atau catat pembelian).',
      ],
      result: 'Strip hilang bila tidak ada lagi penjualan barang tanpa HPP.',
    },
  ],
  terms: [
    ['Di bengkel sekarang', 'Work order yang belum diberi waktu keluar. Dikerjakan = sudah ada mekanik; menunggu = belum.'],
    ['Piutang belum lunas', 'Sisa work order kredit yang sudah selesai, ditambah potongan yang belum ditutup di slip, settlement, komisi atau gaji. Baris kecil menyebut bagian dari Hauling (antar-perusahaan).'],
    ['Stok di bawah minimum', 'Jumlah suku cadang yang stoknya sama dengan atau di bawah batas minimum di Barang & Stok, termasuk yang habis atau minus. Jasa tidak dihitung.'],
    ['Mekanik: Kerja / Siap', 'Kerja = ditugaskan di work order yang belum keluar. Siap = bebas. Siap berwarna kuning bila pekerjaan terakhirnya selesai 3 hari lalu atau lebih.'],
    ['Penjualan', 'Total work order yang keluar pada periode itu. Saldo awal dari Lark tidak dihitung. Panah hijau atau merah membandingkan dengan rentang sama panjang tepat sebelumnya.'],
    ['Margin barang', '(penjualan barang - harga beli) dibagi penjualan barang. Hanya baris yang harga belinya diketahui; persen di bawahnya menyatakan seberapa banyak penjualan barang yang diketahui. Di bawah 80% ditandai kuning: margin belum bisa dipercaya.'],
    ['Komisi mekanik', 'Beban komisi di Laba Rugi untuk satu periode atau satu bulan penuh. Untuk rentang lain tampil –.'],
    ['Laba bersih', 'Pendapatan dikurangi HPP, komisi, gaji dan biaya operasional, juga hanya untuk satu periode atau satu bulan penuh.'],
    ['Ke Hauling / Pelanggan luar', 'Penjualan per hari dibagi menurut pemilik kendaraan: truk Armada Hauling (ditagih antar-perusahaan) atau pelanggan luar.'],
    ['Terlaris', 'Lima barang atau jasa dengan nilai jual terbesar (qty × harga) di work order selesai periode itu.'],
  ],
  notes: [
    'Bagian Periode pertama kali terbuka pada bulan periode yang sedang dihitung komisinya.',
    'Waktu di tabel memakai WIB; tanggal dan periode dihitung dalam WITA.',
  ],
} satisfies Guide
