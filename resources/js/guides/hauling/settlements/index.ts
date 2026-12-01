import type { Guide } from '@/lib/guide'

export default {
  purpose: 'Settlement Mitra = hitungan akhir periode dengan pemilik truk mitra: laba truk mereka dikurangi cicilan DP dan potongan. Buka di akhir periode untuk membuatnya, lalu tandai dibayar setelah uangnya diserahkan.',
  who: 'Kepala Hauling dan Akuntan membuat dan menandai dibayar; Admin hanya melihat. Pemilik bisa melihat.',
  tasks: [
    {
      title: 'Membuat settlement satu periode',
      can: 'period',
      steps: [
        'Klik **Buat settlement periode**.',
        'Pilih **Periode**. Di **Potong utang kantin?**, centang mitra yang kredit kantinnya mau dipotong sekarang.',
        'Klik **Buat**.',
      ],
      result: 'Satu settlement untuk tiap mitra yang belum disettle di periode itu. Truk aktif yang tidak jalan tetap ikut: leasingnya jadi rugi. Yang sudah ada tidak diubah.',
    },
    {
      title: 'Membayar mitra',
      can: 'period',
      steps: [
        'Pilih periodenya di atas tabel, atau lihat semua periode.',
        'Serahkan uang ke mitra, lalu klik **Tandai dibayar** pada barisnya.',
        'Cek jumlahnya, klik **Ya, dibayar**. Salah tekan: klik **Batal dibayar**, lalu **Ya, batalkan**.',
      ],
      result: 'Status menjadi **Dibayar**. Settlement dengan hasil minus atau Rp 0 tidak punya tombol ini.',
    },
    {
      title: 'Melihat rincian',
      steps: ['Klik nama mitra: laba tiap truknya, tombol **Cetak**, dan peringatan bila angka Laba per Truk berubah sesudah settlement dibuat.'],
    },
  ],
  terms: [
    ['Laba truk', 'Jumlah laba semua truk milik mitra di periode itu: pendapatan − upah sopir − solar − bengkel − biaya lain − leasing.'],
    ['rugi lalu', 'Hasil minus dari settlement mitra periode sebelumnya, yang dibawa ke sini.'],
    ['− DP, potongan', 'Cicilan DP truk periode ini (setengah cicilan bulanan untuk satu periode, tidak lebih dari sisa DP), dan di bawahnya potongan: utang mitra ke perusahaan dari semua perusahaan (servis Bengkel, solar, kantin yang dicentang).'],
    ['Hasil', 'Laba truk + rugi lalu − DP − potongan. Hijau = dibayar ke mitra; merah = minus.'],
    ['Dibawa ke periode berikut', 'Hasilnya minus, jadi tidak dibayar. Kekurangannya masuk sebagai rugi lalu di settlement berikutnya.'],
  ],
  notes: [
    'Settlement adalah salinan angka saat dibuat. Bila Laba per Truk periode itu berubah sesudahnya, halaman rincian menampilkan selisihnya, tapi settlement tidak ikut berubah.',
    'Biaya, klaim solar atau servis truk mitra yang tanggalnya sudah masuk settlement ditolak. Catat koreksinya di periode berjalan.',
    '**Batal dibayar** hanya membatalkan tandanya. Cicilan DP yang sudah mengurangi sisa DP truk dan potongan yang sudah dilunasi tidak kembali.',
    'Periode yang sudah dikunci (Pengaturan → Periode) tidak bisa dibuatkan settlement. Menandai dibayar tetap bisa.',
    'Truk milik sendiri tidak masuk settlement; labanya hanya terlihat di Kinerja Truk.',
  ],
} satisfies Guide
