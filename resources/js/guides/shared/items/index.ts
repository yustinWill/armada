import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar barang dengan stok dan harga: suku cadang dan jasa di Bengkel, barang dagangan di Kantin. Buka untuk menambah barang, mengubah harga, atau melihat yang hampir habis.',
  who: 'Kepala dan Admin menambah dan mengubah. Kasir melihat stok dan harga jual saja; Akuntan dan Pemilik melihat semuanya.',
  tasks: [
    {
      title: 'Menambah barang',
      can: 'entry',
      steps: [
        'Klik **Tambah barang**.',
        'Isi **Kode**, **Nama**, **Jenis** dan **Satuan** (satuan jual dan stok, mis. pcs). **Stok minimum** memicu tanda merah.',
        'Bila dibeli per dus atau pak, isi **Satuan beli** dan **Isi per** dus itu.',
        'Isi **Harga beli** per satuan dan **Harga jual** (untuk jasa: **Fee**). Di Bengkel, suku cadang bisa diberi **Jasa pasang** yang ikut masuk work order.',
        'Klik **Simpan**.',
      ],
      result: 'Barang muncul di daftar dengan stok 0 sampai ada pembelian atau stok opname.',
    },
    {
      title: 'Mengubah harga atau data barang',
      can: 'entry',
      steps: [
        'Klik ikon pensil pada barisnya.',
        'Ubah yang perlu, lalu **Simpan**.',
      ],
      result: 'Harga jual baru dipakai untuk penjualan berikutnya; nota dan work order yang sudah ada tidak berubah.',
    },
    {
      title: 'Mencari yang perlu dibeli',
      steps: [
        'Klik tab **Di bawah minimum**.',
        'Belanjakan, lalu catat di Pembelian.',
      ],
    },
    {
      title: 'Melihat mutasi satu barang',
      can: 'reports',
      steps: ['Klik nama barang atau **Kartu stok** untuk membuka kartu stoknya.'],
    },
  ],
  terms: [
    ['Jenis', 'Suku cadang dan Barang punya stok; Jasa tidak.'],
    ['Stok', 'Saldo dari kartu stok. Merah = di bawah atau sama dengan stok minimum.'],
    ['HPP rata-rata', 'Nilai stok dibagi jumlahnya (rata-rata bergerak). Kuning **Rp 0** = belum ada harga beli; isi harga beli atau catat pembelian. Tab **Harga beli belum ada** menyaringnya.'],
    ['Nilai stok', 'Stok × HPP rata-rata. Jumlah seluruh barang tampil di bawah judul.'],
  ],
  notes: [
    'Stok tidak diketik di sini. Ia bertambah lewat Pembelian, berkurang lewat penjualan Kasir (Kantin) atau work order (Bengkel), dan disesuaikan lewat Stok Opname.',
    'Harga beli dipakai sebagai HPP sampai ada pembelian.',
    'Kode barang unik di dalam perusahaan ini; Bengkel dan Kantin punya daftar barang masing-masing.',
  ],
} satisfies Guide
