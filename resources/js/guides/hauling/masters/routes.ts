import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Daftar rute pit ke pelabuhan dengan jarak, standar solar, dan upah sopir. Buka untuk menambah rute, mengubah upah, atau menyetel ulang standar solar.',
  who: 'Kepala Hauling mengubah; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Menambah atau mengubah rute',
      can: 'masters',
      steps: [
        'Klik **Tambah rute**, atau ikon pensil pada rute yang ada.',
        'Isi **Kode**, **Dari (pit)**, **Ke (pelabuhan)**, **Jarak (km)**, **Standar solar per ritase (L)** dan **Upah standar (Rp)**. Pit dan pelabuhan dipilih dari Pit & Pelabuhan.',
        'Bila sopir truk tertentu dibayar lain, klik **Tambah truk** di **Upah per truk**, pilih truknya, isi upahnya.',
        'Klik **Simpan**.',
      ],
      result: 'Rute berlaku untuk surat tugas baru. Yang sudah terbit tidak berubah.',
    },
    {
      title: 'Kalibrasi standar solar',
      can: 'masters',
      steps: [
        'Klik **Kalibrasi standar solar**.',
        'Pilih **Dari** dan **Sampai** (awalnya 60 hari terakhir). Tabel menunjukkan standar sekarang dan rata-rata solar yang benar-benar dipakai.',
        'Centang rute yang mau diganti. Rute dengan sedikit ritase tidak dicentang otomatis.',
        'Klik **Terapkan ke … rute**.',
      ],
      result: 'Standar solar rute yang dicentang diganti dengan rata-rata terukur. Pesan hijau menyebut perubahannya.',
    },
  ],
  terms: [
    ['Jarak', 'Dipakai menghitung pendapatan: ton ditagih × jarak × tarif pelanggan.'],
    ['Standar solar', 'Liter solar yang wajar untuk satu ritase di rute itu. Menjadi dasar batas toleransi klaim solar.'],
    ['L/km', 'Standar solar dibagi jarak.'],
    ['Upah standar', 'Upah sopir per ritase bila truknya tidak punya upah sendiri di rute itu.'],
    ['Upah khusus', 'Jumlah truk yang upahnya lain dari upah standar.'],
  ],
  notes: [
    'Upah dan uang jalan sebuah surat tugas disalin saat terbit. Uang jalan = persen upah dari Pengaturan Hauling.',
    'Kalibrasi menentukan batas toleransi, jadi juga jumlah potongan solar di klaim berikutnya. Klaim untuk beberapa ritase dibagi menurut standarnya.',
    'Perubahan rute tercatat di Riwayat Perubahan, terlihat di halaman rutenya.',
  ],
} satisfies Guide
