import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Menambah perusahaan baru, misalnya Hauling kedua, dan mengubah nama perusahaan. Buka saat usaha bertambah.',
  who: 'Pemilik saja',
  tasks: [
    {
      title: 'Menambah perusahaan',
      steps: [
        'Klik **Tambah perusahaan**.',
        'Isi **Kode** (huruf besar dan angka, 2–8 karakter, belum dipakai), **Nama** dan **Singkatan**.',
        'Pilih **Jenis**: Hauling, Bengkel atau Kantin.',
        'Pilih **Periode mulai**: perusahaan baru mendapat periode itu dan semua yang sesudahnya.',
        'Klik **Simpan**.',
      ],
      result: 'Perusahaan baru muncul di tabel dan bisa dibuka di /KODE. Beri pengguna perannya di Pengguna & peran; sebelum itu hanya Pemilik dan Akuntan yang melihatnya.',
    },
    {
      title: 'Mengubah nama',
      steps: ['Klik ikon pensil pada barisnya.', 'Ganti **Nama** atau **Singkatan**, lalu **Simpan**.'],
      result: 'Nama baru tampil di seluruh aplikasi. Kode dan jenis tidak bisa diubah.',
    },
  ],
  terms: [
    ['Jenis', 'Menentukan halaman, menu dan angka yang dimiliki perusahaan. Kode hanya alamat dan nama pendek; dua perusahaan sejenis bekerja sama persis.'],
    ['Kode', 'Alamat perusahaan, misalnya /H2. Perusahaan pertama tiap jenis memakai kode HL, WS dan KT.'],
    ['Periode', 'Jumlah periode perusahaan, dari yang pertama sampai terakhir.'],
    ['Pengguna', 'Jumlah pengguna yang punya peran per perusahaan itu (Pemilik dan Akuntan tidak dihitung).'],
  ],
  notes: [
    'Periode disalin dari perusahaan lain dengan kode, nama dan tanggal yang sama, dari **Periode mulai** ke atas, agar angka Pemilik bisa dibandingkan antar perusahaan. Periode berikutnya ditambah di halaman Periode perusahaan itu sendiri.',
    'Bengkel baru otomatis mendapat semua truk Hauling sebagai kendaraan internal. Truk yang dibuat kemudian ikut tercatat.',
    'Kode truk harus unik di semua perusahaan Hauling, bukan hanya di satu perusahaan.',
    'Peran (Kepala, Admin, Kasir) diberikan di Pengguna & peran, bukan di sini.',
    'Perusahaan tidak bisa dihapus. Perubahan tercatat di Riwayat Perubahan.',
  ],
} satisfies Guide
