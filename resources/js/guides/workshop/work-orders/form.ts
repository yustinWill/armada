import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Mencatat kendaraan masuk atau mengubah work order: siapa, keluhan, barang yang dipakai, jasa dan mekaniknya.',
  who: 'Kepala dan Admin Bengkel (Pemilik juga bisa).',
  tasks: [
    {
      title: 'Kendaraan masuk',
      can: 'entry',
      steps: [
        'Pilih **Kendaraan**. Belum ada? Klik tanda **+** di sebelahnya untuk menambahnya.',
        'Isi **Sopir**, **Mekanik** (boleh menyusul) dan **Keluhan**.',
        'Pilih **Pembayaran**. Untuk **Potong**, isi **Ditagih ke** (orang yang dipotong).',
        'Klik **Simpan**. Kolom **Keluar** dibiarkan kosong.',
      ],
      result: 'Work order terbuat dan kendaraan terlihat di Dasbor dan Papan Mekanik.',
    },
    {
      title: 'Menambah barang dan jasa',
      can: 'entry',
      steps: [
        'Klik **Tambah barang**, pilih barang, lalu isi **Qty**. **Harga jual** terisi dari master dan boleh diubah.',
        'Klik **Tambah jasa**, pilih jasa dan isi **Fee**. Pilih satu mekanik atau lebih di kolom **Mekanik**: wajib untuk tiap jasa.',
        'Periksa total di bawah, lalu **Simpan**.',
      ],
      result: 'Barang yang punya jasa pasang bawaan otomatis menambah baris jasanya (sekali per work order).',
    },
    {
      title: 'Menyelesaikan saat disimpan',
      can: 'entry',
      steps: [
        'Isi **Keluar**, atau klik **Keluar sekarang** di bawah kolomnya.',
        'Pastikan ada minimal satu barang atau jasa, lalu **Simpan**.',
      ],
      result: 'Stok barang keluar dengan HPP rata-rata, faktur diposting, dan untuk Potong tercatat potongan atas orangnya.',
    },
  ],
  terms: [
    ['Stok', 'Stok sistem barang itu sekarang. Merah bila kurang dari Qty yang diisi.'],
    ['HPP rata²', 'Harga beli rata-rata barang itu. Tulisan **HPP Rp 0** berarti harga belinya belum ada, jadi margin belum bisa dihitung.'],
    ['Bagian per mekanik', 'Fee jasa × 60%, dibagi rata bila jasa dikerjakan beberapa mekanik. Ini yang masuk Komisi Mekanik.'],
    ['Jatuh tempo', 'Muncul untuk Kredit. Kosong = 30 hari dari tanggal keluar.'],
    ['Ditagih ke', 'Kosong untuk truk Hauling kita berarti ditagihkan ke Hauling yang menjalankannya (namanya tampil di kolom). Kendaraan luar kosong berarti ditagih ke pemiliknya; untuk Kredit kendaraan luar wajib ada penagihnya.'],
  ],
  notes: [
    'Kendaraan Internal ditagihkan ke Hauling sebagai biaya truk itu, tidak pernah dipotong. Kotak biru di formulir menjelaskan untuk truk sendiri atau truk mitra.',
    'Setiap kali disimpan, work order dihitung ulang: stok, total, potongan dan tagihan ke Hauling mengikuti isi terbaru.',
    'Tanggal keluar di periode terkunci ditolak. Potongan yang sudah ditutup di slip, settlement, komisi atau gaji tidak ikut berubah bila work order diubah lagi.',
    'Work order dari saldo awal Lark tidak bisa diubah.',
  ],
} satisfies Guide
