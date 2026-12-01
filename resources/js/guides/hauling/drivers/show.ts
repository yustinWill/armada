import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu sopir: rit, hari jalan, upah, klaim solar dan slipnya di periode terpilih, dan apa yang masih ia utang. Buka untuk menjawab pertanyaan sopir tentang upah atau potongannya.',
  who: 'Semua peran di Hauling serta Pemilik dan Akuntan; hanya melihat',
  tasks: [
    {
      title: 'Memeriksa angka seorang sopir',
      steps: [
        'Pilih periode atau bulan di kanan atas.',
        'Baca **Hitungan** untuk asal tiap angka.',
        'Di **Hari jalan**, klik hari yang berisi untuk membuka surat tugasnya hari itu. Panah ‹ › pindah bulan bila rentangnya lebih dari sebulan.',
        'Klik nomor surat tugas, klaim atau slip di tabel bawah untuk membukanya.',
      ],
    },
  ],
  terms: [
    ['Rit', 'Surat tugas yang selesai; yang masih jalan dan batal tidak dihitung.'],
    ['Okupansi', 'Hari dengan rit selesai ÷ semua hari di periode.'],
    ['Upah', 'Jumlah upah semua rit selesai. Uang jalan sudah dibayar saat berangkat; sisanya dibayar di slip.'],
    ['Solar vs standar', 'Liter klaim sopir ini dibanding standar rutenya. Merah = ada klaim di atas toleransi.'],
    ['Masih berutang · hari ini', 'Potongan yang belum dilunasi lewat slip (mis. kelebihan solar, servis) ditambah kredit kantin yang belum dibayar, per hari ini.'],
    ['Klaim solar: belum', 'Rit selesai yang belum masuk klaim solar mana pun.'],
  ],
  notes: [
    'Angka di kartu atas untuk seluruh rentang; kalender dan tabel ritase dan klaim per bulan bila rentangnya lebih dari sebulan.',
    'Kredit kantin baru menjadi potongan bila sopir ini dicentang saat slip sopir dibuat.',
  ],
} satisfies Guide
