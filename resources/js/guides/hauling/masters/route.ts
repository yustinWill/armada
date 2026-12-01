import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu rute: ketentuannya, truk yang melewatinya, dan semua ritasenya. Buka untuk memeriksa upah dan standar solar atau melihat siapa saja yang jalan di sini.',
  who: 'Kepala Hauling mengubah rute; Admin, Akuntan dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mengubah rute',
      can: 'masters',
      steps: [
        'Klik **Ubah rute**.',
        'Ubah jarak, standar solar, upah standar, atau upah per truk.',
        'Klik **Simpan**.',
      ],
      result: 'Berlaku untuk surat tugas baru; yang sudah terbit tidak berubah.',
    },
    {
      title: 'Memeriksa pemakaian rute',
      steps: [
        'Di **Truk di rute ini**, lihat ritase, ton, pendapatan dan upah tiap truk, dan kapan terakhir jalan.',
        'Di **Ritase**, klik nomor surat tugas, truk atau sopir untuk membukanya.',
      ],
    },
  ],
  terms: [
    ['Upah standar', 'Upah sopir bila truknya tidak punya upah sendiri di rute ini. Di bawahnya: berapa truk yang upahnya khusus.'],
    ['Standar solar', 'Liter wajar per ritase, dan L/km di bawahnya.'],
    ['Truk di rute ini', 'Hanya ritase **selesai**, semua waktu.'],
    ['Ritase', '300 terakhir, terbaru di atas; yang batal tidak ikut.'],
  ],
  notes: ['Dari/Ke bisa diklik untuk membuka pit atau pelabuhannya.'],
} satisfies Guide
