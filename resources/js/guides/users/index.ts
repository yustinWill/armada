import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Mengatur siapa yang bisa masuk ke aplikasi dan apa yang boleh dilakukannya. Buka saat ada staf baru, staf pindah tugas, atau akun perlu ditutup.',
  who: 'Pemilik saja',
  tasks: [
    {
      title: 'Menambah pengguna',
      steps: [
        'Klik **Tambah pengguna**.',
        'Isi **Nama**, **Email** dan **Kata sandi** (minimal 8 karakter).',
        'Pilih **Peran grup** bila orang ini Pemilik atau Akuntan. Bila tidak, biarkan dan pilih peran di tiap perusahaan.',
        'Klik **Simpan**.',
      ],
      result: 'Pengguna muncul di tabel dan bisa masuk dengan email dan kata sandi itu.',
    },
    {
      title: 'Mengubah peran atau kata sandi',
      steps: [
        'Klik ikon pensil pada barisnya.',
        'Ganti peran, atau isi **Kata sandi baru** (kosongkan bila tidak diganti).',
        'Klik **Simpan**.',
      ],
      result: 'Kata sandi baru mengeluarkan orang itu dari semua perangkat.',
    },
    {
      title: 'Menonaktifkan pengguna',
      steps: [
        'Klik ikon pensil pada barisnya.',
        'Hilangkan centang **Aktif**, lalu **Simpan**.',
      ],
      result: 'Baris diberi tanda **Nonaktif** dan orangnya tidak bisa masuk lagi.',
    },
  ],
  terms: [
    ['Pemilik', 'Semua perusahaan, semua hak.'],
    ['Akuntan', 'Semua perusahaan; melihat, mengelola periode, pembayaran dan laporan.'],
    ['Kepala', 'Per perusahaan: menyetujui, mengelola periode, pembayaran, data master dan laporan.'],
    ['Admin', 'Per perusahaan: mencatat transaksi harian, kasir dan laporan.'],
    ['Kasir', 'Per perusahaan: hanya kasir.'],
    ['semua', 'Di kolom perusahaan: orang bergrup Pemilik atau Akuntan otomatis memegang semua perusahaan.'],
  ],
  notes: [
    'Sopir dan mekanik tidak perlu akun; cukup dicatat sebagai kontak.',
    'Setiap pengguna butuh peran grup atau peran di minimal satu perusahaan. Peran grup menggantikan peran per perusahaan.',
    'Anda tidak bisa mencabut peran Pemilik atau menonaktifkan akun Anda sendiri.',
    'Perubahan tercatat di Riwayat Perubahan.',
  ],
} satisfies Guide
