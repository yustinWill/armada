import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu pembelian: pemasok, cara bayar dan barang yang masuk stok.',
  who: 'Kepala dan Admin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Membetulkan pembelian ini',
      can: 'entry',
      steps: ['Klik **Ubah**, betulkan, lalu **Simpan**.'],
      result: 'Barang dan stok masuknya diposting ulang pada harga beli yang baru.',
    },
    {
      title: 'Membayar pembelian kredit',
      can: 'payments',
      steps: ['Klik angka **Sudah dibayar** untuk membuka Hutang pada pembelian ini, lalu **Catat bayar**.'],
    },
  ],
  terms: [
    ['Jatuh tempo', 'Merah bila sudah lewat dan belum lunas.'],
    ['Qty', 'Dalam satuan pembelian; bila dibeli per dus/pak, di bawahnya tampil jumlahnya dalam satuan stok.'],
  ],
  notes: [
    'Nama pemasok membuka kontaknya; nama barang membuka kartu stoknya.',
    'Saldo awal dari Lark tidak punya tombol **Ubah**.',
  ],
} satisfies Guide
