import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Solar yang diisi sopir, dibanding standar liter rute yang dijalaninya. Kepala memutuskan tiap klaim: disetujui, atau kelebihannya dipotong dari slip sopir.',
  who: 'Admin dan Kepala Hauling mencatat; Kepala memutuskan; Pemilik dan Akuntan bisa melihat',
  tasks: [
    {
      title: 'Mencatat klaim',
      can: 'entry',
      steps: [
        'Klik **Klaim baru**.',
        'Isi **Tanggal**, **Truk** dan **Sopir**, lalu centang ritase di **Ritase yang diklaim**. Satu klaim boleh mencakup beberapa ritase truk yang sama.',
        'Isi **Liter di pelabuhan** dan **Liter dari tangki WSTA**. Bila semua ritase yang dicentang sudah mencatat solar saat Tiba, liter pelabuhan terisi sendiri dari sana.',
        'Periksa kotak di bawah: **Selisih** merah berarti melewati batas toleransi. Lalu **Simpan**.',
      ],
      result: 'Klaim muncul di tab **Menunggu**.',
    },
    {
      title: 'Memutuskan satu klaim',
      can: 'approve',
      steps: [
        'Di tab **Menunggu**, klik angka **Selisih** untuk melihat perhitungannya, atau nomor klaim untuk halamannya.',
        'Klik **Setujui** untuk menerima seluruhnya, atau **Potong** bila ada kelebihan di atas standar + toleransi.',
      ],
      result: 'Klaim pindah ke tab **Disetujui** atau **Dipotong**. Potongan masuk slip sopir berikutnya.',
    },
    {
      title: 'Menyetujui yang dalam toleransi sekaligus',
      can: 'approve',
      steps: [
        'Di tab **Menunggu**, pilih periodenya bila perlu.',
        'Klik **Setujui … dalam toleransi** di kanan atas, lalu **Setujui semua**.',
      ],
      result: 'Semua klaim menunggu yang tidak melewati batas disetujui. Yang melewati batas atau bertanda **dobel?** tetap diputuskan satu per satu.',
    },
  ],
  terms: [
    ['Diklaim · standar', 'Liter pelabuhan + liter tangki WSTA, dibanding jumlah standar liter rute semua ritase di klaim itu.'],
    ['Selisih', 'Liter di atas (+) atau di bawah (−) standar, dan persennya. Merah = melewati batas toleransi.'],
    ['Toleransi', 'Di bawah judul. Bila ada toleransi liter per ritase juga, yang dipakai yang lebih besar.'],
    ['Nilai', 'Liter × harga solar pelabuhan atau WSTA di Pengaturan Hauling saat klaim dicatat; liter pelabuhan dari Tiba memakai nilai notanya.'],
    ['Kelebihan', 'Liter di atas standar + toleransi × harga rata-rata klaim itu. Hanya ini yang dipotong, bukan seluruh selisih.'],
    ['dobel?', 'Ada klaim lain untuk truk yang sama di tanggal yang sama. Cek apakah pengisian yang sama tercatat dua kali.'],
    ['Melewati batas', 'Centang untuk hanya menampilkan klaim di atas standar + toleransi.'],
  ],
  notes: [
    'Angka di setiap tab menghitung rentang tanggal yang sedang dipilih. Pindah tab kembali ke **Semua waktu**.',
    'Hanya klaim yang masih **Menunggu** yang bisa diubah (ikon pensil).',
    'Setujui dan Potong dibatalkan dari halaman klaimnya (**Batal keputusan**), selama potongannya belum masuk slip sopir.',
    'Satu ritase hanya bisa masuk satu klaim.',
    'Klaim di periode yang sudah dikunci, atau klaim truk mitra yang periodenya sudah di-settlement, tidak bisa diubah lagi.',
    'Setiap klaim, juga yang masih menunggu, masuk biaya solar truk di laba truk. Potongan tidak mengubah biaya itu; ia mengurangi slip sopir.',
  ],
} satisfies Guide
