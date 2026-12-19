import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Laba rugi satu periode atau satu bulan, per perusahaan atau digabung. Buka untuk melihat dari mana tiap angka datang dan berapa laba bersihnya.',
  who: 'Pemilik dan Akuntan',
  tasks: [
    {
      title: 'Membaca laba rugi',
      steps: [
        'Halaman terbuka pada bulan berjalan. Pilih **Per periode** atau **Per bulan** dan periodenya di kanan atas.',
        'Pilih tab **Gabungan**, **Hauling**, **Bengkel** atau **Kantin**.',
        'Baca dari atas: pendapatan, harga pokok, laba kotor, beban, laba bersih. Di bawah tiap baris ada penjelasan cara menghitungnya.',
      ],
    },
    {
      title: 'Menelusuri satu angka',
      steps: [
        'Di tab perusahaan, klik baris yang bertanda **catatan, klik untuk membuka** untuk melihat catatan yang menjumlahkannya.',
        'Klik nama catatan (truk, work order, hari, gaji) untuk membuka halamannya.',
        'Di tab **Gabungan**, klik nama perusahaan untuk pindah ke tab-nya. Tombol di kanan atas tab membuka halaman rinci perusahaan itu.',
      ],
    },
  ],
  terms: [
    ['Gabungan', 'Jumlah ketiga perusahaan. Tagihan Bengkel ke truk Hauling dikeluarkan dari pendapatan Bengkel dan harga pokok Hauling supaya tidak dihitung dua kali; labanya tidak berubah.'],
    ['Bagian mitra', 'Laba truk milik mitra. Itu hak mitra lewat settlement, jadi diambil dari laba Hauling.'],
    ['Laba kotor', 'Total pendapatan dikurangi total harga pokok.'],
    ['Laba bersih', 'Laba kotor dikurangi total beban (leasing, gaji, Biaya Operasional, komisi mekanik).'],
    ['Merah', 'Angka subtotal atau hasil di bawah nol.'],
  ],
  notes: [
    'Per bulan menjumlahkan kedua periode setengah bulan; gaji dan leasing tetap per periode penuh.',
    'Periode yang sudah ditutup memakai angka leasing saat ditutup. Gaji yang belum diposting dihitung dari perkiraan gaji pokok.',
    'Halaman ini hanya untuk dibaca.',
  ],
} satisfies Guide
