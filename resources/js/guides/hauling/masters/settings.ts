import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Angka dasar Hauling: persen uang jalan, toleransi solar, dan harga solar. Buka bila kebijakan atau harga berubah.',
  who: 'Kepala Hauling mengubah; Akuntan, Admin dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mengubah pengaturan',
      can: 'masters',
      steps: [
        'Ubah angka yang perlu di kartu **Sopir & solar**.',
        'Klik **Simpan**.',
      ],
      result: 'Uang jalan dan harga berlaku untuk surat tugas dan klaim yang dibuat sesudahnya. Siapa mengubah apa tercatat di Riwayat Perubahan di bawah.',
    },
  ],
  terms: [
    ['Uang jalan', 'Persen dari upah sopir yang dibayar saat truk berangkat. Sisanya dibayar di Slip Sopir, setelah dikurangi uang jalan ini.'],
    ['Toleransi solar', 'Persen dari standar solar rute yang masih dianggap wajar.'],
    ['Atau liter per ritase', 'Toleransi dalam liter untuk tiap ritase. Batas klaim = yang lebih besar antara persen dan liter. 0 = hanya persen.'],
    ['Harga solar pelabuhan / tangki WSTA', 'Rupiah per liter, untuk menilai solar yang diisi di sana.'],
  ],
  notes: [
    'Uang jalan disalin ke surat tugas saat terbit, dan harga solar ke klaim saat dibuat; yang lama tidak berubah. Toleransi solar dibaca dari angka terbaru saat klaim diperiksa.',
    'Klaim solar yang melewati batas harus disetujui atau dipotong dari slip sopir berikutnya (Klaim Solar).',
  ],
} satisfies Guide
