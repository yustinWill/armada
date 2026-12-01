import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar semua truk, milik sendiri dan milik mitra, dengan leasing dan DP-nya. Buka untuk menambah truk, mengubah datanya, atau menonaktifkan truk yang sudah dijual.',
  who: 'Kepala Hauling mengubah data truk; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menambah truk',
      can: 'masters',
      steps: [
        'Klik **Tambah truk**.',
        'Isi **Kode lambung** (wajib, tidak boleh kembar), **No. polisi**, **Tipe**, dan **Mulai beroperasi**.',
        'Untuk truk mitra, pilih **Mitra**; kosongkan bila milik sendiri. Isi **Kapasitas tangki (L)** bila ada.',
        'Isi **Leasing per bulan**, **Sisa leasing**, **Cicilan DP per bulan** dan **Sisa DP** (0 bila tidak ada).',
        'Klik **Simpan**.',
      ],
      result: 'Truk muncul di daftar dan bisa dipilih di surat tugas.',
    },
    {
      title: 'Mengubah data atau menonaktifkan truk',
      can: 'masters',
      steps: [
        'Klik ikon pensil pada barisnya.',
        'Ubah isiannya. Untuk truk yang sudah dijual atau tidak dipakai lagi, hapus centang **Aktif**.',
        'Klik **Simpan**.',
      ],
      result: 'Truk nonaktif tampil abu-abu di kolom Status. Riwayatnya tetap ada.',
    },
    {
      title: 'Menyaring dan membuka truk',
      steps: ['Pakai tab **Semua**, **Milik sendiri** atau **Mitra**, atau kolom cari. Klik kode truk untuk membuka halamannya.'],
    },
  ],
  terms: [
    ['Kepemilikan', '**Milik sendiri**, atau nama mitra pemilik truk. Truk mitra masuk Settlement Mitra.'],
    ['Ritase seumur / Pendapatan seumur', 'Semua ritase selesai dan pendapatannya sejak truk tercatat, bukan hanya periode ini.'],
    ['Sisa leasing', 'Sisa cicilan leasing. Berkurang otomatis tiap periode dikunci. 0 = sisanya tidak dicatat dan leasing bulanan terus dihitung. Di bawahnya, "DP" = sisa DP.'],
    ['Leasing per bulan', 'Dibagi dua: separuhnya jadi biaya tiap periode (1–14 dan 15–akhir bulan).'],
    ['Cicilan DP per bulan', 'Khusus truk mitra: separuhnya dipotong dari settlement tiap periode, tidak lebih dari sisa DP.'],
    ['Kapasitas tangki', 'Dipakai memperkirakan solar yang tersisa di tangki truk.'],
    ['Aktif / Nonaktif', 'Aktif = dipakai di surat tugas, Kinerja Truk, dan laporan; truk aktif yang tidak jalan tetap menanggung leasing. Nonaktif = tidak dipakai lagi.'],
  ],
  notes: [
    'Surat tugas yang sudah terbit tidak berubah bila data truk diubah.',
    'Perubahan data truk tercatat di Riwayat Perubahan.',
  ],
} satisfies Guide
