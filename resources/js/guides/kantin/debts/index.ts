import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Siapa yang masih berutang ke kantin dan berapa. Buka untuk melihat nota kreditnya, menerima pelunasan tunai, atau melihat di mana kreditnya bisa dipotong.',
  who: 'Semua peran Kantin melihat. Kepala Kantin, Akuntan dan Pemilik menerima dan membatalkan pelunasan.',
  tasks: [
    {
      title: 'Melihat nota kredit seseorang',
      steps: [
        'Klik namanya, atau **Nota** di barisnya.',
        'Klik nomor nota untuk membuka rinciannya.',
      ],
    },
    {
      title: 'Menerima pelunasan tunai',
      can: 'payments',
      steps: [
        'Klik **Terima pelunasan** di baris orangnya (atau di jendela notanya).',
        'Terima uang sebesar yang tertulis, lalu klik **Terima Rp …**.',
      ],
      result: 'Semua kredit orang itu yang belum dibayar menjadi lunas sekaligus, dan ia hilang dari daftar. Pelunasan muncul di **Pelunasan 30 hari terakhir**.',
    },
    {
      title: 'Membatalkan pelunasan yang salah',
      can: 'payments',
      steps: [
        'Di **Pelunasan 30 hari terakhir**, klik **Batalkan** pada barisnya.',
        'Klik **Batalkan pelunasan**.',
      ],
      result: 'Nota-notanya kembali belum dibayar dan orangnya muncul lagi di daftar. Tercatat di Riwayat Perubahan.',
    },
  ],
  terms: [
    ['Kredit', 'Jumlah nota kredit kantin orang itu yang belum dibayar, hari ini.'],
    ['Jenis', 'Peran orang itu di Kontak: Sopir, Mekanik, Mitra, atau Karyawan untuk yang lain.'],
    ['Bisa dipotong di', 'Pembayaran periode yang menawarkan potong kredit orang ini: Slip sopir (sopir), Komisi mekanik (mekanik), Settlement mitra (mitra truk) atau Gaji karyawan (karyawan di daftar Gaji Karyawan salah satu perusahaan). **– (bayar tunai)** = tidak ada; ia melunasi di sini.'],
  ],
  notes: [
    'Pelunasan di sini selalu untuk seluruh kredit orang itu, tidak bisa sebagian.',
    'Kantin tidak memutuskan potong gaji. Saat slip, komisi, settlement atau gaji dibuat, pembuatnya mencentang siapa yang kreditnya dipotong; yang dicentang hilang dari daftar ini dan notanya menjadi **Kredit · dipotong gaji**.',
    'Kredit yang sudah dipotong gaji tidak bisa dibatalkan dari halaman ini.',
  ],
} satisfies Guide
