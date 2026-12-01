import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Belanja barang dari pemasok: suku cadang untuk Bengkel, barang dagangan untuk Kantin. Setiap pembelian menambah stok.',
  who: 'Kepala dan Admin mencatat dan mengubah. Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mencatat pembelian',
      can: 'entry',
      steps: [
        'Klik **Catat pembelian**.',
        'Isi formulirnya (lihat Panduan di halaman itu), lalu **Simpan**.',
      ],
      result: 'Rincian pembelian terbuka dan stok barangnya bertambah.',
    },
    {
      title: 'Mencari pembelian',
      steps: [
        'Pilih tab **Semua**, **Tunai** atau **Kredit**.',
        'Cari nomor, nomor faktur pemasok atau nama pemasok. Klik nomor untuk melihat barangnya.',
      ],
      result: '**Total tersaring** di bawah judul menjumlah semua pembelian yang cocok.',
    },
    {
      title: 'Membetulkan pembelian',
      can: 'entry',
      steps: ['Klik ikon pensil pada barisnya, ubah, lalu **Simpan**.'],
      result: 'Barang dan stok masuknya diposting ulang pada harga beli yang baru.',
    },
  ],
  terms: [
    ['Bayar', 'Tunai = dibayar saat beli. Kredit = masuk Hutang sampai dibayar.'],
    ['Jatuh tempo', 'Untuk pembelian kredit. Merah = sudah lewat dan belum lunas.'],
  ],
  notes: [
    'Pembelian kredit dibayar dan dicicil di halaman Hutang.',
    'Saldo awal dari Lark (tanpa rincian barang) tidak bisa diubah.',
    'Pembelian bertanggal sampai tanggal penguncian tidak bisa diubah.',
  ],
} satisfies Guide
