import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Laba kantin satu periode, rinci per hari: penjualan, HPP, laba kotor, dan laba bersih setelah gaji dan biaya operasional.',
  who: 'Kepala dan Admin Kantin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Melihat laba satu periode',
      steps: [
        'Pilih periode di kanan atas (‹ › untuk periode sebelum atau sesudahnya).',
        'Baca empat kotak di atas, lalu tabel **Per hari** untuk hari yang tidak biasa.',
      ],
    },
    {
      title: 'Memperbaiki laba yang salah karena harga',
      can: 'entry',
      steps: [
        'Bila pita kuning muncul, klik **Lihat & perbaiki**.',
        'Ikuti saran tiap barang lewat tautannya ke Barang & Stok.',
      ],
      result: 'Barang hilang dari pita kuning setelah harga belinya tidak lagi di atas harga jual.',
    },
  ],
  terms: [
    ['Penjualan', 'Nota kasir ditambah rekap harian dari sheet lama di periode itu.'],
    ['HPP', 'Harga pokok barang yang terjual, dengan rata-rata bergerak: tiap barang keluar dinilai pada rata-rata harga beli sampai tanggalnya.'],
    ['Laba kotor · margin', 'Penjualan − HPP, dan persennya dari penjualan.'],
    ['Laba bersih', 'Laba kotor − gaji karyawan Kantin − Biaya Operasional periode itu. Gaji = slip yang sudah diposting (pokok + lembur + bonus); sebelum diposting dipakai gaji pokok sebagai perkiraan, hanya di periode 15–akhir bulan.'],
    ['rekap sheet', 'Hari yang penjualannya (sebagian) dari rekap harian sheet lama: tidak ada rincian barang dan nota.'],
  ],
  notes: [
    'Saat dibuka, halaman menampilkan periode penjualan terakhir.',
    'Pita kuning berarti ada barang yang harga belinya di atas harga jual: HPP dan laba kotor barang itu salah sampai harganya diperbaiki. Kelipatan 1,5× atau lebih biasanya harga per dus yang dicatat sebagai harga per pcs.',
    'Biaya listrik, sewa dan sejenisnya dicatat di Biaya Operasional; gaji di Gaji Karyawan.',
  ],
} satisfies Guide
