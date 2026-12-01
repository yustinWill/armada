import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Rincian satu slip: dari ritase mana upahnya, berapa uang jalan yang sudah diterima, dan potongan apa saja yang dikurangkan. Cetak untuk diserahkan bersama uangnya.',
  who: 'Kepala Hauling dan Akuntan (juga menandai dibayar); Admin dan Pemilik melihat.',
  tasks: [
    {
      title: 'Mencetak dan membayar',
      steps: [
        'Periksa angka **Dibayar ke sopir** dan tabel di bawahnya.',
        'Klik **Cetak** untuk slip bertanda tangan.',
        'Setelah uang diserahkan, klik **Tandai dibayar** lalu **Ya, dibayar**.',
      ],
      result: 'Kolom **Dibayar** di atas berisi tanggalnya.',
    },
    {
      title: 'Membatalkan tanda dibayar',
      can: 'period',
      steps: ['Klik **Batal dibayar**, lalu **Ya, batalkan**.'],
      result: 'Slip kembali belum dibayar.',
    },
  ],
  terms: [
    ['Upah', 'Jumlah kolom Upah di tabel Ritase.'],
    ['− Uang jalan', 'Jumlah kolom Uang jalan: yang sudah dibayar saat berangkat.'],
    ['− Potongan', 'Jumlah tabel Potongan. Kolom **Dari** = perusahaan yang menagih (Hauling, Bengkel, atau Kantin).'],
    ['Dibayar ke sopir', 'Upah − uang jalan − potongan.'],
  ],
  notes: [
    'Nama truk, rute, sopir dan nomor surat tugas bisa diklik untuk membuka halamannya.',
    '**Tandai dibayar** hanya mencatat tanggal; hanya Kepala dan Akuntan yang bisa, dan tidak muncul bila hasilnya Rp 0.',
  ],
} satisfies Guide
