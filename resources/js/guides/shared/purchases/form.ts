import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Mencatat satu faktur pemasok. Simpan = stok masuk pada harga beli, dan HPP rata-rata barangnya ikut bergerak.',
  who: 'Kepala dan Admin Bengkel atau Kantin.',
  tasks: [
    {
      title: 'Mengisi pembelian',
      can: 'entry',
      steps: [
        'Isi **Tanggal** dan pilih **Pemasok**. Pemasok baru: klik **+** di sampingnya, isi, lalu **Simpan**; ia langsung terpilih.',
        'Isi **No. faktur pemasok** bila ada, dan pilih **Pembayaran**. **Kredit** wajib diberi **Jatuh tempo**.',
        'Di **Barang**, cari barangnya. Harga beli barang itu dari Barang & Stok terisi otomatis; ubah sesuai faktur.',
        'Isi **Qty**. Barang yang punya satuan beli bisa dibeli per dus/pak atau per satuan: pilih di samping qty, harga ikut menyesuaikan.',
        '**Tambah barang** untuk baris berikutnya, periksa **Total**, lalu **Simpan**.',
      ],
      result: 'Rincian pembelian terbuka. Stok bertambah; pembelian kredit muncul di Hutang.',
    },
    {
      title: 'Mengubah pembelian',
      can: 'entry',
      steps: [
        'Ubah yang salah, lalu **Simpan**. **Batal** kembali tanpa menyimpan.',
      ],
      result: 'Semua barisnya diganti dan stok masuknya diposting ulang pada harga beli yang baru.',
    },
  ],
  terms: [
    ['Harga beli', 'Per satuan yang dipilih di baris itu (per dus bila dibeli per dus). Di bawah qty tampil jumlah dan harganya per satuan stok.'],
    ['Jumlah', 'Qty × harga beli.'],
  ],
  notes: [
    'Pembelian yang sudah dibayar sebagian ke pemasok harus tetap Kredit, dengan total minimal sebesar yang sudah dibayar.',
    'Tanggal di periode yang sudah dikunci ditolak.',
  ],
} satisfies Guide
