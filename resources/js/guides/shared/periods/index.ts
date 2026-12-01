import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Periode setengah bulan perusahaan ini (tanggal 1–14 dan 15–akhir bulan) dan tanggal penguncian. Slip sopir, settlement mitra, komisi mekanik, gaji dan laporan dihitung per periode.',
  who: 'Kepala menambah periode. Akuntan dan Pemilik mengatur penguncian. Peran lain melihat.',
  tasks: [
    {
      title: 'Menambah periode berikutnya',
      can: 'masters',
      steps: [
        'Klik **Tambah periode**. Kode, nama dan tanggal sudah terisi untuk setengah bulan berikutnya.',
        'Periksa, lalu **Simpan**.',
      ],
      result: 'Periode baru muncul di daftar dan di pemilih periode halaman lain.',
    },
    {
      title: 'Mengganti nama periode',
      can: 'masters',
      steps: [
        'Klik ikon pensil pada periode yang masih **Terbuka**.',
        'Ubah **Kode** atau **Nama**, lalu **Simpan**.',
      ],
    },
    {
      title: 'Mengunci data yang sudah dilaporkan',
      can: 'lock',
      steps: [
        'Klik **Ubah penguncian**.',
        'Isi **Kunci sampai**, biasanya hari terakhir periode yang sudah dilaporkan (paling lambat hari ini).',
        'Baca kotak yang muncul: apa yang belum selesai di periode itu (selesaikan dulu), dan dokumen yang sudah dibuat bila tanggal dimundurkan.',
        'Klik **Simpan**. **Buka semua** menghapus penguncian.',
      ],
      result: 'Periode sampai tanggal itu menjadi **Terkunci**.',
    },
  ],
  terms: [
    ['Terbuka', 'Data di periode ini masih bisa ditambah dan diubah.'],
    ['Terkunci', 'Sudah lewat tanggal penguncian: data bertanggal di dalamnya tidak bisa ditambah, diubah atau dihapus.'],
    ['Pita kuning', 'Periode yang sudah berakhir tetapi belum dikunci, dengan tanggal penguncian yang disarankan.'],
  ],
  notes: [
    'Periode selalu setengah bulan: tanggal 1–14 atau 15–akhir bulan. Tanggal lain ditolak.',
    'Gaji karyawan dibayar sekali sebulan, di periode 15–akhir.',
    'Pembayaran hari ini atas data lama tetap bisa dicatat setelah dikunci (mis. menandai slip dibayar).',
    'Di Hauling, mengunci juga mencatat leasing truk tiap periode yang ikut terkunci dan mengurangi sisa leasing, sekali saja; daftarnya tampil sebelum **Simpan**.',
    'Setelah dikunci, dokumen periode itu (slip, settlement, komisi, gaji) tidak bisa dibuat lagi; dokumen yang sudah ada tidak ikut berubah bila datanya diubah setelah penguncian dibuka.',
  ],
} satisfies Guide
