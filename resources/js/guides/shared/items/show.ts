import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Kartu stok satu barang: setiap barang masuk dan keluar dengan saldo berjalan. Buka untuk mencari tahu kenapa stok atau HPP-nya sekian.',
  who: 'Kepala dan Admin, Akuntan dan Pemilik.',
  tasks: [
    {
      title: 'Menelusuri mutasi',
      steps: [
        'Pilih **Sumber** untuk melihat satu jenis mutasi saja, atau cari nomor dokumen.',
        'Klik nomor dokumen untuk membuka pembelian, nota kasir, work order atau stok opname asalnya.',
      ],
    },
    {
      title: 'Mengubah data barang',
      can: 'entry',
      steps: ['Klik **Ubah** di kanan atas, ubah yang perlu, lalu **Simpan**.'],
    },
  ],
  terms: [
    ['Sumber', 'Saldo awal, Pembelian, Penjualan (Kasir), Work order, atau Penyesuaian (Stok Opname).'],
    ['Harga pokok', 'Barang masuk: harga beli per satuan. Barang keluar: HPP rata-rata sampai tanggalnya.'],
    ['Saldo · Nilai saldo', 'Jumlah dan nilai stok setelah mutasi itu, dihitung urut tanggal dari mutasi pertama.'],
    ['HPP rata-rata', 'Nilai saldo dibagi saldo setelah mutasi itu.'],
    ['Stok', 'Merah bila di bawah atau sama dengan stok minimum.'],
  ],
  notes: [
    'Mutasi tidak diubah di sini: ubah pembelian atau work order asalnya, batalkan nota kasirnya, atau buat stok opname untuk menyesuaikan.',
    'Mutasi bertanggal sampai tanggal penguncian tidak bisa berubah.',
  ],
} satisfies Guide
