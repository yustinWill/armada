import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar semua pekerjaan kendaraan di bengkel. Buka untuk mencatat kendaraan masuk, menyelesaikan pekerjaan, atau mencari work order lama.',
  who: 'Kepala dan Admin Bengkel mencatat dan menyelesaikan. Kasir, Akuntan dan Pemilik melihat (Pemilik juga bisa mencatat).',
  tasks: [
    {
      title: 'Mencatat kendaraan masuk',
      can: 'entry',
      steps: [
        'Klik **Kendaraan masuk** di kanan atas.',
        'Isi kendaraan, keluhan, pembayaran, lalu barang dan jasa bila sudah diketahui.',
        'Kosongkan **Keluar** selama kendaraan masih dikerjakan, lalu **Simpan**.',
      ],
      result: 'Work order muncul di tab **Di bengkel** dengan nomor WO berikutnya.',
    },
    {
      title: 'Kendaraan selesai dan keluar',
      can: 'entry',
      steps: [
        'Di tab **Di bengkel**, klik **Selesai** pada barisnya.',
        'Baca pertanyaannya, lalu klik **Ya, selesai**.',
      ],
      result: 'Stok barang keluar dan faktur diposting. Work order pindah ke tab **Selesai**. Bila belum ada barang atau jasa, muncul pesan merah dan tidak jadi selesai.',
    },
    {
      title: 'Mencari work order',
      steps: [
        'Ketik nomor, plat, atau nama pelanggan di kotak cari.',
        'Pilih tab **Di bengkel**, **Selesai** atau **Semua**, dan saring menurut pembayaran.',
        'Klik nomor WO atau ikon mata untuk melihat rinciannya; ikon pensil mengubahnya.',
      ],
    },
  ],
  terms: [
    ['Keluar · mekanik', 'Tanggal kendaraan keluar. Tulisan **Di bengkel** berarti belum keluar; di bawahnya nama mekanik atau "menunggu mekanik".'],
    ['Ditagih ke', 'Pihak yang membayar. Truk Hauling kita ditagih ke Hauling yang menjalankannya (antar-perusahaan), baris kecilnya menyebut caranya.'],
    ['Tunai', 'Dibayar saat kendaraan keluar.'],
    ['Kredit', 'Ditagih ke pemilik dan masuk Piutang. Jatuh tempo 30 hari setelah keluar, kecuali diisi lain.'],
    ['Potong', 'Dipotong dari slip, settlement, komisi atau gaji orangnya saat pembayaran periode dibuat.'],
  ],
  notes: [
    'Work order yang tanggal keluarnya di periode terkunci tidak bisa diubah atau diselesaikan (pesan 409). Work order yang masih di bengkel tidak pernah terkunci.',
    'Saldo awal dari Lark tidak punya baris barang dan tidak bisa diubah.',
  ],
} satisfies Guide
