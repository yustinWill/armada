import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Satu klaim solar: ritase yang diklaim, perhitungan selisihnya, perkiraan isi tangki truk, dan riwayat keputusannya. Buka sebelum memutuskan klaim yang melewati batas.',
  who: 'Kepala Hauling memutuskan; Admin, Pemilik dan Akuntan bisa melihat',
  tasks: [
    {
      title: 'Memutuskan klaim',
      can: 'approve',
      steps: [
        'Baca **Perhitungan** dan **Estimasi solar di tangki truk**. Bila ada kotak kuning **Mungkin dobel**, buka klaim lainnya dulu.',
        'Klik **Setujui** untuk menerima seluruhnya, atau **Potong kelebihan** untuk memotong nilai **Kelebihan** dari slip sopir.',
      ],
      result: 'Status di kanan atas berubah, dan **Riwayat** mencatat siapa dan kapan. Bila dipotong, nomor slip sopir yang memotongnya muncul di sana begitu potongan itu dilunasi lewat slip.',
    },
    {
      title: 'Membatalkan keputusan',
      can: 'approve',
      steps: [
        'Klik **Batal keputusan** di kanan atas, lalu **Batalkan keputusan**.',
        'Putuskan lagi seperti biasa.',
      ],
      result: 'Klaim kembali **Menunggu**; potongannya (bila tadi dipotong) dihapus dan tidak masuk slip sopir.',
    },
  ],
  terms: [
    ['Selisih', 'Liter diklaim − standar semua ritasenya. Merah = di atas standar + toleransi.'],
    ['Kelebihan', 'Liter di atas standar + toleransi × harga rata-rata klaim. Inilah yang dipotong.'],
    ['Estimasi solar di tangki', 'Semua solar yang diisi truk (klaim dan Tiba) − standar semua ritasenya sampai hari itu. Di atas kapasitas tangki = setidaknya sebanyak itu terpakai di atas standar. Masih muat = selisihnya bisa jadi isi ulang dari ritase sebelumnya.'],
  ],
  notes: [
    'Keputusan bisa dibatalkan selama potongannya belum masuk slip sopir. Sesudah itu tombolnya hilang dan keputusannya tetap.',
    'Isi klaim yang sudah diputuskan tidak bisa diubah; batalkan keputusannya dulu.',
    'Klik nomor ritase untuk membuka surat tugasnya, atau truk dan sopir di atas untuk halamannya.',
  ],
} satisfies Guide
