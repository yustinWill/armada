import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Slip Sopir = rekap gaji satu sopir untuk satu periode: upah ritasenya dikurangi uang jalan dan potongan. Buka di akhir periode untuk membuat slip, lalu tandai dibayar setelah uangnya diserahkan.',
  who: 'Kepala Hauling dan Akuntan membuat slip dan menandai dibayar; Admin hanya melihat. Pemilik bisa melihat.',
  tasks: [
    {
      title: 'Membuat slip satu periode',
      can: 'period',
      steps: [
        'Klik **Buat slip periode** di kanan atas.',
        'Pilih **Periode**. Bila ada tulisan kuning tentang klaim solar yang belum diputuskan, putuskan dulu di Klaim Solar: potongan kelebihan yang dibuat sesudahnya masuk slip berikutnya.',
        'Di **Potong utang kantin?**, centang sopir yang kredit kantinnya mau dipotong sekarang. Yang tidak dicentang tetap kredit kantin.',
        'Klik **Buat**.',
      ],
      result: 'Satu slip untuk tiap sopir yang punya ritase selesai di periode itu dan belum punya slip. Slip yang sudah ada tidak diubah.',
    },
    {
      title: 'Menandai slip dibayar',
      can: 'period',
      steps: [
        'Pilih periode di atas tabel.',
        'Serahkan uangnya ke sopir, lalu klik **Tandai dibayar** pada barisnya.',
        'Cek jumlahnya di kotak konfirmasi, klik **Ya, dibayar**.',
      ],
      result: 'Status berubah menjadi **Dibayar** dengan tanggalnya.',
    },
    {
      title: 'Membatalkan tanda dibayar',
      can: 'period',
      steps: [
        'Klik **Batal dibayar** pada slip yang salah tandai.',
        'Klik **Ya, batalkan**.',
      ],
      result: 'Slip kembali **Belum dibayar**.',
    },
    {
      title: 'Melihat rincian atau mencetak',
      steps: ['Klik nama sopir untuk membuka slipnya: ritase, uang jalan, dan potongan satu per satu. Di sana ada tombol **Cetak**.'],
    },
  ],
  terms: [
    ['Ritase', 'Jumlah surat tugas selesai sopir itu di slip ini.'],
    ['Upah', 'Jumlah upah semua ritase di slip. Upah tiap ritase sudah tetap sejak surat tugas terbit.'],
    ['− Uang jalan', 'Uang yang sudah dibayar ke sopir saat truk berangkat. Dikurangkan karena sudah diterima.'],
    ['− Potongan', 'Yang sopir berutang ke perusahaan: servis di Bengkel yang dibayar potong, kelebihan solar yang dipotong, dan kredit kantin yang dicentang. Dari semua perusahaan.'],
    ['Dibayar', 'Upah − uang jalan − potongan. Inilah uang yang diserahkan. Merah bila minus.'],
    ['Belum dibayar / Dibayar', 'Dibayar = sudah ditandai dibayar pada tanggal itu. Hanya tanda catatan; tidak ada uang yang bergerak di aplikasi.'],
  ],
  notes: [
    'Hanya ritase **selesai** yang masuk slip, sesuai tanggal surat tugas dalam periode. Setelah slip sopir dibuat, surat tugas baru atau yang baru diselesaikan di periode itu untuk sopirnya ditolak.',
    'Potongan diambil sampai tanggal akhir periode. Bila potongan lebih besar dari upah − uang jalan, hanya sebesar yang cukup yang dipotong; sisanya otomatis ikut ke slip berikutnya sebagai "Sisa potongan".',
    'Slip yang hasilnya Rp 0 tidak punya tombol **Tandai dibayar**.',
    'Periode yang sudah dikunci (Pengaturan → Periode) tidak bisa dibuatkan slip. Menandai atau membatalkan tanda dibayar tetap bisa.',
    'Setiap perubahan tercatat di Riwayat Perubahan.',
  ],
} satisfies Guide
